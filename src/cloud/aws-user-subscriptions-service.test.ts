import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AWS_USER_SUBSCRIPTIONS_SERVICE as b } from './aws-user-subscriptions-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const base={aws_region:'us-east-1',account:'123456789012',instance:'i-0123456789abcdef0',directory:'d-0123456789',approved:'true'};
test('exports finite offline-first exact instance request and owner-run code without provisioning',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='aws-license-manager-user-subscriptions')?.terraform[0],b);
  const out=b.build(base);assert.deepEqual(out.findings,[]);
  assert.deepEqual(JSON.parse(out.files['LIST-INSTANCES-REQUEST.json']!),{Filters:[{Attribute:'InstanceId',Operation:'eq',Value:base.instance}],MaxResults:100});
  const config=JSON.parse(out.files['USER-SUBSCRIPTIONS-CONFIG.json']!);
  assert.equal(config.directory,base.directory);assert.equal(config.ownerScopeReviewed,true);assert.equal(config.authorizationGranted,false);assert.equal(config.independentlyVerified,false);assert.equal(config.approved,undefined);
  assert.ok(out.files['READ-USER-SUBSCRIPTIONS.py']!.includes("if not execute:"));
  assert.ok(!Object.keys(out.files).some(k=>k.endsWith('.tf')));
});
test('rejects unapproved, wildcard, foreign partition and coerced scope without echo',()=>{
  for(const change of [{approved:'false'},{instance:'i-*'},{directory:'private-secret-marker'},{aws_region:'us-gov-west-1'},{account:'123'}]){
    const out=b.build({...base,...change});assert.deepEqual(out.files,{});assert.ok(out.findings.length);assert.ok(!JSON.stringify(out).includes('private-secret-marker'));
  }
});
