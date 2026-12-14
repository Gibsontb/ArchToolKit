import{test}from'node:test';import assert from'node:assert/strict';import{AWS_DIRECTORY_DATA_SERVICE as b,DIRECTORY_DATA_OPERATIONS,DIRECTORY_DATA_REGIONS}from'./aws-directory-data-service.ts';import{defaultValues}from'../kit/blueprint.ts';
import {metadataAuthorizationFixture} from '../testing/metadata-authorization.ts';
const auth=(region='us-east-1')=>JSON.stringify(metadataAuthorizationFixture('directory-data',region));
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',directory:'d-0123456789',approved:'true',authorization_record:auth()};
test('Directory Data exports four read-only operations and reviewed regional configuration without infrastructure',()=>{
 for(const[operation]of DIRECTORY_DATA_OPERATIONS){const r=b.build({...values,operation,principal:'TestGroup'});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['DIRECTORY-DATA-CONFIG.json']!);assert.equal(c.operation,operation);assert.equal(c.principal,['MEMBERS','GROUPS_FOR_MEMBER'].includes(operation)?'TestGroup':undefined);assert.ok(r.files['READ-DIRECTORY.py']);assert.ok(!Object.keys(r.files).some(path=>path.endsWith('.tf')));assert.match(r.files['SERVICE-SETUP.md']!,/never enables it automatically/);}
 for(const region of DIRECTORY_DATA_REGIONS)assert.deepEqual(b.build({...values,aws_region:region,authorization_record:auth(region)}).findings,[]);
});
test('Directory Data rejects malformed scope and active fields while ignoring hidden principal values',()=>{
 for(const bad of [{account:123456789012},{approved:true},{approved:'false'},{aws_region:'us-gov-west-1'},{directory:'d-wrong'},{directory:'d-01234567890'},{operation:'CREATE_USER'},{pages:true},{pages:0},{pages:51},{operation:'MEMBERS',principal:'name@other.example'},{operation:'MEMBERS',principal:'bad/name'},{operation:'MEMBERS',principal:' InventedGroup'},{operation:'MEMBERS',principal:'InventedGroup '},{operation:'GROUPS_FOR_MEMBER',principal:'x'.repeat(64)}]){const r=b.build({...values,...bad} as never);assert.ok(r.findings.length,JSON.stringify(bad));assert.deepEqual(r.files,{});}
 assert.deepEqual(b.build({...values,operation:'USERS',principal:{stale:true}} as never).findings,[]);
});

test('published FIPS endpoints are explicit while omitted or standard profiles preserve legacy config',()=>{
 const legacy=b.build({...values,endpoint_profile:undefined}),standard=b.build({...values,endpoint_profile:'STANDARD'});
 assert.equal(legacy.files['DIRECTORY-DATA-CONFIG.json'],standard.files['DIRECTORY-DATA-CONFIG.json']);
 assert.equal(JSON.parse(legacy.files['DIRECTORY-DATA-CONFIG.json']!).endpointProfile,undefined);
 for(const aws_region of DIRECTORY_DATA_REGIONS)for(const[operation]of DIRECTORY_DATA_OPERATIONS){
  const result=b.build({...values,aws_region,authorization_record:auth(aws_region),operation,principal:'TestGroup',endpoint_profile:'FIPS_ENDPOINTS'});
  assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['DIRECTORY-DATA-CONFIG.json']!).endpointProfile,'FIPS_ENDPOINTS');
 }
 for(const endpoint_profile of ['',true,'AUTO','https://override.invalid',{}])assert.deepEqual(b.build({...values,endpoint_profile}as never).files,{});
 assert.deepEqual(b.build({...values,aws_region:'us-gov-west-1',endpoint_profile:'FIPS_ENDPOINTS'}).files,{});
});
