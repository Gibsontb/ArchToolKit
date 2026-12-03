/** Native mock plans only; never enable an actual schedule or invoke a target. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_SCHEDULER_SERVICE as blueprint}from'../src/cloud/aws-scheduler-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const mode of ['RATE','DAILY','WEEKLY','MONTHLY','ONCE']){
 const account='123456789012',partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',kms='arn:'+partition+':kms:'+region+':'+account+':key/mrk-'+'a'.repeat(32),name='nightly',enabled=mode==='WEEKLY';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name,target:'arn:'+partition+':lambda:'+region+':'+account+':function:ApprovedJob:3',kms,mode,timestamp:'2027-01-01T03:00:00',enabled,attempts:mode==='ONCE'?0:185,age:86400,payload:'{"x":true,"literal":"${not_a_reference}"}'});assert.deepEqual(r.findings,[]);
 const c=JSON.parse(r.files['SCHEDULE-CONFIG.json']),key={arn:kms,enabled:true,key_state:'Enabled',key_spec:'SYMMETRIC_DEFAULT',key_usage:'ENCRYPT_DECRYPT',key_manager:'CUSTOMER'};
 cases.push({id:region+'-'+mode,files:r.files,tests:`mock_provider "aws" {
 alias = "scheduler"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_kms_key" { defaults = ${hcl(key)} }
 mock_resource "aws_iam_role" { defaults = { arn = "${c.roleArn}", id = "nightly-scheduler" } }
 mock_resource "aws_sqs_queue" { defaults = { arn = "${c.queueArn}" } }
}
run "bounded_schedule" {
 command = plan
 assert {
  condition = aws_scheduler_schedule.configured.schedule_expression == ${hcl(c.expression)} && aws_scheduler_schedule.configured.state == "${enabled?'ENABLED':'DISABLED'}" && aws_scheduler_schedule.configured.schedule_expression_timezone == "UTC" && aws_scheduler_schedule.configured.flexible_time_window[0].mode == "OFF"
  error_message = "Selected expression/state/time zone/window changed."
 }
 assert {
  condition = aws_scheduler_schedule.configured.target[0].input == ${hcl(c.input)} && aws_scheduler_schedule.configured.target[0].arn == ${hcl(c.target)} && aws_scheduler_schedule.configured.target[0].dead_letter_config[0].arn == ${hcl(c.queueArn)} && aws_scheduler_schedule.configured.target[0].retry_policy[0].maximum_retry_attempts == ${c.attempts} && aws_sqs_queue.delivery.sqs_managed_sse_enabled && aws_sqs_queue.delivery.message_retention_seconds == 1209600
  error_message = "Exact input/target/retries/protected delivery changed."
 }
}
run "foreign_account" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "234567890123" }
 }
 expect_failures = [aws_scheduler_schedule.configured]
}
run "disabled_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.payload
  values = ${hcl({...key,enabled:false,key_state:'Disabled'})}
 }
 expect_failures = [aws_scheduler_schedule.configured]
}
`});
}
runMockServicePlans('scheduler',cases);
