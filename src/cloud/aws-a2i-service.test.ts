import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_A2I_SERVICE as b} from './aws-a2i-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const account='123456789012',prefix='arn:aws:sagemaker:us-east-1:'+account+':';
const values={...defaultValues(b),aws_region:'us-east-1',account,flow:prefix+'flow-definition/approved-flow',workteam:prefix+'workteam/private-crowd/approved-team',kms:'arn:aws:kms:us-east-1:'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',loop:'approved-task-1',service_existing_customer:true,approved:'true'};
test('private A2I task client retains actual review setup definitions and exports no payload or resource creation',()=>{
 const rows=addServicesFor('aws');for(const id of ['amazon-augmented-ai','amazon-a2i'])assert.ok(rows.find(s=>s.id===id)?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
  const r=b.build({...values,aws_region,flow:values.flow.replace('us-east-1',aws_region),workteam:values.workteam.replace('us-east-1',aws_region),kms:values.kms.replace('us-east-1',aws_region)});assert.deepEqual(r.findings,[]);assert.equal(JSON.parse(r.files['A2I-CONFIG.json']!).loop,values.loop);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['HUMAN-LOOP.py']!,/\.stop_human_loop\(|\.delete_human_loop\(|\.create_|ContentClassifiers/);
 }
});
test('private task client fails closed on missing eligibility, cross-scope/public recipients and unapproved output key',()=>{
 for(const bad of [{service_existing_customer:false},{approved:'false'},{account:'123'},{aws_region:'us-gov-west-1'},{flow:values.flow.replace(account,'000000000000')},{workteam:values.workteam.replace('private-crowd','public-crowd')},{workteam:values.workteam.replace('us-east-1','us-east-2')},{kms:values.kms.replace('key/','alias/')},{loop:'BAD NAME'},{loop:'a'.repeat(64)}]){const r=b.build({...values,...bad});assert.ok(r.findings.length,JSON.stringify(bad));assert.deepEqual(r.files,{});}
});
