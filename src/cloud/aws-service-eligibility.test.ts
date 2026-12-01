import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Blueprint } from '../kit/blueprint.ts';
import { defaultValues } from '../kit/blueprint.ts';
import { isVisible } from '../kit/blueprint.ts';
import { withAwsGroupEligibility,withAwsServiceEligibility } from './aws-service-eligibility.ts';
import { AWS_SERVICE_AVAILABILITY } from './aws-service-availability.ts';
import { AWS_APPRUNNER_SERVICE } from './aws-apprunner-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
import {resourceBlueprint} from '../terraform/schema-blueprints.ts';
import {buildStack} from '../terraform/stack.ts';
import {buildSite} from '../ansible/site.ts';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';

test('Managed Blockchain native resources require confirmed existing access, without retiring the service early',async()=>{
 const source=awsCloudFormationBuild('AWS::ManagedBlockchain::Accessor')!;await source.load!();const guarded=withAwsServiceEligibility(source);
 assert.equal(guarded.inputs.filter(input=>input.id==='service_existing_customer').length,1);
 assert.deepEqual(guarded.build({AccessorType:'BILLING_TOKEN'},'existing-accessor').files,{});
 const result=guarded.build({AccessorType:'BILLING_TOKEN',service_existing_customer:true},'existing-accessor');assert.ok(!result.findings?.some(f=>f.code==='aws.service.eligibility'));assert.ok(Object.keys(result.files).length>0);
});

test('native CloudHSM cluster blocks retired hardware while retaining the current actual registry form',async()=>{
 const source=awsCloudFormationBuild('AWS::CloudHSM::Cluster')!;await source.load!();
 const guarded=withAwsServiceEligibility(source);
 assert.deepEqual(guarded.build({HsmType:'hsm1.medium',service_existing_customer:true},'native-hsm').files,{});
 assert.ok(guarded.build({HsmType:'hsm1.medium'},'native-hsm').findings?.some(f=>f.severity==='error'));
 const current=guarded.build({HsmType:'hsm2m.medium',Mode:'FIPS',SubnetIds:'["subnet-0123456789abcdef0"]'},'native-hsm');
 assert.ok(!current.findings?.some(f=>f.severity==='error'));
 assert.equal(JSON.parse(current.files['template.json']!).Resources.Service.Properties.HsmType,'hsm2m.medium');
 assert.ok(!guarded.inputs.some(input=>input.id==='service_existing_customer'));
});

test('retired HSM1 hardware blocks new clusters without disabling current CloudHSMv2 hardware',()=>{
 let built=0;const source:Blueprint={id:'res_aws_cloudhsm_v2_cluster',label:'Cluster',description:'Cluster',emits:['aws_cloudhsm_v2_cluster'],inputs:[{id:'r.hsm_type',label:'Hardware',control:'text'}],build(){built++;return{files:{'cluster.tf':'accepted-current-hardware'},findings:[]};}};
 const wrapped=withAwsServiceEligibility(source);
 assert.deepEqual(wrapped.build({'r.hsm_type':'hsm1.medium',service_existing_customer:true},'hardware-check').files,{});assert.equal(built,0);
 assert.equal(wrapped.build({'r.hsm_type':'hsm2m.medium'},'hardware-check').files['cluster.tf'],'accepted-current-hardware');assert.equal(built,1);
 assert.ok(wrapped.inputs.some(input=>input.id==='r.hsm_type'));assert.ok(!wrapped.inputs.some(input=>input.id==='service_existing_customer'));
 assert.equal(addServicesFor('aws').find(row=>row.id==='aws-cloudhsm')?.availability,undefined);assert.equal(addServicesFor('aws').find(row=>row.id==='aws-cloudhsm-v2')?.availability,undefined);
});
test('existing-customer checks block artifact generation and retain lazy schemas/arguments', async () => {
  let loaded = false, built = 0;
  const source: Blueprint = { id: 'lazy', label: 'Lazy', description: 'Fixture', emits: [], get inputs() { return loaded ? [{ id: 'resource_name', label: 'Name', control: 'text' as const }] : []; }, async load() { loaded = true; }, build(values, name) { built++; return { files: { 'fixture.txt': String(values.resource_name) + '/' + name }, findings: [] }; } };
  const wrapped = withAwsServiceEligibility(source, AWS_SERVICE_AVAILABILITY['aws-cloud9']);
  assert.equal(wrapped.id, source.id);
  assert.deepEqual(wrapped.inputs, []);
  assert.deepEqual(wrapped.build(defaultValues(wrapped), 'fixture').files, {});
  assert.equal(built, 0);
  await wrapped.load!();
  assert.deepEqual(wrapped.inputs.map(input => input.id), ['service_existing_customer', 'resource_name']);
  assert.equal(wrapped.build({ service_existing_customer: true, resource_name: 'accepted' }, 'fixture').files['fixture.txt'], 'accepted/fixture');
  assert.equal(built, 1);
  assert.equal(wrapped.build({ service_existing_customer: 'true', resource_name: 'dropdown' }, 'fixture').files['fixture.txt'], 'dropdown/fixture');
  assert.deepEqual(wrapped.build({ service_existing_customer: 'false' }, 'fixture').files, {});
  assert.equal(withAwsServiceEligibility(wrapped, AWS_SERVICE_AVAILABILITY['aws-cloud9']), wrapped);
});

