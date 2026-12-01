import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Blueprint} from '../kit/blueprint.ts';
import {addServicesFor} from './add-service-catalog.ts';
import {withAwsServiceEligibility} from './aws-service-eligibility.ts';

test('every retired catalog entry blocks lazy loading and code export even with saved existing-customer approval',()=>{
 const retired=addServicesFor('aws').filter(row=>row.availability?.status==='retired');
 assert.ok(retired.length>0);
 for(const row of retired){
  let builds=0,loads=0;
  const source:Blueprint={id:'retired-delivery-'+row.id,label:row.name,description:'Regression fixture',emits:[],inputs:[{id:'name',label:'Name',control:'text'}],
   async load(){loads++;},build(){builds++;return {files:{'unsafe.tf':'must never be exported'},findings:[]};}};
  const guarded=withAwsServiceEligibility(source,row.availability);
  assert.equal(guarded.inputs.length,0,row.id);
  for(const service_existing_customer of [true,false]){
   const result=guarded.build({service_existing_customer,name:'saved-name'},'fixture');
   assert.deepEqual(result.files,{},row.id);assert.ok(result.findings?.some(f=>f.code==='aws.service.retired'),row.id);
  }
  assert.equal(guarded.load,undefined,row.id);assert.equal(builds,0,row.id);assert.equal(loads,0,row.id);
  assert.match(row.availability!.reference,/^https:\/\/(?:docs\.aws\.amazon\.com|aws\.amazon\.com)\//,row.id);
 }
});
test('catalog setup aliases reference a different existing canonical product without an alias cycle',()=>{
 const rows=addServicesFor('aws'),byId=new Map(rows.map(row=>[row.id,row]));
 for(const row of rows.filter(row=>row.setupAliasOf)){
  const seen=new Set([row.id]);let target=byId.get(row.setupAliasOf!);assert.ok(target,row.id);
  while(target){assert.ok(!seen.has(target.id),row.id);seen.add(target.id);if(!target.setupAliasOf)break;target=byId.get(target.setupAliasOf);assert.ok(target,row.id);}
 }
});
