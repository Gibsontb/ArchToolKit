import {test} from 'node:test';
import assert from 'node:assert/strict';
import {servicePlacementRegion as resolve,rawAwsRegionBinding} from './service-placement-region.ts';
import {awsServiceDelivery} from './aws-service-delivery.ts';
import type {BlueprintValues} from '../kit/blueprint.ts';

test('AWS deployment placement follows generated values rather than the original page seed',()=>{
 assert.equal(resolve('aws',{aws_region:'eu-south-1'},'af-south-1'),'eu-south-1');
 assert.equal(resolve('aws',{'p.region':'us-gov-west-1'},'us-east-1'),'us-gov-west-1');
 assert.equal(resolve('aws',{'r.region':'cn-north-1'},'us-east-1'),'cn-north-1');
 assert.equal(resolve('aws',{region:'us-west-2'},'us-east-1'),'us-west-2');
 assert.equal(resolve('aws',{aws_region:'us-east-1','p.region':'us-west-2'},'us-east-1','res_aws_instance',['p.region']),'us-west-2','Unused page seeds must not override the resource input');
 assert.equal(resolve('aws',{aws_region:'af-south-1'},'us-east-1','aws_service_account_region'),'af-south-1','Account control plane does not replace the target Region');
});
test('unresolved values and stacks do not claim a single verified AWS Region',()=>{
 for(const value of ['var.region',true,['us-west-2'],{value:'us-west-2'},''])assert.equal(resolve('aws',{aws_region:value} as unknown as BlueprintValues,'us-east-1'),'us-east-1');
 assert.equal(resolve('aws',{aws_region:'us-west-2'},'us-east-1','stack'),'us-east-1');
 assert.equal(resolve('azure',{region:'us-west-2'},'eastus'),'eastus');
});

test('guided Cases uses its approved region while raw mode ignores stale hidden recipe region',()=>{
 assert.equal(resolve('aws',{cases_setup:'NEW_DOMAIN_EXISTING_INSTANCE',aws_region:'us-east-1'},'us-west-2','cfn:AWS::Cases::Domain',['aws_region']),'us-east-1');
 assert.equal(resolve('aws',{cases_setup:'RAW',aws_region:'us-east-1'},'us-west-2','cfn:AWS::Cases::Domain',['aws_region']),'us-west-2');
});

test('guided IoT Job region follows its actual input while RAW ignores retained guided region',()=>{
 assert.equal(resolve('aws',{iot_job_setup:'SNAPSHOT_THINGS',aws_region:'us-east-1'},'us-west-2','cfn:AWS::IoT::Job',['aws_region']),'us-east-1');
 assert.equal(resolve('aws',{iot_job_setup:'RAW',aws_region:'us-east-1'},'us-west-2','cfn:AWS::IoT::Job',['aws_region']),'us-west-2');
});
test('raw AWS region binding never substitutes page seed for blank or unresolved actual inputs',()=>{
 const id='res_aws_s3_bucket',keys=['p.region','r.region'];
 for(const[value,status,marker]of[['var.reviewed_region','unresolved','UNRESOLVED'],['','unbound','UNBOUND']]as const){const values={'p.region':value,'r.region':''},binding=rawAwsRegionBinding(values,id,keys)!;assert.equal(binding.status,status);assert.equal(resolve('aws',values,'us-east-1',id,keys),marker);assert.ok(awsServiceDelivery({service:'S3',region:marker,account:'',engine:'terraform',files:{'main.tf':''},regionBinding:binding}).includes(status==='unresolved'?'region is unresolved':'region is unbound'));}
 assert.deepEqual(rawAwsRegionBinding({'p.region':'us-east-1','r.region':'us-west-2'},id,keys),{status:'literal',source:'resource',region:'us-west-2'});
 assert.deepEqual(rawAwsRegionBinding({'p.region':'us-east-1','r.region':'var.resource_region'},id,keys),{status:'unresolved',source:'resource'});
 assert.equal(resolve('aws',{'p.region':'eu-west-1','r.region':'us-west-2'},'us-east-1',id,['p.region']),'eu-west-1','Undeclared resource-region seed is ignored');
 assert.equal(rawAwsRegionBinding({'p.region':''},'aws_service_example'),undefined);
});