test('existing CodeGuru customers cannot bypass the ban on new repository associations',()=>{
  let built=0;
  const source:Blueprint={id:'reviewer-fixture',label:'Reviewer',description:'Fixture',emits:[],inputs:[],build(){built++;return {files:{'unsafe.tf':'must not be generated'},findings:[]};}};
  const wrapped=withAwsServiceEligibility(source,AWS_SERVICE_AVAILABILITY['amazon-codeguru-reviewer']);
  assert.equal(wrapped.inputs.some(input=>input.id==='service_existing_customer'),false);
  const result=wrapped.build({service_existing_customer:true},'fixture');
  assert.deepEqual(result.files,{});assert.equal(result.findings?.[0]?.code,'aws.service.new-resources-unavailable');assert.equal(built,0);
});

test('feature restrictions cover Terraform and CloudFormation while keeping CloudTrail trails and InfluxDB available',()=>{
  const source=(emitted:string):Blueprint=>({id:'feature-fixture',label:'Fixture',description:'Fixture',emits:[emitted],inputs:[],build(){return {files:{'fixture.txt':'allowed'},findings:[]};}});
  for(const emitted of ['aws_cloudtrail_event_data_store','AWS::CloudTrail::EventDataStore','aws_timestreamwrite_database','aws_timestreamquery_scheduled_query','AWS::Timestream::Table','aws_bedrockagent_agent','AWS::Bedrock::Agent','AWS::DirectoryService::SimpleAD','aws_iot_security_profile','AWS::Omics::VariantStore','AWS::Omics::AnnotationStore','aws_s3control_object_lambda_access_point','AWS::S3ObjectLambda::AccessPoint','aws_sns_topic_data_protection_policy']){
    const wrapped=withAwsServiceEligibility(source(emitted));
    assert.equal(wrapped.inputs[0]?.id,'service_existing_customer',emitted);
    assert.deepEqual(wrapped.build({},'fixture').files,{},emitted);
    assert.equal(wrapped.build({service_existing_customer:true},'fixture').files['fixture.txt'],'allowed',emitted);
  }
  for(const emitted of ['aws_cloudtrail','AWS::CloudTrail::Trail','aws_timestreaminfluxdb_db_instance','AWS::Timestream::InfluxDBInstance','aws_bedrockagent_knowledge_base','AWS::Bedrock::KnowledgeBase','AWS::DirectoryService::MicrosoftAD','aws_iot_account_audit_configuration','AWS::Omics::SequenceStore','AWS::Omics::Workflow','aws_s3_bucket','AWS::S3::Bucket','aws_sns_topic']){
    const original=source(emitted);assert.equal(withAwsServiceEligibility(original),original,emitted);
  }
});

