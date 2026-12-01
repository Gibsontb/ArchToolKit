import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,isVisible} from '../kit/blueprint.ts';
import {AWS_COMPREHENDMEDICAL_SERVICE as b,MEDICAL_OPERATIONS} from './aws-comprehendmedical-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('clinical text client exports the exact selected operation and no payload or infrastructure',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='amazon-comprehend-medical')?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const operation of Object.keys(MEDICAL_OPERATIONS))for(const data of ['synthetic','health']){
  const r=b.build({...values,aws_region,operation,data,health_approved:'true'});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['MEDICAL-CONFIG.json']!);assert.equal(c.operation,operation);assert.equal(c.healthApproved,data==='health');
  assert.deepEqual(JSON.parse(r.files['EXISTING-ROLE-PERMISSIONS.json']!).Statement[0].Action,['comprehendmedical:'+MEDICAL_OPERATIONS[operation as keyof typeof MEDICAL_OPERATIONS]]);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['ANALYZE.py']!,/\.start_|\.create_|\.put_|\.update_/);
 }
 assert.ok(!b.inputs.some(i=>i.id==='text'));
});
test('health data requires independent agreements/boundary approval and does not inherit synthetic defaults',()=>{
 for(const bad of [{account:'123'},{approved:'false'},{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{operation:'DetectEntities'},{data:'other'},{data:'health',health_approved:'false'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 const input=b.inputs.find(i=>i.id==='health_approved')!;assert.equal(isVisible(input,{data:'synthetic'}),false);assert.equal(isVisible(input,{data:'health'}),true);
});
