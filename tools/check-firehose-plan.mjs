/** Generated native plans only; no stream creation, ingestion or S3 reads. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_FIREHOSE_SERVICE as blueprint}from'../src/cloud/aws-firehose-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];let index=0;
for(const region of ['us-east-1','eu-west-1','us-gov-west-1'])for(const mode of ['direct-owned','direct-customer','kinesis-plain','kinesis-encrypted']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',account='123456789012',key='arn:'+partition+':kms:'+region+':'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',role='arn:'+partition+':iam::'+account+':role/path/FirehoseDelivery',stream='arn:'+partition+':kinesis:'+region+':'+account+':stream/events',source=mode.startsWith('direct')?'DIRECT':'KINESIS',custom=mode==='direct-customer',encrypted=mode==='kinesis-encrypted',compression=['UNCOMPRESSED','GZIP','ZIP','Snappy','HADOOP_SNAPPY'][index%5],interval=[0,1,30,60,120,300,900][index++%7];
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'_delivery',source,role,bucket:'application-delivery',prefix:'events/',stream,compression,interval,buffer_kms:custom?key:'',destination_kms:custom?key:''});assert.deepEqual(result.findings,[]);
 const kms={arn:key,enabled:true,key_spec:'SYMMETRIC_DEFAULT'},resource={arn:'arn:'+partition+':firehose:'+region+':'+account+':deliverystream/_delivery'};
 cases.push({id:region+'-'+mode,files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_s3_bucket" { defaults = { region = "${region}" } }
 mock_data "aws_iam_role" { defaults = { name = "FirehoseDelivery", arn = "${role}" } }
 mock_data "aws_kms_key" { defaults = ${hcl(kms)} }
 mock_data "aws_kinesis_stream" { defaults = { arn = "${stream}", encryption_type = "${encrypted?'KMS':'NONE'}", kms_key_id = "${key}" } }
 mock_resource "aws_kinesis_firehose_delivery_stream" { defaults = ${hcl(resource)} }
 mock_resource "aws_cloudwatch_log_group" { defaults = { arn = "arn:${partition}:logs:${region}:${account}:log-group:/aws/kinesisfirehose/_delivery" } }
}
run "selected_delivery" {
 command = plan
 assert {
  condition = aws_kinesis_firehose_delivery_stream.configured.extended_s3_configuration[0].buffering_interval == ${interval} && aws_kinesis_firehose_delivery_stream.configured.extended_s3_configuration[0].compression_format == "${compression}" && aws_kinesis_firehose_delivery_stream.configured.extended_s3_configuration[0].bucket_arn == "arn:${partition}:s3:::application-delivery" && aws_kinesis_firehose_delivery_stream.configured.extended_s3_configuration[0].prefix == "events/"
  error_message = "Buffer, compression or destination changed."
 }
 assert {
  condition = ${source==='DIRECT'?`aws_kinesis_firehose_delivery_stream.configured.server_side_encryption[0].enabled && aws_kinesis_firehose_delivery_stream.configured.server_side_encryption[0].key_type == "${custom?'CUSTOMER_MANAGED_CMK':'AWS_OWNED_CMK'}"`:`aws_kinesis_firehose_delivery_stream.configured.kinesis_source_configuration[0].kinesis_stream_arn == "${stream}" && length(aws_kinesis_firehose_delivery_stream.configured.server_side_encryption) == 0`}
  error_message = "Selected source/encryption changed."
 }
 assert {
  condition = aws_cloudwatch_log_group.delivery.skip_destroy && length(jsondecode(aws_iam_role_policy.delivery.policy).Statement) == ${3+(custom?1:0)+(source==='KINESIS'?1:0)+(encrypted?1:0)}
  error_message = "Retained logs or source-scoped delivery policy changed."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_kinesis_firehose_delivery_stream.configured]
}
`});
}
runMockServicePlans('firehose',cases);
