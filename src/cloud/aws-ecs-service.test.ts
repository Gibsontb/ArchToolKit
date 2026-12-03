import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { addServicesFor } from './add-service-catalog.ts';
import { AWS_ECS_SERVICE } from './aws-ecs-service.ts';

const values = {
  ...defaultValues(AWS_ECS_SERVICE), aws_region: 'us-east-1', name: 'api',
  cluster: 'arn:aws:ecs:us-east-1:123456789012:cluster/production',
  task: 'arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',
  subnets: 'subnet-0123456789abcdef0, subnet-0123456789abcdef1',
  groups: 'sg-0123456789abcdef0',
};

test('ECS Fargate form exports a pinned service, network precondition and rollback', () => {
  assert.equal(addServicesFor('aws').find(service => service.id === 'amazon-elastic-container-service')?.terraform[0], AWS_ECS_SERVICE);
  const result = AWS_ECS_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /task_definition\s+= "arn:aws:ecs:us-east-1:123456789012:task-definition\/api:12"/);
  assert.match(result.files['main.tf']!, /launch_type\s+= "FARGATE"/);
  assert.match(result.files['main.tf']!, /assign_public_ip\s+= false/);
  assert.match(result.files['main.tf']!, /rollback\s+= true/);
  assert.match(result.files['main.tf']!, /must belong to the same VPC/);
  assert.match(result.files['SERVICE-SETUP.md']!, /stopped task reasons/);
  assert.match(result.files['providers.tf']!,/allowed_account_ids\s+= \["123456789012"\]/);
});

test('ECS rejects unpinned revisions, mismatched accounts and invalid network IDs', () => {
  const invalid = AWS_ECS_SERVICE.build({ ...values, task: values.task.replace(':12', ''), subnets: 'vpc-invalid', groups: '', replicas: -1 });
  for (const path of ['task', 'subnets', 'groups', 'replicas']) assert.ok(invalid.findings.some(f => f.path === path));
  assert.deepEqual(invalid.files,{});
  const wrongAccount = AWS_ECS_SERVICE.build({ ...values, task: values.task.replace('123456789012', '111111111111') });
  assert.ok(wrongAccount.findings.some(f => f.path === 'task' && /same account/.test(f.message)));
});

test('Fargate checks selected metadata and blocks malformed saved counts and public-IP choices',()=>{
 const result=AWS_ECS_SERVICE.build(values),code=result.files['main.tf']!;assert.match(code,/data "aws_ecs_cluster" "selected"/);assert.match(code,/data "aws_ecs_task_definition" "selected"/);assert.match(code,/requires_compatibilities, "FARGATE"/);assert.match(code,/network_mode == "awsvpc"/);assert.match(code,/available_ip_address_count > 0/);assert.match(result.files['SERVICE-SETUP.md']!,/plaintext container environment/);
 for(const changed of [{replicas:true},{replicas:null},{replicas:' '},{replicas:1.5},{public_ip:'unknown'},{aws_region:'unknown'}]){const invalid=AWS_ECS_SERVICE.build({...values,...changed} as any);assert.ok(invalid.findings.length);assert.deepEqual(invalid.files,{});}
 assert.deepEqual(AWS_ECS_SERVICE.build({...values,replicas:'1',public_ip:true}).findings,[]);
  for(const replicas of [0,'0']){const stopped=AWS_ECS_SERVICE.build({...values,replicas});assert.deepEqual(stopped.findings,[]);assert.match(stopped.files['main.tf']!,/desired_count\s+= 0/);assert.match(stopped.files['SERVICE-SETUP.md']!,/not evidence that the application is healthy/);}
});

const balanced={...values,load_balancing:'existing_tcp',target_group:'arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/api/0123456789abcdef',container:'api',container_port:8080,health_grace:60};
test('ECS can attach an existing IP target group and checks the actual pinned container port',()=>{
 const r=AWS_ECS_SERVICE.build(balanced);assert.deepEqual(r.findings,[]);
 const code=r.files['main.tf']!;
 for(const text of ['load_balancer {','aws_lb_target_group','load_balancer_arns','container_definitions','mapping.containerPort == 8080','target_type == "ip"'])assert.ok(code.includes(text),text);
 assert.match(code,/container_port\s+= 8080/);assert.match(code,/health_check_grace_period_seconds\s+= 60/);
 assert.match(r.files['SERVICE-SETUP.md']!,/does not create a load balancer/);
 const plain=AWS_ECS_SERVICE.build({...balanced,load_balancing:'none',target_group:'stale',container_port:true,health_grace:'bad'});
 assert.deepEqual(plain.findings,[]);assert.doesNotMatch(plain.files['main.tf']!,/load_balancer|health_check_grace_period_seconds|aws_lb_target_group/);
});
test('ECS rejects invalid active load-balancer settings without emitting code',()=>{
 for(const change of [{load_balancing:'unknown'},{target_group:balanced.target_group.replace('123456789012','210987654321')},{target_group:balanced.target_group.replace('us-east-1','us-west-2')},{target_group:['bad']},{container:'bad name'},{container_port:true},{container_port:0},{container_port:65536},{health_grace:true},{health_grace:3601}]){
  const r=AWS_ECS_SERVICE.build({...balanced,...change} as any);assert.ok(r.findings.length,JSON.stringify(change));assert.deepEqual(r.files,{});
 }
});

test('ECS hands off only desired count to an explicitly selected autoscaling controller',()=>{
 const result=AWS_ECS_SERVICE.build({...values,count_owner:'autoscaling'});assert.deepEqual(result.findings,[]);
 assert.match(result.files['main.tf']!,/ignore_changes\s+= \[desired_count\]/);
 assert.match(result.files['SERVICE-SETUP.md']!,/Later edits to the form count do not resize/);
 assert.doesNotMatch(result.files['main.tf']!,/aws_appautoscaling_policy/);
 assert.doesNotMatch(AWS_ECS_SERVICE.build(values).files['main.tf']!,/ignore_changes/);
 const bad=AWS_ECS_SERVICE.build({...values,count_owner:'unknown'});assert.ok(bad.findings.some(f=>f.path==='count_owner'));assert.deepEqual(bad.files,{});
});
