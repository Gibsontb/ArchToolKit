import{test}from'node:test';import assert from'node:assert/strict';
import{addServicesFor}from'./add-service-catalog.ts';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';import{withAwsServiceEligibility}from'./aws-service-eligibility.ts';import{awsAvailabilityForResource}from'./aws-service-availability.ts';
const types=['ConfigurationSet','OptOutList','PhoneNumber','Pool','ProtectConfiguration','Registration','RegistrationAttachment','ResourcePolicy','SenderId','VerifiedDestinationNumber'].map(name=>'AWS::SMSVOICE::'+name);
test('current v2 owns all ten original native resources and legacy v1 points to distinct setup without aliasing',()=>{
 const rows=addServicesFor('aws'),v2=rows.find(r=>r.id==='amazon-pinpoint-sms-voice-v2')!,legacy=rows.find(r=>r.id==='amazon-pinpoint-sms-and-voice-service')!;
 assert.deepEqual([...v2.native].sort(),[...types].sort());assert.deepEqual(legacy.native,[]);assert.equal(v2.setupAliasOf,undefined);assert.equal(legacy.setupAliasOf,undefined);assert.equal(legacy.runtimeApi?.setupService,v2.id);assert.match(v2.name,/End User Messaging/);assert.match(v2.description,/defaults all country capabilities to ALLOW/);for(const type of types){assert.ok(awsCloudFormationBuild(type));assert.equal(awsAvailabilityForResource(type),undefined);}
});
test('configuration and opt-out structure generation preserves explicit values without messaging or lifecycle gate',async()=>{
 for(const[type,values]of [['AWS::SMSVOICE::ConfigurationSet',{ConfigurationSetName:'ReviewedDelivery',MessageFeedbackEnabled:false}],['AWS::SMSVOICE::OptOutList',{OptOutListName:'PreservedSuppression'}]] as const){
  const source=awsCloudFormationBuild(type)!;await source.load!();const build=withAwsServiceEligibility(source);assert.ok(!build.inputs.some(i=>i.id==='service_existing_customer'));const result=build.build(values,'sms-v2');assert.ok(!result.findings?.some(f=>f.severity==='error'),JSON.stringify(result.findings));const template=JSON.parse(result.files['template.json']!);assert.equal(Object.keys(template.Resources).length,1);const resource=template.Resources.Service;assert.equal(resource.Type,type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');for(const[key,value]of Object.entries(values))assert.equal(resource.Properties[key],value);
 }
});
