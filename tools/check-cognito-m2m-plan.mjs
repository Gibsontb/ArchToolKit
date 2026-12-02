/** Native mock plans only; no real secrets, token requests or AWS calls. */
import assert from 'node:assert/strict';
import{defaultValues}from'../src/kit/blueprint.ts';
import{AWS_COGNITO_M2M_SERVICE as blueprint}from'../src/cloud/aws-cognito-m2m-service.ts';
import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];
for(const region of ['us-east-1','us-west-2','us-gov-west-1'])for(const keyed of [false,true]){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',key='arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',minutes=keyed?1440:5;
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application-machine',domain:'application-machine-123456789012',scopes:'read,write,read',minutes,kms:keyed?key:''});assert.deepEqual(result.findings,[]);
 cases.push({id:region+(keyed?'-kms':'-service-key'),files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "123456789012" } }
 mock_data "aws_partition" { defaults = { partition = "${partition}", dns_suffix = "amazonaws.com" } }
 mock_data "aws_kms_key" { defaults = { arn = "${key}", enabled = true, key_spec = "SYMMETRIC_DEFAULT" } }
 mock_resource "aws_cognito_user_pool_client" { defaults = { id = "syntheticclient123", client_secret = "synthetic-not-real-secret" } }
}
run "confidential_scopes" {
 command = plan
 assert {
  condition = aws_cognito_user_pool.configured.user_pool_tier == "LITE" && aws_cognito_user_pool.configured.deletion_protection == "ACTIVE" && aws_cognito_user_pool.configured.admin_create_user_config[0].allow_admin_create_user_only
  error_message = "Require a protected dedicated admin-only pool."
 }
 assert {
  condition = aws_cognito_user_pool_client.machine.generate_secret && aws_cognito_user_pool_client.machine.allowed_oauth_flows == toset(["client_credentials"]) && aws_cognito_user_pool_client.machine.access_token_validity == ${minutes} && aws_cognito_user_pool_client.machine.token_validity_units[0].access_token == "minutes"
  error_message = "Confidential flow or token units changed."
 }
 assert {
  condition = length(aws_cognito_resource_server.api.scope) == 2 && aws_secretsmanager_secret.client.recovery_window_in_days == 30 && jsondecode(aws_secretsmanager_secret_version.client.secret_string).client_id == aws_cognito_user_pool_client.machine.id && jsondecode(aws_secretsmanager_secret_version.client.secret_string).client_secret == aws_cognito_user_pool_client.machine.client_secret
  error_message = "Scope deduplication, secret binding or recovery changed."
 }
 ${keyed?`assert {
  condition = aws_secretsmanager_secret.client.kms_key_id == "${key}"
  error_message = "Selected customer key changed."
 }`:''}
}
${keyed?`run "disabled_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.secret
  values = { enabled = false }
 }
 expect_failures = [aws_secretsmanager_secret.client]
}`:''}
`});
}
runMockServicePlans('cognito-m2m',cases);
