/** Native mocked plans only: no application creation or job submission. */
import assert from 'node:assert/strict';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_EMR_SERVERLESS_SERVICE as blueprint} from '../src/cloud/aws-emr-serverless-service.ts';
import {hcl} from '../src/terraform/blueprints/migration/common.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cases=[];
for(const cpu of [8,16,32,64,128]){
 const region='us-east-1',account='123456789012',role='arn:aws:iam::'+account+':role/EmrExecution',privateMode=cpu!==16;
 const subnets=['subnet-00000001','subnet-00000002'],groups=['sg-00000001'],vpc='vpc-00000001';
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application-spark',role,script:'s3://application-artifacts/scripts/example.py',cpu,release:cpu===128?'emr-spark-8.2.0':'emr-7.8.0',architecture:cpu===32?'ARM64':'X86_64',private:privateMode?'YES':'NO',subnets:subnets.join(','),groups:groups.join(',')});
 assert.deepEqual(result.findings,[]);
 const job=JSON.parse(result.files['JOB-TEMPLATE.json']);
 const subnet=(i)=>({id:subnets[i],vpc_id:vpc,state:'available',map_public_ip_on_launch:false,ipv6_native:false,available_ip_address_count:cpu/4,outpost_arn:'',availability_zone:region+['a','b'][i],availability_zone_id:['use1-az1','use1-az2'][i]});
 cases.push({id:'cpu-'+cpu,files:result.files,tests:`mock_provider "aws" {
 alias = "spark"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_iam_role" { defaults = { arn = "${role}", name = "EmrExecution" } }
 mock_data "aws_s3_bucket" { defaults = { region = "${region}" } }
 mock_data "aws_vpc" { defaults = { id = "${vpc}", state = "available", enable_dns_support = true, enable_dns_hostnames = true } }
 mock_data "aws_security_group" { defaults = { vpc_id = "${vpc}" } }
 mock_resource "aws_cloudwatch_log_group" { defaults = { arn = "arn:aws:logs:${region}:${account}:log-group:/aws/emr-serverless/application-spark" } }
 mock_resource "aws_emrserverless_application" { defaults = { id = "app123", arn = "arn:aws:emr-serverless:${region}:${account}:/applications/app123" } }
}
${privateMode?subnets.map((id,i)=>`override_data {
 target = data.aws_subnet.selected[${JSON.stringify(id)}]
 values = ${hcl(subnet(i))}
}`).join('\n'):''}
run "bounded_application" {
 command = plan
 assert {
  condition = output.start_job_request == merge({ applicationId = "app123" }, ${hcl(job)})
  error_message = "Exported request differs from reviewed job template."
 }
 assert {
  condition = aws_emrserverless_application.configured.maximum_capacity[0].cpu == "${cpu} vCPU" && aws_emrserverless_application.configured.maximum_capacity[0].memory == "${cpu*4} GB" && aws_cloudwatch_log_group.jobs.skip_destroy
  error_message = "Capacity or retained logs changed."
 }
}
run "foreign_account" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "234567890123" }
 }
 expect_failures = [aws_emrserverless_application.configured]
}
${privateMode?['public_subnet','insufficient_ips','unsupported_physical_zone'].map(kind=>`run "${kind}" {
 command = plan
 override_data {
  target = data.aws_subnet.selected[${JSON.stringify(subnets[0])}]
  values = ${hcl({...subnet(0),...(kind==='public_subnet'?{map_public_ip_on_launch:true}:kind==='insufficient_ips'?{available_ip_address_count:cpu/4-1}:{availability_zone_id:'use1-az3'})})}
 }
 expect_failures = [aws_emrserverless_application.configured]
}`).join('\n'):''}
`});
}
runMockServicePlans('emr',cases);
