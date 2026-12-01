import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_SECURITYIR_SERVICE as b} from './aws-securityir-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),account:'123456789012',approved:'true'};
test('Security Incident Response exports membership metadata without cases, contacts, enrollment or cancellation',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='aws-security-incident-response')?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
  const r=b.build({...values,aws_region});assert.deepEqual(r.findings,[]);assert.equal(JSON.parse(r.files['SECURITYIR-CONFIG.json']!).region,aws_region);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['MEMBERSHIPS.py']!,/\.get_membership\(|\.list_cases\(|\.get_case\(|\.create_|\.cancel_|\.update_|\.get_finding/);
  assert.match(r.files['SERVICE-SETUP.md']!,/different managing accounts|Different managing accounts/);
 }
});
test('membership report requires explicit account, supported control endpoint and metadata approval',()=>{
 for(const bad of [{account:'123'},{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{approved:'false'}])assert.ok(b.build({...values,aws_region:'us-east-1',...bad}).findings.length,JSON.stringify(bad));
});
