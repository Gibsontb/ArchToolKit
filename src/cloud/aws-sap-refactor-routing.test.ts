import{test}from'node:test';import assert from'node:assert/strict';
import{addServicesFor}from'./add-service-catalog.ts';
import{awsAvailabilityForResource,AWS_SERVICE_AVAILABILITY}from'./aws-service-availability.ts';
import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';
import{withAwsServiceEligibility}from'./aws-service-eligibility.ts';
const types=['Application','Environment','Route','Service'].map(name=>'AWS::RefactorSpaces::'+name);
test('SAP and Refactor Spaces expose exact existing native forms without unrelated aliases',()=>{
 const rows=addServicesFor('aws'),sap=rows.find(row=>row.id==='aws-systems-manager-for-sap')!,refactor=rows.find(row=>row.id==='aws-migration-hub-refactor-spaces')!;
 assert.deepEqual(sap.native,['AWS::SystemsManagerSAP::Application']);assert.deepEqual([...refactor.native].sort(),[...types].sort());assert.equal(sap.setupAliasOf,undefined);assert.equal(refactor.setupAliasOf,undefined);
 assert.equal(AWS_SERVICE_AVAILABILITY[sap.id],undefined);assert.match(sap.description,/does not provision SAP servers/);
 for(const type of types){assert.ok(awsCloudFormationBuild(type));assert.equal(awsAvailabilityForResource(type)?.effective,'2025-11-07');}
 for(const type of ['AWS::SystemsManagerSAP::Application','AWS::SSM::Document','AWS::MigrationHub::ProgressUpdateStream'])assert.equal(awsAvailabilityForResource(type),undefined);
});
test('SAP registration preserves existing instances and is independent of unrelated SSM restrictions',async()=>{
 const source=awsCloudFormationBuild('AWS::SystemsManagerSAP::Application')!;await source.load!();const build=withAwsServiceEligibility(source);assert.ok(!build.inputs.some(input=>input.id==='service_existing_customer'));
 const result=build.build({ApplicationId:'ApprovedHana',ApplicationType:'HANA',Instances:'["i-0123456789abcdef0"]',Sid:'HDB',SapInstanceNumber:'00'},'sap-registration');assert.ok(!result.findings?.some(f=>f.severity==='error'),JSON.stringify(result.findings));const resource=JSON.parse(result.files['template.json']!).Resources.Service;
 assert.equal(resource.Type,'AWS::SystemsManagerSAP::Application');assert.deepEqual(resource.Properties.Instances,['i-0123456789abcdef0']);assert.equal(resource.DeletionPolicy,'Retain');
});
test('each Refactor resource requires established customer access and Environment preserves network intent',async()=>{
 for(const type of types){const source=awsCloudFormationBuild(type)!;await source.load!();const build=withAwsServiceEligibility(source);assert.equal(build.inputs.filter(i=>i.id==='service_existing_customer').length,1);for(const approved of [undefined,false,'false']){const result=build.build({service_existing_customer:approved},'refactor');assert.deepEqual(result.files,{});assert.ok(result.findings?.some(f=>f.code==='aws.service.eligibility'));}}
 const source=awsCloudFormationBuild('AWS::RefactorSpaces::Environment')!;await source.load!();const result=withAwsServiceEligibility(source).build({Name:'review-environment',Description:'Synthetic ongoing project',NetworkFabricType:'TRANSIT_GATEWAY',service_existing_customer:true},'refactor');assert.ok(!result.findings?.some(f=>f.severity==='error'),JSON.stringify(result.findings));const resource=JSON.parse(result.files['template.json']!).Resources.Service;assert.equal(resource.Properties.NetworkFabricType,'TRANSIT_GATEWAY');assert.equal(resource.UpdateReplacePolicy,'Retain');
});
