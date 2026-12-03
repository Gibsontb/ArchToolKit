import assert from 'node:assert/strict';
import {AWS_ECS_SERVICE as blueprint} from '../src/cloud/aws-ecs-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cluster='arn:aws:ecs:us-east-1:123456789012:cluster/production',task='arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',target='arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/api/0123456789abcdef';
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'api',cluster,task,subnets:'subnet-0123456789abcdef0',groups:'sg-0123456789abcdef0',load_balancing:'existing_tcp',target_group:target,container:'api',container_port:8080,health_grace:60});
assert.deepEqual(result.findings,[]);
const targetValues=(type='ip',vpc='vpc-0123456789abcdef0',lbs='["arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/api/0123456789abcdef"]')=>`{ arn = "${target}", target_type = "${type}", protocol = "HTTP", vpc_id = "${vpc}", load_balancer_arns = ${lbs} }`;
const taskValues=port=>`{ arn = "${task}", status = "ACTIVE", network_mode = "awsvpc", requires_compatibilities = ["FARGATE"], container_definitions = ${JSON.stringify(JSON.stringify([{name:'api',portMappings:[{containerPort:port,protocol:'tcp'}]}]))} }`;
runMockServicePlans('ecs-load-balancer',[{id:'existing_target',files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "123456789012" } }
 mock_data "aws_ecs_cluster" { defaults = { arn = "${cluster}", status = "ACTIVE" } }
 mock_data "aws_ecs_task_definition" { defaults = ${taskValues(8080)} }
 mock_data "aws_subnet" { defaults = { vpc_id = "vpc-0123456789abcdef0", ipv6_native = false, available_ip_address_count = 10 } }
 mock_data "aws_security_group" { defaults = { vpc_id = "vpc-0123456789abcdef0" } }
 mock_data "aws_lb_target_group" { defaults = ${targetValues()} }
}
run "target_and_container_match" {
 command = plan
 assert {
  condition = one(aws_ecs_service.configured.load_balancer).target_group_arn == "${target}" && one(aws_ecs_service.configured.load_balancer).container_port == 8080 && aws_ecs_service.configured.health_check_grace_period_seconds == 60
  error_message = "Selected target, container port and grace period must be retained."
 }
}
${[['instance_target',targetValues('instance')],['wrong_vpc',targetValues('ip','vpc-11111111111111111')],['unattached_target',targetValues('ip','vpc-0123456789abcdef0','[]')],['udp_target',targetValues().replace('protocol = "HTTP"','protocol = "UDP"')]].map(([name,values])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_lb_target_group.selected
  values = ${values}
 }
 expect_failures = [aws_ecs_service.configured]
}`).join('\n')}
run "missing_container_port" {
 command = plan
 override_data {
  target = data.aws_ecs_task_definition.selected
  values = ${taskValues(9090)}
 }
 expect_failures = [aws_ecs_service.configured]
}
`}]);
