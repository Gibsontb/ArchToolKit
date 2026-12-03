import assert from 'node:assert/strict';
import {AWS_ECS_APP_SERVICE as blueprint} from '../src/cloud/aws-ecs-app-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const target='arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/application/0123456789abcdef';
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'application',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'a'.repeat(64),execution_role:'arn:aws:iam::123456789012:role/EcsExecution',subnets:'subnet-0123456789abcdef0',groups:'sg-0123456789abcdef0',target_group:target,count_owner:'autoscaling',replicas:0});
assert.deepEqual(result.findings,[]);
const subnet=(extra='')=>`{ vpc_id = "vpc-0123456789abcdef0", ipv6_native = false, available_ip_address_count = 10, state = "available" ${extra} }`;
const targetValues=associated=>`{ target_type = "ip", protocol = "HTTP", vpc_id = "vpc-0123456789abcdef0", load_balancer_arns = ${associated?'["arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/application/0123456789abcdef"]':'[]'} }`;
runMockServicePlans('ecs-application',[{id:'new_application',files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "123456789012" } }
 mock_data "aws_subnet" { defaults = ${subnet()} }
 mock_data "aws_security_group" { defaults = { vpc_id = "vpc-0123456789abcdef0" } }
 mock_data "aws_lb_target_group" { defaults = ${targetValues(true)} }
 mock_resource "aws_ecs_cluster" { defaults = { arn = "arn:aws:ecs:us-east-1:123456789012:cluster/application", id = "arn:aws:ecs:us-east-1:123456789012:cluster/application" } }
 mock_resource "aws_ecs_task_definition" { defaults = { arn = "arn:aws:ecs:us-east-1:123456789012:task-definition/application:1" } }
}
run "initial_zero_count_and_pinned_task" {
 command = plan
 assert {
  condition = aws_ecs_service.configured.desired_count == 0 && aws_ecs_task_definition.configured.cpu == "512" && aws_ecs_task_definition.configured.memory == "1024" && one(aws_ecs_service.configured.load_balancer).target_group_arn == "${target}"
  error_message = "Preserve initial stopped service, task sizing and selected target."
 }
}
${[['no_task_addresses',subnet().replace('available_ip_address_count = 10','available_ip_address_count = 0')],['unavailable_subnet',subnet().replace('state = "available"','state = "pending"')],['ipv6_only_subnet',subnet().replace('ipv6_native = false','ipv6_native = true')]].map(([name,values])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_subnet.selected["subnet-0123456789abcdef0"]
  values = ${values}
 }
 expect_failures = [aws_ecs_service.configured]
}`).join('\n')}
run "unattached_target" {
 command = plan
 override_data {
  target = data.aws_lb_target_group.selected
  values = ${targetValues(false)}
 }
 expect_failures = [aws_ecs_service.configured]
}
run "wrong_execution_role_owner" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "210987654321" }
 }
 expect_failures = [aws_ecs_service.configured]
}
`}]);
