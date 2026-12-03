/** Actual native schedule/location guards, mock providers only, never apply. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DLM_SERVICE as blueprint}from'../src/cloud/aws-dlm-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];let index=0;
for(const interval of [1,2,3,4,6,8,12,24]){
 const region=['us-east-1','us-east-2','us-west-1','us-west-2'][index++%4],account='234567890123',key='arn:aws:kms:'+region+':'+account+':key/mrk-'+'a'.repeat(32),role='arn:aws:iam::'+account+':role/path/dlm-execution',volumeId='vol-1234567890abcdef1',name=interval===24?'a'+'b'.repeat(38)+'c':'abc',time=interval===24?'23:59':'00:00',retain=interval===24?1000:1;
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name,account,keys:key,role,volumes:volumeId,tag_value:'reviewed-estate',interval,time,retain});assert.deepEqual(result.findings,[]);
 const volume={id:volumeId,arn:'arn:aws:ec2:'+region+':'+account+':volume/'+volumeId,encrypted:true,kms_key_id:key,outpost_arn:'',availability_zone:region+'a',tags:{BackupPlan:'reviewed-estate'}},kms={arn:key,key_state:'Enabled',key_manager:'CUSTOMER',key_usage:'ENCRYPT_DECRYPT',key_spec:'SYMMETRIC_DEFAULT'};
 cases.push({id:region+'-'+interval,files:result.files,tests:`mock_provider "aws" { override_during = plan }
mock_provider "aws" {
 alias = "snapshots"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_iam_role" { defaults = { arn = "${role}" } }
 mock_data "aws_ebs_volume" { defaults = ${hcl(volume)} }
 mock_data "aws_kms_key" { defaults = ${hcl(kms)} }
}
run "staged_schedule" {
 command = plan
 assert {
  condition = aws_dlm_lifecycle_policy.configured.state == "DISABLED" && aws_dlm_lifecycle_policy.configured.policy_details[0].schedule[0].create_rule[0].interval == ${interval} && aws_dlm_lifecycle_policy.configured.policy_details[0].schedule[0].create_rule[0].times == tolist(["${time}"]) && aws_dlm_lifecycle_policy.configured.policy_details[0].schedule[0].retain_rule[0].count == ${retain} && aws_dlm_lifecycle_policy.configured.policy_details[0].schedule[0].copy_tags == false
  error_message = "Disabled staging, UTC schedule, retention or no-copy tags changed."
 }
}
run "foreign_owner" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_dlm_lifecycle_policy.configured]
}
run "local_zone" {
 command = plan
 override_data {
  target = data.aws_ebs_volume.source_0
  values = ${hcl({...volume,availability_zone:region+'-local-1a'})}
 }
 expect_failures = [aws_dlm_lifecycle_policy.configured]
}
run "changed_tag" {
 command = plan
 override_data {
  target = data.aws_ebs_volume.source_0
  values = ${hcl({...volume,tags:{BackupPlan:'other'}})}
 }
 expect_failures = [aws_dlm_lifecycle_policy.configured]
}
`});
}
runMockServicePlans('dlm-variants',cases);
