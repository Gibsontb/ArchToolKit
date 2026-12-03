import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_EMR_SERVERLESS_SERVICE, emrServerlessReleases } from './aws-emr-serverless-service.ts';
import { emrServerlessZones } from './aws-emr-serverless-regions.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_EMR_SERVERLESS_SERVICE), aws_region: 'us-east-1', name: 'application-spark', role: 'arn:aws:iam::123456789012:role/EmrExecution', script: 's3://application-artifacts/scripts/example.py' };
test('EMR Serverless creates bounded idle-stopping Spark application and an explicit launcher', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-emr')?.terraform[0], AWS_EMR_SERVERLESS_SERVICE);
  const result = AWS_EMR_SERVERLESS_SERVICE.build(values), main = result.files['main.tf']!;
  assert.deepEqual(result.findings, []);
  for (const pattern of [/aws_emrserverless_application/, /maximum_capacity/, /auto_stop_configuration/, /16 vCPU/, /64 GB/, /s3:GetObject/, /logs:PutLogEvents/]) assert.match(main, pattern);
  assert.doesNotMatch(main, /initial_capacity|s3:PutObject|= "jsonencode/);
  assert.match(result.files['START.ps1']!, /if \(-not \$Start\)/);
  assert.match(result.files['START.ps1']!, /clientToken/);
  assert.match(result.files['START.ps1']!, /--expected-bucket-owner/);
  assert.match(result.files['START.ps1']!, /completion is not yet verified/);
  assert.match(result.files['outputs.tf']!, /managedPersistenceMonitoringConfiguration/);
});
test('EMR private networking validates subnet/group inputs while service mode ignores hidden values', () => {
  assert.deepEqual(AWS_EMR_SERVERLESS_SERVICE.build({ ...values, subnets: 'stale', groups: 'stale' }).findings, []);
  const result = AWS_EMR_SERVERLESS_SERVICE.build({ ...values, private: 'YES', subnets: 'subnet-0123456789abcdef0,subnet-0123456789abcdef1', groups: 'sg-0123456789abcdef0', architecture: 'ARM64' });
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /network_configuration/);
  assert.match(result.files['main.tf']!, /ARM64/);
});
test('EMR rejects invalid scripts, resources and runtime identifiers', () => {
  for (const [key, value] of Object.entries({ script: 's3://application-artifacts/../example.py', cpu: 1, timeout: 0, role: 'invalid', release: 'latest', architecture: 'OTHER' })) assert.ok(AWS_EMR_SERVERLESS_SERVICE.build({ ...values, [key]: value }).findings.some(finding => finding.path === key), key);
});
test('EMR worker bounds remain consistent across releases, architectures and capacities', () => {
  assert.equal(emrServerlessReleases.length,28);
  for(const release of emrServerlessReleases)for(const architecture of ['X86_64','ARM64'])for(const cpu of [8,16,32,64,128]){
    const result=AWS_EMR_SERVERLESS_SERVICE.build({...values,release,architecture,cpu});
    assert.deepEqual(result.findings,[]);
    const job=JSON.parse(result.files['JOB-TEMPLATE.json']!),parameters=job.jobDriver.sparkSubmit.sparkSubmitParameters;
    assert.ok(parameters.includes('initialExecutors=1'));
    assert.ok(parameters.includes('maxExecutors='+(cpu/4-1)+' '));
    assert.ok(parameters.includes('spark.driver.memoryOverhead=2g'));
    assert.ok(parameters.includes('spark.executor.memoryOverhead=2g'));
    assert.equal(parameters.includes('spark.openlineage.disabled=true'),release==='emr-spark-8.2.0');
  }
});
test('EMR profiles only affect supported releases and malformed saved fields emit nothing',()=>{
  for(const scaling of ['balanced','cost-optimized','performance-optimized']){
    const result=AWS_EMR_SERVERLESS_SERVICE.build({...values,release:'emr-spark-8.2.0',scaling});
    assert.deepEqual(result.findings,[]);
    assert.ok(result.files['JOB-TEMPLATE.json']!.includes('scalingProfile='+scaling));
  }
  assert.deepEqual(AWS_EMR_SERVERLESS_SERVICE.build({...values,scaling:{stale:true},subnets:['stale'],groups:false} as never).findings,[]);
  for(const [key,value]of Object.entries({name:['x'],role:{value:values.role},cpu:true,timeout:null,release:'emr-6.10.1',script:'s3://127.0.0.1/example.py',script_kms:'arn:aws:kms:us-east-1:123456789012:key/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'})){
    const result=AWS_EMR_SERVERLESS_SERVICE.build({...values,[key]:value});
    assert.ok(result.findings.some(f=>f.path===key),key);
    assert.deepEqual(result.files,{},key);
  }
});
test('EMR region minimums and physical AZ restrictions are explicit',()=>{
  assert.equal(Object.keys(emrServerlessZones).length,37);
  for(const region of Object.keys(emrServerlessZones)){
    const partition=region.startsWith('cn-')?'aws-cn':region.startsWith('us-gov-')?'aws-us-gov':'aws';
    const result=AWS_EMR_SERVERLESS_SERVICE.build({...values,aws_region:region,release:'emr-spark-8.2.0',role:`arn:${partition}:iam::123456789012:role/EmrExecution`});
    assert.deepEqual(result.findings,[],region);
  }
  for(const region of ['ap-east-2','ap-southeast-5','ap-southeast-6','ap-southeast-7','mx-central-1'])assert.ok(AWS_EMR_SERVERLESS_SERVICE.build({...values,aws_region:region}).findings.some(f=>f.path==='release'));
  for(const region of ['cn-northwest-1','eusc-de-east-1'])assert.ok(AWS_EMR_SERVERLESS_SERVICE.build({...values,aws_region:region}).findings.some(f=>f.path==='aws_region'));
  const result=AWS_EMR_SERVERLESS_SERVICE.build({...values,private:'YES',subnets:'subnet-00000001,subnet-00000002',groups:'sg-00000001'});
  assert.match(result.files['main.tf']!,/availability_zone_id/);
  assert.match(result.files['main.tf']!,/available_ip_address_count >= 4/);
  assert.ok(result.files['main.tf']!.includes('use1-az6'));
  assert.ok(!result.files['main.tf']!.includes('use1-az3'));
});
