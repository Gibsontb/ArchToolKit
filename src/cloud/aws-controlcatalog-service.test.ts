import{test}from'node:test';import assert from'node:assert/strict';import{AWS_CONTROL_CATALOG_SERVICE as b,CONTROL_CATALOG_OPERATIONS}from'./aws-controlcatalog-service.ts';import{defaultValues}from'../kit/blueprint.ts';import{addServicesFor}from'./add-service-catalog.ts';
import {metadataAuthorizationFixture} from '../testing/metadata-authorization.ts';
const auth=(region='us-east-1')=>JSON.stringify(metadataAuthorizationFixture('control-catalog',region));
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true',authorization_record:auth()},control='arn:aws:controlcatalog:::control/abc123',domain='arn:aws:controlcatalog:::domain/domain1',objective='arn:aws:controlcatalog:::objective/objective1',common='arn:aws:controlcatalog:::common-control/common1';
test('Control Catalog exposes all six read operations and relevant exact filters without control deployment',()=>{
 assert.ok(addServicesFor('aws').find(row=>row.id==='aws-control-catalog')!.terraform.includes(b));
 for(const[operation]of CONTROL_CATALOG_OPERATIONS){const result=b.build({...values,operation,control,domain,objective,common,mapping:'FRAMEWORK',token:'opaque=='});assert.deepEqual(result.findings,[]);const config=JSON.parse(result.files['CATALOG-CONFIG.json']!);assert.equal(config.operation,operation);assert.equal(config.pages,operation==='GET'?undefined:10);assert.equal(config.startToken,operation==='GET'?undefined:'opaque==');assert.equal(config.domain,operation==='OBJECTIVES'?domain:undefined);assert.equal(config.objective,operation==='COMMON'?objective:undefined);assert.equal(config.common,operation==='MAPPINGS'?common:undefined);assert.ok(result.files['READ-CATALOG.py']);assert.ok(!Object.keys(result.files).some(file=>file.endsWith('.tf')));assert.match(result.files['SERVICE-SETUP.md']!,/not your Control Tower governed regions/);}
});
test('Control Catalog rejects invalid owners, operations and active fields while ignoring hidden stale values',()=>{
 for(const bad of [{account:123456789012},{approved:true},{approved:'false'},{aws_region:'cn-north-1'},{operation:'ENABLE'},{pages:0},{pages:51},{pages:true},{token:{}},{token:'x'.repeat(1025)},{operation:'GET',control:'arn:aws-us-gov:controlcatalog:::control/abc123'},{operation:'GET',control:'arn:aws:controltower:us-gov-west-1::control/abc123'},{operation:'GET',control:''},{operation:'OBJECTIVES',domain:'not-an-arn'},{operation:'COMMON',objective:domain},{operation:'MAPPINGS',mapping:'ATO'}]){const result=b.build({...values,...bad} as never);assert.ok(result.findings.length,JSON.stringify(bad));assert.deepEqual(result.files,{});}
 const result=b.build({...values,operation:'GET',control,pages:false,token:{stale:true},domain:{stale:true}} as never);assert.deepEqual(result.findings,[]);
});

test('GovCloud catalog inputs bind controls and filters to the selected partition',()=>{
 for(const aws_region of ['us-gov-east-1','us-gov-west-1']){
  const gov={...values,aws_region,authorization_record:auth(aws_region),control:'arn:aws-us-gov:controlcatalog:::control/abc123',domain:'arn:aws-us-gov:controlcatalog:::domain/domain1',objective:'arn:aws-us-gov:controlcatalog:::objective/objective1',common:'arn:aws-us-gov:controlcatalog:::common-control/common1'};
  for(const[operation]of CONTROL_CATALOG_OPERATIONS)assert.deepEqual(b.build({...gov,operation,mapping:'ALL'}).findings,[],operation);
  assert.deepEqual(b.build({...gov,operation:'GET',control:'arn:aws-us-gov:controltower:us-gov-west-1::control/ABC'}).findings,[]);
  for(const bad of [{operation:'GET',control},{operation:'GET',control:'arn:aws-us-gov:controltower:us-east-1::control/ABC'},{operation:'OBJECTIVES',domain},{operation:'COMMON',objective},{operation:'MAPPINGS',common}])assert.ok(b.build({...gov,...bad}).findings.length);
 }
});

test('US1 FIPS server profile is explicit and retained commercial fields cannot change GovCloud endpoints',()=>{
 const legacy=b.build({...values,endpoint_profile:undefined}),standard=b.build({...values,endpoint_profile:'STANDARD'});
 assert.equal(legacy.files['CATALOG-CONFIG.json'],standard.files['CATALOG-CONFIG.json']);
 for(const[operation]of CONTROL_CATALOG_OPERATIONS){const result=b.build({...values,operation,control,domain,objective,common,mapping:'ALL',endpoint_profile:'FIPS_ENDPOINTS'});assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['CATALOG-CONFIG.json']!).endpointProfile,'FIPS_ENDPOINTS');}
 for(const endpoint_profile of ['',true,'AUTO',{}])assert.deepEqual(b.build({...values,endpoint_profile}as never).files,{});
 for(const endpoint_profile of ['FIPS_ENDPOINTS',true,{stale:true}]){const result=b.build({...values,aws_region:'us-gov-west-1',authorization_record:auth('us-gov-west-1'),endpoint_profile}as never);assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['CATALOG-CONFIG.json']!).endpointProfile,undefined);}
});
