/** Current-account opt-in metadata mocked; no enable/disable request or deployment. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_ACCOUNT_REGION_SERVICE as blueprint}from'../src/cloud/aws-account-region-service.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];for(const operation of ['ENABLE','DISABLE']){
 const region=operation==='ENABLE'?'af-south-1':'eu-south-1',r=blueprint.build({...defaultValues(blueprint),aws_region:region,account:'123456789012',operation});assert.deepEqual(r.findings,[]);
 cases.push({id:operation.toLowerCase(),files:r.files,tests:`mock_provider "aws" {
 alias = "account_control"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "123456789012" } }
}
run "selected_region_and_operation" {
 command = plan
 assert {
  condition = aws_account_region.selected.region_name == "${region}" && aws_account_region.selected.enabled == ${operation==='ENABLE'} && output.expected_account == "123456789012"
  error_message = "Expected exact target, operation and account."
 }
}
run "wrong_operator_account" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "234567890123" }
 }
 expect_failures = [aws_account_region.selected]
}
`});
}runMockServicePlans('account-region',cases);
