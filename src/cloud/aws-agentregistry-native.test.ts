import {test} from 'node:test';import assert from 'node:assert/strict';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';import {defaultValues} from '../kit/blueprint.ts';import {AGENTREGISTRY_US_REGIONS} from './aws-agentregistry-native.ts';import {addServicesFor} from './add-service-catalog.ts';
const jwt=(restrictions:Record<string,unknown>)=>JSON.stringify({AuthorizerConfiguration:{CustomJWTAuthorizer:{DiscoveryUrl:'https://approved.invalid/.well-known/openid-configuration',...restrictions}}});
test('Agent Registry control uses actual canonical resources and explicit native approval/auth choices',async()=>{
 const rows=addServicesFor('aws'),alias=rows.find(row=>row.id==='agent-registry-control')!,canonical=rows.find(row=>row.id==='aws-agent-registry')!;assert.equal(alias.setupAliasOf,canonical.id);assert.deepEqual(alias.native,canonical.native);assert.deepEqual(alias.terraform,canonical.terraform);
 assert.equal(alias.category,'ai-ml');assert.equal(canonical.category,'ai-ml');
 const b=awsCloudFormationBuild('AWS::AgentRegistry::Registry')!;await b.load!();const defaults=defaultValues(b);assert.equal(defaults.AuthorizerType,'AWS_IAM');assert.equal(defaults.registry_approval,'MANUAL');
 for(const aws_region of AGENTREGISTRY_US_REGIONS)for(const registry_approval of ['MANUAL','APPROVE_ALL'])for(const restriction of [undefined,{AllowedAudience:['approved-api']},{AllowedClients:['approved-client']},{AllowedScopes:['read']},{CustomClaims:[{InboundTokenClaimName:'tenant',InboundTokenClaimValueType:'STRING',AuthorizingClaimMatchValue:{ClaimMatchOperator:'EQUALS',ClaimMatchValue:{MatchValueString:'synthetic-tenant'}}}]}]){
  const values={...defaults,Name:'approved-registry',aws_region,registry_approval,...(restriction?{AuthorizerType:'CUSTOM_JWT',DiscoveryConfiguration:jwt(restriction)}:{})},result=b.build(values,'test');assert.deepEqual(result.findings,[]);
  const resource=JSON.parse(result.files['template.json']!).Resources.Service;assert.equal(resource.Type,'AWS::AgentRegistry::Registry');assert.deepEqual(resource.Properties.ApprovalConfiguration.AutoApprovalRules,registry_approval==='MANUAL'?[]:['APPROVE_ALL']);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(JSON.parse(result.files['PLACEMENT.json']!).region,aws_region);assert.match(result.files['SERVICE-SETUP.md']!,/creates no record and approves nothing/);
 }
 for(const overrides of [{aws_region:'us-gov-west-1'},{aws_region:'us-west-1'},{Name:'bad name'},{Name:'a'.repeat(65)},{registry_approval:''},{AuthorizerType:''},{AuthorizerType:'AWS_IAM',DiscoveryConfiguration:jwt({AllowedAudience:['test']})},{AuthorizerType:'CUSTOM_JWT',DiscoveryConfiguration:jwt({})},{AuthorizerType:'CUSTOM_JWT',DiscoveryConfiguration:jwt({AllowedClients:[]})},{AuthorizerType:'CUSTOM_JWT',DiscoveryConfiguration:jwt({AllowedAudience:['test']}).replace('https:','http:')}]){
  const result=b.build({...defaults,aws_region:'us-east-1',Name:'approved-registry',...overrides},'test');assert.deepEqual(result.files,{});assert.ok(result.findings?.some(f=>f.severity==='error'));
 }
});
test('advanced Registry settings keep detection pairs, regional CMKs and metadata schema text consistent',async()=>{
 const b=awsCloudFormationBuild('AWS::AgentRegistry::Registry')!;await b.load!();
 const base={...defaultValues(b),Name:'synthetic-advanced',aws_region:'us-east-1'},key='arn:aws:kms:us-east-1:123456789012:key/11111111-2222-3333-4444-555555555555';
 const schema=JSON.stringify({type:'object',properties:{owner:{type:'string'},reviewed:{type:'boolean'}}});
 for(const overrides of [{AutoDetectionEnabled:'true',AutoDetectionScope:'ORGANIZATION'},{AutoDetectionEnabled:'false',AutoDetectionScope:'ORGANIZATION'},{EncryptionConfiguration:JSON.stringify({KmsKeyArn:key})},{CustomMetadataSchemaConfiguration:JSON.stringify({DefaultSchema:schema})},{CustomMetadataSchemaConfiguration:JSON.stringify({RecordTypeSchemaOverrides:[{RecordType:'CUSTOM',Schema:schema}]})}]){
  const result=b.build({...base,...overrides},'test');assert.deepEqual(result.findings,[]);const properties=JSON.parse(result.files['template.json']!).Resources.Service.Properties;
  if('AutoDetectionEnabled' in overrides){assert.equal(properties.AutoDetectionEnabled,overrides.AutoDetectionEnabled==='true');assert.equal(properties.AutoDetectionScope,'ORGANIZATION');}
  if('EncryptionConfiguration' in overrides)assert.equal(properties.EncryptionConfiguration.KmsKeyArn,key);
  assert.match(result.files['SERVICE-SETUP.md']!,/omitting settings is a no-op/);
 }
 for(const overrides of [{AutoDetectionEnabled:'true'},{AutoDetectionEnabled:'false'},{AutoDetectionScope:'ORGANIZATION'},{AutoDetectionEnabled:'1',AutoDetectionScope:'ORGANIZATION'},{EncryptionConfiguration:JSON.stringify({KmsKeyArn:key.replace('us-east-1','us-west-2')})},{EncryptionConfiguration:'{"KmsKeyArn":"arn:aws:kms:us-east-1:123456789012:key/mrk-11111111111111111111111111111111"}'},{EncryptionConfiguration:'{}'},{CustomMetadataSchemaConfiguration:'{"DefaultSchema":"not JSON"}'},{CustomMetadataSchemaConfiguration:JSON.stringify({RecordTypeSchemaOverrides:[{RecordType:'CUSTOM',Schema:schema},{RecordType:'CUSTOM',Schema:schema}]})}]){
  const result=b.build({...base,...overrides},'test');assert.deepEqual(result.files,{});assert.ok(result.findings?.some(f=>f.severity==='error'));
 }
});
