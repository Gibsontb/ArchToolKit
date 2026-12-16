import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addServicesFor } from './add-service-catalog.ts';
import { AWS_SERVICE_AVAILABILITY,awsAvailabilityForResource } from './aws-service-availability.ts';

test('historical Chime Business Calling label follows application retirement without disabling SDK voice',()=>{
 const rows=addServicesFor('aws'),retired=rows.find(row=>row.id==='amazon-chime-business-calling-a-service-sold-by-amcs-llc')!;
 assert.equal(retired.availability?.status,'retired');assert.equal(retired.availability?.effective,'2026-02-20');assert.match(retired.availability!.message,/phone-number porting/);assert.equal(retired.terraform.length+retired.ansible.length+retired.native.length,0);
 for(const id of ['amazon-chime-sdk','amazon-chime-sdk-voice','amazon-chime-sdk-meetings','amazon-chime-sdk-messaging','amazon-chime-sdk-identity','amazon-chime-sdk-media-pipelines','amazon-chime-voice-connector-a-service-sold-by-amcs-llc'])assert.notEqual(rows.find(row=>row.id===id)!.availability?.status,'retired',id);
 assert.equal(awsAvailabilityForResource('aws_chime_voice_connector'),undefined);assert.equal(awsAvailabilityForResource('AWS::Chime::VoiceConnector'),undefined);
});

test('Managed Blockchain Access and Query require existing eligibility before their upcoming shutdown',()=>{
 const rows=addServicesFor('aws');for(const id of ['amazon-managed-blockchain','amazon-managed-blockchain-query']){
  const availability=rows.find(row=>row.id===id)!.availability!;assert.equal(availability.status,'existing-customers-only');assert.equal(availability.effective,'2026-10-29');assert.match(availability.message,/September29,2027/);assert.match(availability.message,/Query is a separate public-chain data API/);
 }
 for(const type of ['aws_managedblockchain_node','AWS::ManagedBlockchain::Accessor','AWS::ManagedBlockchain::Member','AWS::ManagedBlockchain::Node'])assert.equal(awsAvailabilityForResource(type),AWS_SERVICE_AVAILABILITY['amazon-managed-blockchain']);
 assert.equal(awsAvailabilityForResource('AWS::EC2::Instance'),undefined);assert.equal(awsAvailabilityForResource('AWS::QLDB::Ledger')?.status,'retired');assert.equal(rows.find(row=>row.id==='aws-blockchain-templates')?.availability?.status,'retired');
});

test('retired Mobile Analytics does not recommend deploying its also-retired Pinpoint successor',()=>{
 const row=addServicesFor('aws').find(item=>item.id==='amazon-mobile-analytics')!;
 assert.equal(row.availability?.status,'retired');
 assert.equal(row.availability?.effective,'2018-04-30');
 assert.match(row.availability!.message,/Pinpoint engagement and analytics also ended October30,2026/);
 assert.match(row.availability!.message,/End User Messaging delivery APIs are separate/);
 assert.equal(addServicesFor('aws').find(item=>item.id==='amazon-cognito')?.availability,undefined);
});

test('original Glacier vault eligibility never disables active S3 archival storage classes',()=>{
  const rows=addServicesFor('aws');
  for(const id of ['amazon-glacier','s3-glacier']){
    const row=rows.find(item=>item.id===id)!;
    assert.equal(row.availability?.status,'existing-customers-only',id);
    assert.match(row.availability!.message,/2012 REST API/);
    assert.match(row.availability!.message,/does not require migration/);
    assert.ok(row.terraform.some(form=>form.emits.includes('aws_glacier_vault')),id+' lost real vault setup');
  }
  for(const type of ['aws_glacier_vault','aws_glacier_vault_lock'])assert.equal(awsAvailabilityForResource(type)?.status,'existing-customers-only',type);
  for(const type of ['aws_s3_bucket','aws_s3_bucket_lifecycle_configuration','AWS::S3::Bucket'])assert.equal(awsAvailabilityForResource(type),undefined,type);
  assert.equal(rows.find(row=>row.id==='amazon-s3-glacier-deep-archive')?.availability,undefined);
  assert.equal(rows.find(row=>row.id==='amazon-glacier')?.setupAliasOf,'s3-glacier');
});