test('ordinary CloudFormation SNS topics do not inherit the optional content-protection restriction',()=>{
  const source:Blueprint={id:'cfn:AWS::SNS::Topic',label:'Topic',description:'Fixture',emits:['AWS::SNS::Topic'],inputs:[{id:'DataProtectionPolicy',label:'Policy',control:'textarea'}],build(){return {files:{'fixture.txt':'allowed'},findings:[]};}};
  const wrapped=withAwsServiceEligibility(source),fact=wrapped.inputs.find(i=>i.id==='service_existing_customer')!;
  assert.equal(isVisible(fact,{}),false);assert.equal(wrapped.build({},'fixture').files['fixture.txt'],'allowed');
  assert.equal(isVisible(fact,{DataProtectionPolicy:'{"Statement":[]}'}),true);
  assert.deepEqual(wrapped.build({DataProtectionPolicy:'{"Statement":[]}'},'fixture').files,{});
  assert.equal(wrapped.build({DataProtectionPolicy:'{"Statement":[]}',service_existing_customer:true},'fixture').files['fixture.txt'],'allowed');
});
test('retired SQL-1_0 cannot generate through mixed V2 forms while Flink variants retain their inputs and build',()=>{
  for(const [id,field] of [['res_aws_kinesisanalyticsv2_application','r.runtime_environment'],['cfn:AWS::KinesisAnalyticsV2::Application','RuntimeEnvironment']]){
    let built=0;
    const source:Blueprint={id:id!,label:'Analytics',description:'Fixture',emits:[],inputs:[{id:field!,label:'Runtime',control:'text'}],build(){built++;return {files:{'fixture.txt':'allowed'},findings:[]};}};
    const wrapped=withAwsServiceEligibility(source);
    assert.equal(wrapped.inputs.length,1);assert.equal(wrapped.inputs[0]?.id,field);
    for(const existing of [true,false]){
      const result=wrapped.build({[field!]:'SQL-1_0',service_existing_customer:existing},'fixture');
      assert.deepEqual(result.files,{});assert.equal(result.findings?.[0]?.code,'aws.service.retired');
    }
    assert.equal(built,0);
    for(const runtime of ['FLINK-1_20','ZEPPELIN-FLINK-3_0'])assert.equal(wrapped.build({[field!]:runtime},'fixture').files['fixture.txt'],'allowed');
    assert.equal(built,2);
  }
});

test('SimpleAD and Glue Ray eligibility follows the actual generic variant, including omitted directory type',()=>{
  for(const [id,field,restricted,active]of [['res_aws_directory_service_directory','r.type','SimpleAD','MicrosoftAD'],['res_aws_glue_job','r.command.name','glueray','glueetl']]){
    const source:Blueprint={id:id!,label:'Variant',description:'Fixture',emits:[],inputs:[{id:field!,label:'Type',control:'text'}],build(){return {files:{'fixture.txt':'allowed'},findings:[]};}};
    const wrapped=withAwsServiceEligibility(source),fact=wrapped.inputs.find(i=>i.id==='service_existing_customer')!;
    assert.equal(isVisible(fact,{[field!]:restricted!}),true);assert.equal(isVisible(fact,{[field!]:active!}),false);
    assert.deepEqual(wrapped.build({[field!]:restricted!},'fixture').files,{});
    assert.equal(wrapped.build({[field!]:restricted!,service_existing_customer:true},'fixture').files['fixture.txt'],'allowed');
    assert.equal(wrapped.build({[field!]:active!},'fixture').files['fixture.txt'],'allowed');
    if(id==='res_aws_directory_service_directory')assert.deepEqual(wrapped.build({},'fixture').files,{});
  }
});

test('CloudFormation Glue Ray eligibility reads only Command.Name and remains hidden for other commands',()=>{
  const source:Blueprint={id:'cfn:AWS::Glue::Job',label:'Glue job',description:'Fixture',emits:['AWS::Glue::Job'],inputs:[{id:'Command',label:'Command',control:'textarea'}],build(){return {files:{'fixture.txt':'allowed'},findings:[]};}};
  const wrapped=withAwsServiceEligibility(source),fact=wrapped.inputs.find(i=>i.id==='service_existing_customer')!;
  assert.equal(isVisible(fact,{Command:'{"Name":"glueray"}'}),true);
  assert.deepEqual(wrapped.build({Command:'{"Name":"glueray"}'},'fixture').files,{});
  assert.equal(wrapped.build({Command:'{"Name":"glueray"}',service_existing_customer:true},'fixture').files['fixture.txt'],'allowed');
  for(const Command of ['{"Name":"glueetl"}','{"Name":"pythonshell"}','{"Other":"glueray"}','[]','null','bad-json'])assert.equal(isVisible(fact,{Command}),false,Command);
  assert.equal(wrapped.build({Command:'{"Name":"glueetl"}'},'fixture').files['fixture.txt'],'allowed');
});
test('UI lifecycle adapter emits no retired files and App Runner retains one eligibility control', () => {
  const retired = addServicesFor('aws').find(row => row.id === 'aws-app-mesh')!;
  assert.ok(retired.terraform.length > 0);
  const blocked = withAwsServiceEligibility(retired.terraform[0]!, retired.availability).build({}, 'fixture');
  assert.deepEqual(blocked.files, {});
  assert.equal(blocked.findings?.[0]?.severity, 'error');
  assert.equal(withAwsServiceEligibility(AWS_APPRUNNER_SERVICE, AWS_SERVICE_AVAILABILITY['aws-app-runner']), AWS_APPRUNNER_SERVICE);
  assert.equal(AWS_APPRUNNER_SERVICE.inputs.filter(input => input.id === 'eligible').length, 1);
});

