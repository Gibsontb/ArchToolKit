import assert from 'node:assert/strict';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_ECS_SERVICE} from '../src/cloud/aws-ecs-service.ts';
import {AWS_ECS_APP_SERVICE} from '../src/cloud/aws-ecs-app-service.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cluster='arn:aws:ecs:us-east-1:123456789012:cluster/production',task='arn:aws:ecs:us-east-1:123456789012:task-definition/api:12';
const base={aws_region:'us-east-1',name:'application',cluster,task,execution_role:'arn:aws:iam::123456789012:role/EcsExecution',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'a'.repeat(64),subnets:'subnet-0123456789abcdef0',groups:'sg-0123456789abcdef0'};
const cases=[];
for(const[form,mode]of [[AWS_ECS_SERVICE,'spot'],[AWS_ECS_APP_SERVICE,'mixed']]){
 const result=form.build({...defaultValues(form),...base,capacity_mode:mode,capacity_base:1,capacity_on_demand_weight:0,capacity_spot_weight:4});assert.deepEqual(result.findings,[]);
 const app=form===AWS_ECS_APP_SERVICE;
 const taskData=os=>`{arn="${task}",status="ACTIVE",network_mode="awsvpc",requires_compatibilities=["FARGATE"],runtime_platform=[{operating_system_family="${os}",cpu_architecture="X86_64"}]}`;
 cases.push({id:app?'new_mixed':'existing_spot',files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "123456789012" } }
 mock_data "aws_ecs_cluster" { defaults = { arn = "${cluster}", status = "ACTIVE" } }
 mock_data "aws_ecs_task_definition" { defaults = ${taskData('LINUX')} }
 mock_data "aws_subnet" { defaults = { vpc_id = "vpc-0123456789abcdef0", ipv6_native = false, state = "available", available_ip_address_count = 10 } }
 mock_data "aws_security_group" { defaults = { vpc_id = "vpc-0123456789abcdef0" } }
 mock_resource "aws_ecs_cluster" { defaults = { id = "${cluster}", arn = "${cluster}" } }
 mock_resource "aws_ecs_task_definition" { defaults = { arn = "${task}" } }
}
run "selected_strategy" {
 command = plan
 assert {
  condition = ${app?'length(aws_ecs_service.configured.capacity_provider_strategy) == 2 && one([for p in aws_ecs_service.configured.capacity_provider_strategy : p if p.capacity_provider == "FARGATE"]).base == 1 && one([for p in aws_ecs_service.configured.capacity_provider_strategy : p if p.capacity_provider == "FARGATE_SPOT"]).weight == 4 && aws_ecs_cluster_capacity_providers.configured.capacity_providers == toset(["FARGATE", "FARGATE_SPOT"])':'one(aws_ecs_service.configured.capacity_provider_strategy).capacity_provider == "FARGATE_SPOT" && one(aws_ecs_service.configured.capacity_provider_strategy).weight == 1'}
  error_message = "Selected capacity provider names/base/weights must be retained."
 }
 assert {
  condition = aws_ecs_service.configured.platform_version == "1.4.0" && aws_ecs_service.configured.force_new_deployment
  error_message = "Linux strategy version and new deployment must be explicit."
 }
}
run "wrong_owner" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "210987654321" }
 }
 expect_failures = [aws_ecs_service.configured]
}
${app?`run "no_task_addresses" {
 command = plan
 override_data {
  target = data.aws_subnet.selected["subnet-0123456789abcdef0"]
  values = { vpc_id = "vpc-0123456789abcdef0", ipv6_native = false, state = "available", available_ip_address_count = 0 }
 }
 expect_failures = [aws_ecs_service.configured]
}`:`run "windows_not_supported_for_spot" {
 command = plan
 override_data {
  target = data.aws_ecs_task_definition.selected
  values = ${taskData('WINDOWS_SERVER_2019_CORE')}
 }
 expect_failures = [aws_ecs_service.configured]
}`}
`});
}
runMockServicePlans('fargate-capacity',cases);
