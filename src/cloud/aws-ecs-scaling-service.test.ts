import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_ECS_SCALING_SERVICE as blueprint} from './aws-ecs-scaling-service.ts';
import {AWS_AUTOSCALING_SERVICE} from './aws-autoscaling-service.ts';
import {AWS_ECS_SERVICE} from './aws-ecs-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-cpu',account:'123456789012',cluster:'existing-cluster',service:'existing-service',approved:'true'};
test('ECS CPU scaling preserves catalog subsets and registers owned bounded target with explicit stage/direction',()=>{
  const rows=addServicesFor('aws');assert.equal(rows.find(s=>s.id==='application-auto-scaling')?.terraform[0],blueprint);
  assert.equal(rows.find(s=>s.id==='taxonomy:autoscaling')?.terraform[0],AWS_AUTOSCALING_SERVICE);assert.ok(rows.find(s=>s.id==='taxonomy:autoscaling')?.terraform.includes(blueprint));assert.equal(rows.find(s=>s.id==='taxonomy:autoscaling')?.setupAliasOf,undefined);
  assert.equal(rows.find(s=>s.id==='amazon-elastic-container-service')?.terraform[0],AWS_ECS_SERVICE);assert.ok(rows.find(s=>s.id==='amazon-elastic-container-service')?.terraform.includes(blueprint));
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const activation of ['staged','active'])for(const direction of ['out_only','in_out']){
    const r=blueprint.build({...values,aws_region,activation,direction});assert.deepEqual(r.findings,[]);const main=r.files['main.tf']!;
    assert.match(main,/data.aws_ecs_service.existing.desired_count >= 1 && data.aws_ecs_service.existing.desired_count <= 4/);assert.match(main,/launch_type == "FARGATE"/);assert.match(main,/scheduling_strategy == "REPLICA"/);
    assert.match(main,new RegExp('dynamic_scaling_out_suspended\\s+= '+(activation==='staged')));assert.match(main,new RegExp('dynamic_scaling_in_suspended\\s+= '+(activation==='staged'||direction==='out_only')));assert.match(main,/scheduled_scaling_suspended\s+= true/);assert.match(main,new RegExp('disable_scale_in\\s+= '+(direction==='out_only')));
    assert.match(main,/ECSServiceAverageCPUUtilization/);assert.equal((main.match(/prevent_destroy = true/g)||[]).length,2);
    assert.match(r.files['providers.tf']!,new RegExp('https://application-autoscaling\\.'+aws_region+'\\.amazonaws.com'));assert.match(r.files['providers.tf']!,/alias\s+= "metadata"/);assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= true/);assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= false/);
    assert.doesNotMatch(main,/resource "aws_ecs_service"|aws_iam_|aws_appautoscaling_scheduled_action|local-exec/);assert.doesNotMatch(r.files['INSPECT.py']!,/register_scalable_target\(|put_scaling_policy\(|update_service\(/);
  }
});
test('ECS CPU scaling blocks invalid bounds/CPU/cooldowns, broad identifiers and missing owner approval',()=>{
  for(const bad of [{minimum:'0'},{minimum:'1.5'},{maximum:'0'},{maximum:'1001'},{minimum:'4',maximum:'3'},{cpu:'9'},{cpu:'91'},{scale_in:'59'},{scale_out:'3601'},{activation:'auto'},{direction:'all'},{cluster:'*'},{service:'a/b'},{account:'123'},{approved:'false'},{aws_region:'eu-west-1'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
