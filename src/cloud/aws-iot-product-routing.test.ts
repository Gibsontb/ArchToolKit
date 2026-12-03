import{test}from'node:test';import assert from'node:assert/strict';
import{addServicesFor}from'./add-service-catalog.ts';
import{awsAvailabilityForResource,AWS_SERVICE_AVAILABILITY}from'./aws-service-availability.ts';
import{withAwsServiceEligibility}from'./aws-service-eligibility.ts';
import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';
const auditTypes=['AWS::IoT::AccountAuditConfiguration','AWS::IoT::ScheduledAudit','AWS::IoT::MitigationAction'];
const detectTypes=['AWS::IoT::SecurityProfile','AWS::IoT::CustomMetric','AWS::IoT::Dimension'];
const managementTypes=['AWS::IoT::Job','AWS::IoT::JobTemplate'];

test('IoT products expose their existing native forms while preserving IoT Core and unrelated new service wiring',()=>{
 const rows=addServicesFor('aws'),core=rows.find(row=>row.id==='aws-iot-core')!,defender=rows.find(row=>row.id==='aws-iot-device-defender')!,management=rows.find(row=>row.id==='aws-iot-device-management')!;
 assert.deepEqual([...defender.native].sort(),[...auditTypes,...detectTypes].sort());assert.deepEqual([...management.native].sort(),managementTypes);
 for(const type of [...auditTypes,...detectTypes,...managementTypes])assert.ok(core.native.includes(type),type+' was removed from IoT Core');
 assert.equal(defender.setupAliasOf,undefined);assert.equal(management.setupAliasOf,undefined);assert.equal(defender.availability,undefined);
 assert.ok(rows.find(row=>row.id==='aws-control-catalog')!.terraform.some(build=>build.id==='aws_service_controlcatalog_read'));
 assert.ok(rows.find(row=>row.id==='aws-artifact')!.terraform.some(build=>build.id==='aws_service_artifact_report_download'));
});

test('only the exact Device Defender Detect resource types require established feature access',async()=>{
 const fixtures:Record<string,Record<string,string>>={
  'AWS::IoT::SecurityProfile':{SecurityProfileName:'ApprovedDetectProfile'},
  'AWS::IoT::CustomMetric':{MetricName:'batteryMetric',MetricType:'number'},
  'AWS::IoT::Dimension':{Name:'ApprovedTopics',Type:'TOPIC_FILTER',StringValues:'["device/+/status"]'},
 };
 for(const type of detectTypes){
  const availability=awsAvailabilityForResource(type)!;assert.equal(availability.status,'existing-customers-only');assert.equal(availability.effective,'2026-08-31');assert.match(availability.message,/Audit remains fully available/);
  const source=awsCloudFormationBuild(type)!;await source.load!();const guarded=withAwsServiceEligibility(source);
  assert.equal(guarded.inputs.filter(input=>input.id==='service_existing_customer').length,1);
  for(const service_existing_customer of [undefined,false,'false']){const rejected=guarded.build({...fixtures[type],service_existing_customer},'iot-detect');assert.deepEqual(rejected.files,{});assert.ok(rejected.findings?.some(f=>f.code==='aws.service.eligibility'));}
  const accepted=guarded.build({...fixtures[type],service_existing_customer:true},'iot-detect');assert.ok(!accepted.findings?.some(f=>f.severity==='error'),JSON.stringify(accepted.findings));
  const resource=JSON.parse(accepted.files['template.json']!).Resources.Service;assert.equal(resource.Type,type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');
 }
 assert.equal(AWS_SERVICE_AVAILABILITY['aws-iot-device-defender'],undefined,'the product must not inherit its Detect-only closure');
 for(const type of [...auditTypes,...managementTypes,'AWS::IoT::Thing'])assert.equal(awsAvailabilityForResource(type),undefined,type+' must remain independent of Detect eligibility');
});

test('Device Defender Audit keeps account and role properties without a Detect approval requirement',async()=>{
 const fixtures:Record<string,Record<string,string>>={
  'AWS::IoT::AccountAuditConfiguration':{AccountId:'123456789012',RoleArn:'arn:aws:iam::123456789012:role/IoTAuditRole',AuditCheckConfigurations:'{"DeviceCertificateExpiringCheck":{"Enabled":true}}'},
  'AWS::IoT::ScheduledAudit':{Frequency:'DAILY',TargetCheckNames:'["DEVICE_CERTIFICATE_EXPIRING_CHECK"]'},
  'AWS::IoT::MitigationAction':{RoleArn:'arn:aws:iam::123456789012:role/IoTAuditRole',ActionParams:'{"PublishFindingToSnsParams":{"TopicArn":"arn:aws:sns:us-east-1:123456789012:IoTAuditFindings"}}'},
 };
 for(const type of auditTypes){const source=awsCloudFormationBuild(type)!;await source.load!();const guarded=withAwsServiceEligibility(source);assert.ok(!guarded.inputs.some(input=>input.id==='service_existing_customer'));
  const result=guarded.build({...fixtures[type],service_existing_customer:false},'iot-audit');assert.ok(!result.findings?.some(f=>f.severity==='error'),JSON.stringify(result.findings));const resource=JSON.parse(result.files['template.json']!).Resources.Service;
  assert.equal(resource.Type,type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');
  if(type==='AWS::IoT::AccountAuditConfiguration'){assert.equal(resource.Properties.AccountId,fixtures[type]!.AccountId);assert.equal(resource.Properties.RoleArn,fixtures[type]!.RoleArn);}
 }
});