test('Lake channels, dashboards and policies share eligibility while ordinary trails stay active',()=>{
 for(const type of ['aws_cloudtrail_event_data_store','AWS::CloudTrail::EventDataStore','AWS::CloudTrail::Channel','AWS::CloudTrail::Dashboard','AWS::CloudTrail::ResourcePolicy'])assert.equal(awsAvailabilityForResource(type)?.effective,'2026-05-31',type);
 for(const type of ['aws_cloudtrail','AWS::CloudTrail::Trail'])assert.equal(awsAvailabilityForResource(type),undefined,type);
 assert.equal(addServicesFor('aws').find(row=>row.id==='aws-cloudtrail-data-service')?.availability?.status,'existing-customers-only');
 assert.equal(addServicesFor('aws').find(row=>row.id==='aws-cloudtrail')?.availability,undefined);
});
test('Retired Honeycode is distinguished from eligible existing-customer App Runner', () => {
  const rows = addServicesFor('aws');
  const retired = rows.find(row => row.id === 'amazon-honeycode')!;
  assert.equal(retired.availability?.status, 'retired');
  assert.equal(retired.availability?.effective, '2024-02-29');
  assert.match(retired.availability!.reference, /^https:\/\/aws\.amazon\.com\//);
  assert.equal(rows.find(row => row.id === 'aws-app-runner')?.availability?.status, 'existing-customers-only');
});

test('DevOps Guru requires an eligible existing account and exposes its future shutdown',()=>{
  const row=addServicesFor('aws').find(item=>item.id==='amazon-devops-guru')!;
  assert.equal(row.availability?.status,'existing-customers-only');
  assert.equal(row.availability?.effective,'2026-10-29');
  assert.match(row.availability!.message,/September30,2027/);
  assert.match(row.availability!.reference,/devops-guru-end-of-support/);
  assert.notEqual(addServicesFor('aws').find(item=>item.id==='amazon-cloudwatch')?.availability?.status,'retired');
});

test('Lex V1, CodeGuru Security and Edge Manager retirement does not disable active V2/Profiler/SageMaker',()=>{
  const rows=addServicesFor('aws');
  for(const id of ['amazon-lex-model-building-service','lex-model-building','amazon-lex-runtime-service','amazon-codeguru-security','amazon-sagemaker-edge-manager'])assert.equal(rows.find(row=>row.id===id)?.availability?.status,'retired',id);
  for(const id of ['amazon-lex','amazon-lex-runtime-v2','amazon-codeguru-profiler','amazon-sagemaker-ai'])assert.equal(rows.find(row=>row.id===id)?.availability,undefined,id);
});

test('reviewed resource namespaces enforce restrictions without confusing renamed services or active generations',()=>{
  for(const type of ['aws_cloud9_environment_ec2','AWS::Cloud9::EnvironmentEC2','aws_devopsguru_resource_collection','AWS::WorkSpacesWeb::Portal','aws_auditmanager_assessment'])assert.equal(awsAvailabilityForResource(type)?.status,'existing-customers-only',type);
  for(const type of ['aws_waf_web_acl','AWS::WAF::WebACL','community.aws.waf_rule','community.aws.inspector_target','aws_appmesh_mesh','AWS::CodeStar::Project'])assert.equal(awsAvailabilityForResource(type)?.status,'retired',type);
  for(const type of ['aws_wafv2_web_acl','AWS::WAFv2::WebACL','aws_inspector2_enabler','aws_codeconnections_connection','aws_codestarconnections_connection','AWS::CodeStarConnections::Connection','AWS::KendraRanking::ExecutionPlan','aws_bedrockagent_knowledge_base','AWS::DirectoryService::MicrosoftAD'])assert.equal(awsAvailabilityForResource(type),undefined,type);
  assert.equal(awsAvailabilityForResource('aws_codecatalyst_space')?.newDeploymentsBlocked,true);
  assert.equal(awsAvailabilityForResource('aws_codegurureviewer_repository_association')?.newDeploymentsBlocked,true);
});
test('SageMaker restricted features require feature-specific prior access while inference and Feature Store stay available',()=>{
  const rows=addServicesFor('aws');
  for(const id of ['amazon-a2i','amazon-augmented-ai','amazon-augmented-ai-runtime','taxonomy:sagemakergroundtruth','amazon-sagemaker-geospatial-capabilities']){
    assert.equal(rows.find(row=>row.id===id)?.availability?.effective,'2026-07-30',id);
  }
  for(const type of ['aws_sagemaker_flow_definition','aws_sagemaker_labeling_job','aws_sagemaker_workforce','aws_sagemaker_workteam','aws_sagemaker_monitoring_schedule','AWS::SageMaker::HumanTaskUi','AWS::SageMaker::Workforce','AWS::SageMaker::Workteam','AWS::SageMaker::ModelBiasJobDefinition'])assert.equal(awsAvailabilityForResource(type)?.status,'existing-customers-only',type);
  for(const type of ['aws_sagemaker_endpoint','aws_sagemaker_model','aws_sagemaker_feature_group','AWS::SageMaker::FeatureGroup','AWS::SageMaker::Endpoint'])assert.equal(awsAvailabilityForResource(type),undefined,type);
  assert.equal(rows.find(row=>row.id==='amazon-sagemaker-ai')?.availability,undefined);
});
test('Kinesis SQL retirement is scoped away from active Managed Flink resource types',()=>{
  for(const type of ['aws_kinesis_analytics_application','AWS::KinesisAnalytics::Application','AWS::KinesisAnalytics::ApplicationOutput'])assert.equal(awsAvailabilityForResource(type)?.effective,'2026-01-27',type);
  for(const type of ['aws_kinesisanalyticsv2_application','AWS::KinesisAnalyticsV2::Application','aws_kinesis_stream'])assert.equal(awsAvailabilityForResource(type),undefined,type);
});
test('PSTN Audio uses actual new-customer closure and preserves other Chime SDK capabilities',()=>{
  for(const type of ['aws_chimesdkvoice_sip_media_application','aws_chimesdkvoice_sip_rule','AWS::Chime::SipMediaApplication']){
    const evidence=awsAvailabilityForResource(type)!;assert.equal(evidence.effective,'2026-10-29');assert.match(evidence.message,/Support exception/);
  }
  for(const type of ['aws_chime_voice_connector','aws_chimesdkvoice_voice_profile_domain','AWS::Chime::VoiceConnector','AWS::Chime::MediaCapturePipeline'])assert.equal(awsAvailabilityForResource(type),undefined,type);
});
test('retirement evidence maps real historical entries without disabling active successor products', () => {
  const rows = addServicesFor('aws');
  for (const [id, evidence] of Object.entries(AWS_SERVICE_AVAILABILITY)) {
    assert.ok(rows.some(row => row.id === id), id);
    if(evidence.effective){
      assert.match(evidence.effective,/^\d{4}-\d{2}-\d{2}$/,id);
      assert.ok(evidence.effective <= evidence.checked, id);
    }else{
      assert.match(evidence.message,/exact (retirement|closure) date has not been established/,id);
    }
    assert.equal(rows.find(row => row.id === id)?.availability?.status, evidence.status, id);
  }
  for (const id of ['amazon-inspector', 'inspector2', 'aws-wafv2', 'aws-codestar-connections', 'aws-codestar-notifications', 'aws-iot-greengrass-v2', 'amazon-chime-sdk', 'amazon-pinpoint-sms-voice-v2', 'aws-database-migration-service', 'taxonomy:kinesisdataanalytics']) {
    const row = rows.find(item => item.id === id);
    assert.ok(row, id);
    assert.notEqual(row.availability?.status, 'retired', id);
  }
});

test('whole-product maintenance uses actual closure dates without disabling active sibling services',()=>{
  const rows=addServicesFor('aws');
  for(const id of ['aws-application-discovery-service','aws-audit-manager','amazon-cloud-directory','amazon-codeguru-reviewer','amazon-cognito-sync','amazon-fraud-detector','amazon-kendra','aws-migration-hub','aws-migration-hub-orchestrator','migration-hub-strategy-recommendations','amazon-workspaces-secure-browser'])assert.equal(rows.find(row=>row.id===id)?.availability?.status,'existing-customers-only',id);
  assert.equal(AWS_SERVICE_AVAILABILITY['amazon-kendra']?.effective,'2026-07-30');
  assert.equal(AWS_SERVICE_AVAILABILITY['aws-audit-manager']?.effective,'2026-04-30');
  assert.match(AWS_SERVICE_AVAILABILITY['amazon-cloud-directory']!.message,/July 24, 2027/);
  assert.equal(AWS_SERVICE_AVAILABILITY['amazon-cloud-directory']!.newDeploymentsBlocked,undefined);
  for(const id of ['amazon-codeguru-profiler','amazon-cognito','amazon-cognito-identity','amazon-kendra-intelligent-ranking','timestream-for-influxdb'])assert.equal(rows.find(row=>row.id===id)?.availability,undefined,id);
});
