/** Local graph identity/owner native mock plans; no real service enablement. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DETECTIVE_SERVICE as blueprint}from'../src/cloud/aws-detective-service.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const name of ['abc','a'+'b'.repeat(38)+'c']){
 const account=name==='abc'?'123456789012':'234567890123',arn='arn:aws:detective:'+region+':'+account+':graph:'+'a'.repeat(32),r=blueprint.build({...defaultValues(blueprint),aws_region:region,name,account,approved:true});assert.deepEqual(r.findings,[]);
 cases.push({id:region+'-'+name.length,files:r.files,tests:`mock_provider "aws" { override_during = plan }
mock_provider "aws" {
 alias = "investigation"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_resource "aws_detective_graph" { defaults = { graph_arn = "${arn}" } }
}
run "owned_exact_graph" {
 command = plan
 assert {
  condition = output.graph_arn == "${arn}" && aws_detective_graph.configured.tags["Name"] == "${name}"
  error_message = "Require actual exact owned graph and approved label."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_detective_graph.configured]
}
run "malformed_graph" {
 command = plan
 override_resource {
  target = aws_detective_graph.configured
  override_during = plan
  values = { graph_arn = "${arn.slice(0,-32)}short" }
 }
 expect_failures = [aws_detective_graph.configured]
}
run "foreign_graph" {
 command = plan
 override_resource {
  target = aws_detective_graph.configured
  override_during = plan
  values = { graph_arn = "${arn.replace(account,'000000000000')}" }
 }
 expect_failures = [aws_detective_graph.configured]
}
`});}
runMockServicePlans('detective-variants',cases);
