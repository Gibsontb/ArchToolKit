import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_SUSTAINABILITY_SERVICE as b} from './aws-sustainability-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',start:'2025-01',end:'2026-01',approved:'true'};
test('Sustainability own-account monthly reporting retains distinct accounting views without creating resources',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='aws-sustainability')?.terraform.includes(b));
 for(const method of ['both','lbm','mbm'])for(const group of ['none','service','region','service-region']){
  const r=b.build({...values,method,group});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['SUSTAINABILITY-CONFIG.json']!);assert.equal(c.method,method);assert.equal(c.group,group);assert.equal(c.start,'2025-01');
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['SUSTAINABILITY-REPORT.py']!,/\.create_|\.update_|\.delete_/);
  assert.match(r.files['SERVICE-SETUP.md']!,/NEVER be added together/);
 }
});
test('Sustainability rejects foreign endpoints, malformed periods and missing approval',()=>{
 for(const bad of [{aws_region:'us-west-2'},{aws_region:'us-gov-west-1'},{account:'123'},{approved:'false'},{start:'2025-13'},{start:'2025-1'},{start:'0000-01'},{end:'2025-01'},{end:'2024-12'},{method:'total'},{group:'organization'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
