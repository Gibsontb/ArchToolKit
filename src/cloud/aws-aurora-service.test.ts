import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_AURORA_SERVICE } from './aws-aurora-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_AURORA_SERVICE), aws_region: 'us-east-1', name: 'application-db', version: '16.6', subnets: 'subnet-0123456789abcdef0,subnet-0123456789abcdef1', groups: 'sg-0123456789abcdef0' };

test('Aurora provisions private encrypted cluster instances with managed credentials and backups', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-aurora')?.terraform[0], AWS_AURORA_SERVICE);
  const result = AWS_AURORA_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  const code = result.files['main.tf']!;
  assert.match(code, /manage_master_user_password\s+= true/);
  assert.match(code, /publicly_accessible\s+= false/);
  assert.match(code, /count\s+= 2/);
  assert.match(code, /deletion_protection\s+= true/);
  assert.match(code, /skip_final_snapshot\s+= false/);
  assert.doesNotMatch(code, /master_password\s*=/);
});

test('Aurora Serverless v2 uses provisioned engine mode and capacity per db.serverless instance', () => {
  const result = AWS_AURORA_SERVICE.build({ ...values, capacity: 'serverless', min_acu: 1, max_acu: 8 });
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /engine_mode\s+= "provisioned"/);
  assert.match(result.files['main.tf']!, /instance_class\s+= "db.serverless"/);
  assert.match(result.files['main.tf']!, /serverlessv2_scaling_configuration/);
});

test('Aurora rejects invalid capacity ranges, credentials, network IDs and backup retention', () => {
  const result = AWS_AURORA_SERVICE.build({ ...values, capacity: 'serverless', min_acu: 2.3, max_acu: 1, username: 'rdsadmin', subnets: '', retention: 0 });
  for (const path of ['min_acu', 'username', 'subnets', 'retention']) assert.ok(result.findings.some(finding => finding.path === path), path);
});

test('Aurora blocks malformed saved values and unsupported provider capacity without files',()=>{
 for(const extra of [{aws_region:'['},{instances:true},{retention:true},{iam_auth:'yes'},{capacity:'serverless',min_acu:false},{capacity:'serverless',max_acu:true},{capacity:'serverless',min_acu:0,max_acu:256,pause_seconds:true},{capacity:'serverless',min_acu:0,max_acu:384},{capacity:'serverless',min_acu:0.5,max_acu:0.5},{kms:'arn:aws:kms:us-east-1:123456789012:key/a'},{kms:true}]){
 const result=AWS_AURORA_SERVICE.build({...values,...extra} as typeof values);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});
 }
});

test('Aurora exposes supported zero-pause and metadata checks without applying hidden fields',()=>{
 const zero=AWS_AURORA_SERVICE.build({...values,capacity:'serverless',min_acu:0,max_acu:256,pause_seconds:86400,instance_class:true,iam_auth:'false'} as typeof values);assert.deepEqual(zero.findings,[]);const code=zero.files['main.tf']!;assert.match(code,/seconds_until_auto_pause\s+= 86400/);assert.match(code,/data "aws_rds_orderable_db_instance"/);assert.match(code,/self.availability_zones/);assert.match(code,/available_ip_address_count > 0/);assert.match(code,/iam_database_authentication_enabled\s+= false/);assert.match(zero.files['CHECK-CAPACITY.ps1']!,/ServerlessV2FeaturesSupport/);assert.doesNotMatch(zero.files['CHECK-CAPACITY.ps1']!,/create-db|modify-db|delete-db/);
 const active=AWS_AURORA_SERVICE.build({...values,capacity:'serverless',min_acu:0.5,max_acu:128,pause_seconds:false} as typeof values);assert.deepEqual(active.findings,[]);assert.doesNotMatch(active.files['main.tf']!,/seconds_until_auto_pause/);
 const provisioned=AWS_AURORA_SERVICE.build({...values,min_acu:false,max_acu:true,pause_seconds:false} as typeof values);assert.deepEqual(provisioned.findings,[]);assert.doesNotMatch(provisioned.files['main.tf']!,/serverlessv2_scaling_configuration/);
});

test('Aurora keeps PostgreSQL and MySQL username limits and customer key metadata explicit',()=>{
 const pg=AWS_AURORA_SERVICE.build({...values,username:'a'.repeat(63),kms:'arn:aws:kms:us-east-1:234567890123:key/mrk-'+ 'a'.repeat(32),iam_auth:true});assert.deepEqual(pg.findings,[]);assert.match(pg.files['main.tf']!,/data "aws_kms_key" "storage"/);assert.match(pg.files['main.tf']!,/supports_iam_database_authentication\s+= true/);
 const mysql=AWS_AURORA_SERVICE.build({...values,engine:'aurora-mysql',version:'8.0.mysql_aurora.3.08.0',username:'a'.repeat(17)});assert.ok(mysql.findings.some(f=>f.path==='username'));assert.deepEqual(mysql.files,{});
});
