import{test}from'node:test';import assert from'node:assert/strict';import{AWS_DIRECTORY_DATA_SERVICE as b,DIRECTORY_DATA_OPERATIONS,DIRECTORY_DATA_REGIONS}from'./aws-directory-data-service.ts';import{defaultValues}from'../kit/blueprint.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',directory:'d-0123456789',approved:'true'};
test('Directory Data exports four read-only operations and reviewed regional configuration without infrastructure',()=>{
 for(const[operation]of DIRECTORY_DATA_OPERATIONS){const r=b.build({...values,operation,principal:'TestGroup'});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['DIRECTORY-DATA-CONFIG.json']!);assert.equal(c.operation,operation);assert.equal(c.principal,['MEMBERS','GROUPS_FOR_MEMBER'].includes(operation)?'TestGroup':undefined);assert.ok(r.files['READ-DIRECTORY.py']);assert.ok(!Object.keys(r.files).some(path=>path.endsWith('.tf')));assert.match(r.files['SERVICE-SETUP.md']!,/never enables it automatically/);}
 for(const region of DIRECTORY_DATA_REGIONS)assert.deepEqual(b.build({...values,aws_region:region}).findings,[]);
});
test('Directory Data rejects malformed scope and active fields while ignoring hidden principal values',()=>{
 for(const bad of [{account:123456789012},{approved:true},{approved:'false'},{aws_region:'us-gov-west-1'},{directory:'d-wrong'},{directory:'d-01234567890'},{operation:'CREATE_USER'},{pages:true},{pages:0},{pages:51},{operation:'MEMBERS',principal:'name@other.example'},{operation:'MEMBERS',principal:'bad/name'},{operation:'MEMBERS',principal:' InventedGroup'},{operation:'MEMBERS',principal:'InventedGroup '},{operation:'GROUPS_FOR_MEMBER',principal:'x'.repeat(64)}]){const r=b.build({...values,...bad} as never);assert.ok(r.findings.length,JSON.stringify(bad));assert.deepEqual(r.files,{});}
 assert.deepEqual(b.build({...values,operation:'USERS',principal:{stale:true}} as never).findings,[]);
});
