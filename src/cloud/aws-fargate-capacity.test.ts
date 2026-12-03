import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,type BlueprintValues} from '../kit/blueprint.ts';
import {AWS_ECS_SERVICE} from './aws-ecs-service.ts';
import {AWS_ECS_APP_SERVICE} from './aws-ecs-app-service.ts';
const base={aws_region:'us-east-1',name:'application',cluster:'arn:aws:ecs:us-east-1:123456789012:cluster/production',task:'arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',execution_role:'arn:aws:iam::123456789012:role/EcsExecution',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'a'.repeat(64),subnets:'subnet-0123456789abcdef0',groups:'sg-0123456789abcdef0'};
const forms=[AWS_ECS_SERVICE,AWS_ECS_APP_SERVICE];
test('Fargate capacity modes preserve launch-type default and emit explicit Spot/mixed strategies',()=>{
 for(const blueprint of forms){
  const values={...defaultValues(blueprint),...base};
  const normal=blueprint.build({...values,capacity_mode:'on-demand',capacity_base:true,capacity_spot_weight:'stale'});assert.deepEqual(normal.findings,[]);assert.match(normal.files['main.tf']!,/launch_type\s+= "FARGATE"/);assert.doesNotMatch(normal.files['main.tf']!,/capacity_provider_strategy|aws_ecs_cluster_capacity_providers/);assert.equal(normal.files['CAPACITY-CHECK.ps1'],undefined);
  for(const capacity_mode of ['spot','mixed']){
   const r=blueprint.build({...values,capacity_mode,capacity_base:1,capacity_on_demand_weight:0,capacity_spot_weight:4});assert.deepEqual(r.findings,[]);const code=r.files['main.tf']!;
   assert.doesNotMatch(code,/launch_type\s*=/);assert.match(code,/capacity_provider_strategy/);assert.match(code,/FARGATE_SPOT/);assert.match(code,/force_new_deployment\s+= true/);assert.match(code,/platform_version\s+= "1.4.0"/);
   assert.match(r.files['CAPACITY-CHECK.ps1']!,/describe-capacity-providers/);assert.doesNotMatch(r.files['CAPACITY-CHECK.ps1']!,/'put-cluster-capacity-providers'|'create-service'|'update-service'|'run-task'|'stop-task'/);
   if(capacity_mode==='mixed'){assert.match(code,/base\s+= 1/);assert.match(code,/weight\s+= 4/);}
   if(blueprint===AWS_ECS_APP_SERVICE){assert.match(code,/resource "aws_ecs_cluster_capacity_providers"/);assert.match(code,/depends_on\s+= \[aws_ecs_cluster_capacity_providers.configured\]/);assert.match(code,/stopTimeout\s+= 120/);assert.doesNotMatch(r.files['CAPACITY-CHECK.ps1']!,/describe-clusters/);}
   else{assert.doesNotMatch(code,/resource "aws_ecs_cluster_capacity_providers"/);assert.doesNotMatch(code,/data\.aws_ecs_cluster\.selected\.capacity_providers/);assert.match(code,/operating_system_family/);assert.match(r.files['CAPACITY-CHECK.ps1']!,/describe-clusters/);assert.match(r.files['CAPACITY-CHECK.ps1']!,/capacityProviders/);}
  }
 }
});
test('Fargate mixed weights use API bounds and reject malformed or all-zero selections without code',()=>{
 for(const blueprint of forms){
  const values={...defaultValues(blueprint),...base,capacity_mode:'mixed',capacity_base:1,capacity_on_demand_weight:1,capacity_spot_weight:1};
  for(const change of [{capacity_mode:'unknown'},{capacity_base:true},{capacity_base:-1},{capacity_base:100001},{capacity_on_demand_weight:1001},{capacity_spot_weight:null},{capacity_spot_weight:' '},{capacity_on_demand_weight:0,capacity_spot_weight:0},{capacity_base:[1]}]){const r=blueprint.build({...values,...change} as unknown as BlueprintValues);assert.ok(r.findings.some(f=>String(f.path).startsWith('capacity_')),JSON.stringify(change));assert.deepEqual(r.files,{});}
  const boundary=blueprint.build({...values,capacity_base:100000,capacity_on_demand_weight:1000,capacity_spot_weight:0});assert.deepEqual(boundary.findings,[]);assert.match(boundary.files['main.tf']!,/base\s+= 100000/);
 }
});