test('retired feature forms never load their schema, ask stale resource questions or allow eligibility bypass',()=>{
  let loaded=0,built=0;
  const source:Blueprint={id:'edge-fixture',label:'Edge device',description:'Fixture',emits:['aws_sagemaker_device_fleet'],inputs:[{id:'service_existing_customer',label:'Existing',control:'toggle'},{id:'name',label:'Name',control:'text'}],async load(){loaded++;},build(){built++;return {files:{'unsafe.tf':'must not build'},findings:[]};}};
  const wrapped=withAwsServiceEligibility(source);
  assert.equal(wrapped.load,undefined);assert.deepEqual(wrapped.inputs,[]);assert.match(wrapped.description,/ended April26,2024/);
  const result=wrapped.build({service_existing_customer:true,name:'old-fleet'},'fixture');assert.deepEqual(result.files,{});assert.equal(result.findings?.[0]?.code,'aws.service.retired');assert.equal(loaded,0);assert.equal(built,0);
});

test('raw Terraform generator and stack groups use lifecycle guards without mutating source schemas or other platforms',()=>{
  const cloud9=resourceBlueprint('aws_cloud9_environment_ec2','res'),lex=resourceBlueprint('aws_lex_bot','res'),modern=resourceBlueprint('aws_codeconnections_connection','res');
  const other={target:'vcf',label:'VCF',blueprints:[modern]};
  const groups=withAwsGroupEligibility([{target:'aws',label:'AWS',blueprints:[cloud9,lex,modern]},other]);
  assert.equal(groups[1],other);assert.equal(groups[0]!.blueprints[2],modern);
  const closed=groups[0]!.blueprints[0]!,retired=groups[0]!.blueprints[1]!;
  assert.deepEqual(closed.build({},'fixture').files,{});assert.equal(closed.inputs[0]?.id,'service_existing_customer');
  assert.deepEqual(retired.inputs,[]);assert.equal(retired.load,undefined);assert.deepEqual(retired.build({service_existing_customer:true},'fixture').files,{});
  assert.ok(lex.inputs.length>0,'Original historical schema must remain available for reference');assert.equal(cloud9.inputs.some(input=>input.id==='service_existing_customer'),false);
});
test('saved Terraform stacks and Ansible sites cannot bypass lifecycle checks with stored eligibility answers',()=>{
  for(const [emitted,assemble] of [['aws_lex_bot',buildStack],['community.aws.waf_condition',buildSite]] as const){
    let built=0;
    const source:Blueprint={id:'stored-retired',label:'Retired',description:'Fixture',emits:[emitted],inputs:[],build(){built++;return {files:{'unsafe.txt':'MUST_NEVER_EXPORT'},findings:[]};}};
    const groups=withAwsGroupEligibility([{target:'aws',label:'AWS',blueprints:[source]}]);
    const result=assemble([{id:'stored',blueprintId:source.id,label:'saved item',values:{service_existing_customer:true}}],id=>groups[0]!.blueprints.find(b=>b.id===id));
    assert.equal(built,0);assert.ok(result.findings.some(f=>f.code==='aws.service.retired'&&f.severity==='error'));
    assert.ok(Object.values(result.files).every(text=>!text.includes('MUST_NEVER_EXPORT')));
  }
});
test('closed services retain their catalog definitions with an existing-account fact field', () => {
  const rows = addServicesFor('aws');
  for (const id of ['aws-cloud9', 'amazon-cloudsearch', 'amazon-codecatalyst', 'aws-systems-manager-incident-manager-contacts']) {
    const row = rows.find(item => item.id === id)!;
    assert.equal(row.availability?.status, 'existing-customers-only');
    for (const form of [...row.terraform, ...row.ansible]) {
      const wrapped = withAwsServiceEligibility(form, row.availability);
      assert.equal(wrapped.inputs.filter(input => input.id === 'service_existing_customer').length, 1);
      assert.deepEqual(wrapped.build({}, 'fixture').files, {});
      assert.equal(form.inputs.some(input => input.id === 'service_existing_customer'), false);
    }
  }
  assert.equal(rows.find(row => row.id === 'aws-systems-manager')?.availability, undefined);
});
