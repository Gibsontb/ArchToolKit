import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_APPRUNNER_SERVICE,APP_RUNNER_REGIONS } from './aws-apprunner-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_APPRUNNER_SERVICE), aws_region: 'us-east-1', name: 'application', eligible: true, image: '123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:' + 'a'.repeat(64) };

test('App Runner retains lifecycle evidence and requires an existing-customer account', () => {
  const row = addServicesFor('aws').find(row => row.id === 'aws-app-runner');
  assert.equal(row?.terraform[0], AWS_APPRUNNER_SERVICE);
  assert.equal(row?.availability?.status, 'existing-customers-only');
  assert.equal(row?.availability?.effective, '2026-04-30');
  assert.ok(AWS_APPRUNNER_SERVICE.build({ ...values, eligible: false }).findings.some(finding => finding.path === 'eligible'));
});

test('App Runner private images receive scoped pull access, scaling and HTTP health checks', () => {
  const result = AWS_APPRUNNER_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  const code = result.files['main.tf']!;
  assert.match(code, /build.apprunner.amazonaws.com/);
  assert.match(code, /repository\/application/);
  assert.match(code, /is_publicly_accessible\s+= true/);
  assert.match(code, /auto_deployments_enabled\s+= false/);
  assert.match(code, /health_check_configuration/);
});

test('App Runner public ECR omits pull roles and rejects invalid image deployment settings', () => {
  const result = AWS_APPRUNNER_SERVICE.build({ ...values, repository: 'ECR_PUBLIC', image: 'public.ecr.aws/example/application:release' });
  assert.deepEqual(result.findings, []);
  assert.doesNotMatch(result.files['main.tf']!, /resource "aws_iam_role"/);
  const invalid = AWS_APPRUNNER_SERVICE.build({ ...values, automatic: true, size: '256:2048', minimum: 5, maximum: 3 });
  for (const path of ['automatic', 'size', 'minimum']) assert.ok(invalid.findings.some(finding => finding.path === path), path);
});
test('App Runner blocks malformed saved values and unavailable regions without files',()=>{
 for(const extra of [{aws_region:'[',connector:'provided'},{repository:'ECR_PUBLIC',image:'public.ecr.aws/example/'+'a'.repeat(1024)+':release'},{eligible:'yes'},{automatic:1},{port:true},{minimum:true},{maximum:null},{concurrency:' '},{environment:'{"APP_MODE":"one","APP_MODE":"two"}'},{environment:'{"PORT":"8080"}'},{environment:'{"APP_MODE":1e999}'},{environment:false},{environment:JSON.stringify({APP_MODE:'a'.repeat(51201)})},{aws_region:'us-gov-west-1'},{aws_region:'us-west-1'},{aws_region:'af-south-1'},{name:'abc'},{name:'a'.repeat(25)},{role:'arn:aws:iam::234567890123:role/AppRunner'},{connector:'arn:aws:apprunner:us-east-1:123456789012:vpcconnector/incomplete'},{role:'arn:aws:iam::123456789012:role/path/'}]){const result=AWS_APPRUNNER_SERVICE.build({...values,...extra} as typeof values);assert.ok(result.findings?.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});}
});
test('App Runner preserves literals/hidden choices and uses the published regional footprint',()=>{
 for(const aws_region of APP_RUNNER_REGIONS){const result=AWS_APPRUNNER_SERVICE.build({...values,aws_region,image:'123456789012.dkr.ecr.'+aws_region+'.amazonaws.com/application:release',automatic:'true',environment:'{"APP_PATH":"${literal}"}'});assert.equal(result.findings?.length,0,aws_region);assert.ok(result.files['main.tf']!.includes('$${literal}'));}
 const result=AWS_APPRUNNER_SERVICE.build({...values,name:'1app',repository:'ECR_PUBLIC',image:'public.ecr.aws/example/application:release',automatic:'ignored',health:'TCP',health_path:'ignored'});assert.equal(result.findings?.length,0);assert.match(result.files['main.tf']!,/auto_deployments_enabled\s+= false/);assert.ok(!result.files['main.tf']!.includes('resource "aws_iam_role"'));
});
