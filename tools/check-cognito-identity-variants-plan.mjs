/** Actual native regional plans, no federation or live AWS calls. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_COGNITO_IDENTITY_SERVICE as blueprint}from'../src/cloud/aws-cognito-identity-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',account='234567890123',name='a'+'b'.repeat(38)+'c',userPool=region+'_'+'A'.repeat(32),key='arn:'+partition+':kms:'+region+':'+account+':key/mrk-'+'a'.repeat(32),pool=region+':12345678-abcd-4bcd-8bcd-123456789abc';
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name,account,user_pool:userPool,client:'a'.repeat(128),bucket:'a'.repeat(63),prefix:'a'.repeat(127)+'/',kms:key,approved:true});assert.deepEqual(result.findings,[]);const policy=JSON.parse(result.files['ACCESS-POLICY-REVIEW.json']);
 const user={arn:'arn:'+partition+':cognito-idp:'+region+':'+account+':userpool/'+userPool},kms={arn:key,key_manager:'CUSTOMER',key_state:'Enabled',key_spec:'SYMMETRIC_DEFAULT',key_usage:'ENCRYPT_DECRYPT'};
 cases.push({id:region,files:result.files,tests:`mock_provider "aws" { override_during = plan }
mock_provider "aws" {
 alias = "federation"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_cognito_user_pool" { defaults = ${hcl(user)} }
 mock_data "aws_s3_bucket" { defaults = { region = "${region}" } }
 mock_data "aws_kms_key" { defaults = ${hcl(kms)} }
 mock_resource "aws_cognito_identity_pool" { defaults = { id = "${pool}" } }
 mock_resource "aws_iam_role" { defaults = { arn = "arn:${partition}:iam::${account}:role/${name}-authenticated" } }
}
run "exact_authenticated_scope" {
 command = plan
 assert {
  condition = !aws_cognito_identity_pool.configured.allow_unauthenticated_identities && !aws_cognito_identity_pool.configured.allow_classic_flow && jsondecode(aws_iam_role.authenticated.assume_role_policy).Statement[0].Condition.StringEquals["cognito-identity.amazonaws.com:aud"] == "${pool}" && jsondecode(aws_iam_role.authenticated.assume_role_policy).Statement[0].Condition["ForAnyValue:StringLike"]["cognito-identity.amazonaws.com:amr"] == "authenticated"
  error_message = "Require exact selected pool audience and authenticated membership."
 }
 assert {
  condition = aws_iam_role_policy.prefix_read.policy == jsonencode(${hcl(policy)}) && length(keys(aws_cognito_identity_pool_roles_attachment.configured.roles)) == 1 && aws_cognito_identity_pool_roles_attachment.configured.roles["authenticated"] == aws_iam_role.authenticated.arn
  error_message = "Exact shared prefix/key/read policy or sole authenticated role changed."
 }
}
run "foreign_owner" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_cognito_identity_pool.configured]
}
run "disabled_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.source
  values = ${hcl({...kms,key_state:'Disabled'})}
 }
 expect_failures = [aws_cognito_identity_pool.configured]
}
`});
}
runMockServicePlans('cognito-identity-variants',cases);
