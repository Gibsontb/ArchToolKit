import {it}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';
import{AWS_BEDROCK_CLIENT_SERVICE as client}from'./aws-bedrock-client-service.ts';import{AWS_BEDROCK_SERVICE as setup}from'./aws-bedrock-service.ts';
const values={...defaultValues(client),aws_region:'us-east-1',role:'arn:aws:iam::123456789012:role/team/Application',model:'amazon.nova-micro-v1:0'};
it('exports only existing-role SDK artifacts with exact qualified client/config/dependency bytes',()=>{
 assert.deepEqual(client.inputs.map(input=>input.id),setup.inputs.filter(input=>input.id!=='name').map(input=>input.id));assert.deepEqual(client.emits,[]);
 for(const extra of [{},{mode:'STREAM',guardrail:'arn:aws:bedrock:us-east-1:123456789012:guardrail/abc123',guardrail_version:'2',project:'arn:aws:bedrock:us-east-1:123456789012:project/reviewed',endpoint_mode:'FIPS'},{aws_region:'us-gov-west-1',role:'arn:aws-us-gov:iam::123456789012:role/Application',endpoint_mode:'FIPS'}]){
  const actual=client.build({...values,...extra});const parent=setup.build({...values,...extra,name:'ExistingRoleClientValidation'});assert.deepEqual(actual.findings,[]);assert.deepEqual(Object.keys(actual.files).sort(),['CLIENT-SETUP.md','CLIENT.py','client-config.json','requirements.txt']);
  for(const name of ['CLIENT.py','client-config.json','requirements.txt'])assert.equal(actual.files[name],parent.files[name],name);
  assert.match(actual.files['CLIENT-SETUP.md']!,/Before any prompt, the data owner must explicitly approve/);assert.match(actual.files['CLIENT-SETUP.md']!,/does not create permissions/);assert.match(actual.files['CLIENT.py']!,/confirm-approved-invoke/);
 }
});
it('retains the qualified configuration rejections without exposing policy-name requirements',()=>{
 for(const extra of [{role:'*'},{model:'arn:aws:bedrock:us-east-1:123456789012:inference-profile/example'},{mode:'BATCH'},{tokens:0},{aws_region:'us-west-1'},{aws_region:'eu-west-1',endpoint_mode:'FIPS'},{project:'arn:aws:bedrock:us-east-1:999999999999:project/default'},{guardrail:'arn:aws:bedrock:us-east-1:123456789012:guardrail/abc123',guardrail_version:''}]){const actual=client.build({...values,...extra});assert.deepEqual(actual.files,{});assert.ok(actual.findings?.some(f=>f.severity==='error'));}
 assert.deepEqual(client.build({...values,name:'ignored invalid policy/name'}).findings,[]);
});
