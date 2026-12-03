import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Blueprint,BlueprintInput} from '../kit/blueprint.ts';
import {withAwsServiceEligibility,withAwsGroupEligibility} from './aws-service-eligibility.ts';
import {SERVICE_ENTRY_GUIDANCE,setupRoutesForRegion} from './service-entry-guidance.ts';

test('EKS Fargate exclusions apply to raw and native build paths without disabling managed nodes',()=>{
 for(const emitted of ['aws_eks_fargate_profile','AWS::EKS::FargateProfile']){
  let built=0;const source:Blueprint={id:'profile',label:'Profile',description:'Profile',emits:[emitted],inputs:emitted.startsWith('AWS::')?[]:[{id:'p.region',label:'Region',control:'text'}],build(){built++;return{files:{'profile.tf':'owned'},findings:[]};}};
  const guarded=withAwsServiceEligibility(source);
  for(const region of ['us-gov-east-1','us-gov-west-1']){const r=guarded.build({'p.region':region,aws_region:region},'profile');assert.deepEqual(r.files,{});assert.ok(r.findings!.some(f=>f.code==='aws.region.eks-fargate'));}
  assert.equal(built,0);assert.ok(guarded.build({'p.region':'us-east-1',aws_region:'us-east-1'},'profile').files['profile.tf']);
  for(const region of ['cn-north-1','cn-northwest-1'])assert.ok(guarded.build({'p.region':region,aws_region:region},'profile').files['profile.tf'],'AWS China explicitly supports EKS Fargate');
  const managed={...source,emits:['aws_eks_node_group']};assert.equal(withAwsServiceEligibility(managed),managed);
  assert.ok(withAwsGroupEligibility([{target:'aws',label:'AWS',blueprints:[source]}])[0]!.blueprints[0]!.build({'p.region':'us-gov-west-1',aws_region:'us-gov-west-1'},'profile').findings!.length);
 }
});
test('region guards retain lazy schemas and use the declared region rather than unused page seeds',async()=>{
 let fields:readonly BlueprintInput[]=[];const source:Blueprint={id:'profile',label:'Profile',description:'Profile',emits:['aws_eks_fargate_profile'],get inputs(){return fields;},async load(){fields=[{id:'p.region',label:'Region',control:'text'}];},build(){return{files:{'profile.tf':'owned'},findings:[]};}};
 const guarded=withAwsServiceEligibility(source);assert.equal(guarded.inputs.length,0);await guarded.load!();assert.equal(guarded.inputs[0]!.id,'p.region');
 assert.deepEqual(guarded.build({'p.region':'us-gov-west-1',aws_region:'us-east-1'},'profile').files,{});
 assert.ok(guarded.build({'p.region':'us-east-1',aws_region:'us-gov-west-1'},'profile').files['profile.tf']);
});
test('Fargate choices exclude EKS in GovCloud and retain documented China support',()=>{
 const routes=SERVICE_ENTRY_GUIDANCE.aws!['aws-fargate']!.setups!;assert.equal(setupRoutesForRegion(routes,'us-east-1').length,3);
 for(const region of ['us-gov-west-1','us-gov-east-1'])assert.deepEqual(setupRoutesForRegion(routes,region).map(route=>route.blueprint),['aws_service_ecs_application','aws_service_ecs']);
 for(const region of ['cn-north-1','cn-northwest-1'])assert.equal(setupRoutesForRegion(routes,region).length,3);
});
