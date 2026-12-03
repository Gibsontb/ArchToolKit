/** Native local plans only; no detector, agent installation or telemetry operation. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_GUARDDUTY_SERVICE as blueprint}from'../src/cloud/aws-guardduty-service.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];
for(const mode of ['new','existing'])for(const status of ['ENABLED','DISABLED']){
 const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',mode,detector:'a'.repeat(32),runtime:'ENABLED',eks_agent:status,ec2_agent:status,ecs_agent:status});assert.deepEqual(r.findings,[]);
 cases.push({id:mode+'-'+status,files:r.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_resource "aws_guardduty_detector" { defaults = { id = "${'a'.repeat(32)}" } }
}
run "runtime_and_agent_choices" {
 command = plan
 assert {
  condition = aws_guardduty_detector_feature.runtime.name == "RUNTIME_MONITORING" && aws_guardduty_detector_feature.runtime.status == "ENABLED" && aws_guardduty_detector_feature.runtime.detector_id == "${'a'.repeat(32)}" && length(aws_guardduty_detector_feature.runtime.additional_configuration) == 3 && alltrue([for choice in aws_guardduty_detector_feature.runtime.additional_configuration : choice.status == "${status}"])
  error_message = "Runtime ownership, plan or explicit agent choices changed."
 }
 assert {
  condition = toset([for choice in aws_guardduty_detector_feature.runtime.additional_configuration : choice.name]) == toset(["EKS_ADDON_MANAGEMENT","EC2_AGENT_MANAGEMENT","ECS_FARGATE_AGENT_MANAGEMENT"])
  error_message = "Expected exact EKS/EC2/Fargate agent controls."
 }
}
`});
}
runMockServicePlans('guardduty-runtime',cases);
