/** Stopped/explicit-start native mock plans only. No queue or function operations. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_PIPES_SERVICE as blueprint}from'../src/cloud/aws-pipes-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const encryption of ['SSE-SQS','KMS']){
 const account='123456789012',kms='arn:aws:kms:'+region+':'+account+':key/mrk-'+'a'.repeat(32),queueKey='arn:aws:kms:'+region+':'+account+':key/mrk-'+'b'.repeat(32),fifo=encryption==='KMS',enabled=region==='us-west-2',name='application',source='arn:aws:sqs:'+region+':'+account+':source'+(fifo?'.fifo':''),dlq='arn:aws:sqs:'+region+':'+account+':failed'+(fifo?'.fifo':''),target='arn:aws:lambda:'+region+':'+account+':function:ApprovedBatch:3';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name,source,dlq,target,kms,encryption,queue_key:queueKey,batch:fifo?10:1,window:fifo?0:300,enabled});assert.deepEqual(r.findings,[]);
 const key=(arn)=>({arn,enabled:true,key_state:'Enabled',key_spec:'SYMMETRIC_DEFAULT',key_usage:'ENCRYPT_DECRYPT',key_manager:'CUSTOMER'});
 cases.push({id:region+'-'+encryption,files:r.files,tests:`mock_provider "aws" {
 alias = "pipes"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_resource "aws_iam_role" { defaults = { arn = "arn:aws:iam::${account}:role/application-pipe", id = "application-pipe" } }
}
override_data {
 target = data.aws_kms_key.pipe
 values = ${hcl(key(kms))}
}
${encryption==='KMS'?`override_data {
 target = data.aws_kms_key.queue
 values = ${hcl(key(queueKey))}
}`:''}
run "scoped_synchronous_pipe" {
 command = plan
 assert {
  condition = aws_pipes_pipe.configured.desired_state == "${enabled?'RUNNING':'STOPPED'}" && aws_pipes_pipe.configured.source == "${source}" && aws_pipes_pipe.configured.target == "${target}" && aws_pipes_pipe.configured.kms_key_identifier == "${kms}"
  error_message = "Selected source/target/key/state changed."
 }
 assert {
  condition = aws_pipes_pipe.configured.source_parameters[0].sqs_queue_parameters[0].batch_size == ${fifo?10:1} && aws_pipes_pipe.configured.source_parameters[0].sqs_queue_parameters[0].maximum_batching_window_in_seconds == ${fifo?0:300} && aws_pipes_pipe.configured.target_parameters[0].lambda_function_parameters[0].invocation_type == "REQUEST_RESPONSE" && aws_pipes_pipe.configured.log_configuration[0].level == "OFF"
  error_message = "Batching, synchronous target or logging changed."
 }
}
run "foreign_account" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "234567890123" }
 }
 expect_failures = [aws_pipes_pipe.configured]
}
run "disabled_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.pipe
  values = ${hcl({...key(kms),enabled:false,key_state:'Disabled'})}
 }
 expect_failures = [aws_pipes_pipe.configured]
}
run "wrong_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.pipe
  values = ${hcl(key(queueKey))}
 }
 expect_failures = [aws_pipes_pipe.configured]
}
`});
}
runMockServicePlans('pipes',cases);
