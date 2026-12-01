import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_EBS_SERVICE } from './aws-ebs-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_EBS_SERVICE), aws_region: 'us-east-1', name: 'database-data', subnet: 'subnet-0123456789abcdef0' };

test('EBS exports protected encrypted storage and optional attachment with AZ verification', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-elastic-block-store')?.terraform[0], AWS_EBS_SERVICE);
  const standalone = AWS_EBS_SERVICE.build(values);
  assert.deepEqual(standalone.findings, []);
  assert.match(standalone.files['main.tf']!, /encrypted\s+= true/);
  assert.match(standalone.files['main.tf']!, /tags\s+= \{ Name = "database-data" \}/);
  assert.match(standalone.files['main.tf']!, /prevent_destroy\s+= true/);
  assert.doesNotMatch(standalone.files['main.tf']!, /resource "aws_volume_attachment"/);
  const attached = AWS_EBS_SERVICE.build({ ...values, instance: 'i-0123456789abcdef0' });
  assert.deepEqual(attached.findings, []);
  assert.match(attached.files['main.tf']!, /same Availability Zone/);
  assert.match(attached.files['main.tf']!, /force_detach\s+= false/);
});

test('EBS catches invalid performance ratios, empty capacity and mismatched encryption location', () => {
  const invalid = AWS_EBS_SERVICE.build({ ...values, size: 1, iops: 16000, throughput: 5000,
    kms: 'arn:aws:kms:eu-west-1:123456789012:key/key1' });
  for (const path of ['iops', 'throughput', 'kms']) assert.ok(invalid.findings.some(finding => finding.path === path));
  assert.deepEqual(invalid.files,{});
  assert.ok(AWS_EBS_SERVICE.build({ ...values, size: '' }).findings.some(finding => finding.path === 'size'));
});

test('Regional gp3 uses current limits consistently with the target-layout calculator',()=>{
  for(const [size,iops,throughput]of [[1,3000,125],[160,80000,2000],[65536,80000,2000]]){
    const result=AWS_EBS_SERVICE.build({...values,size,iops,throughput});assert.deepEqual(result.findings,[]);
    assert.match(result.files['versions.tf']!,/>= 6\.20\.0, < 7\.0\.0/);
    assert.match(result.files['main.tf']!,/outpost_arn/);assert.match(result.files['SERVICE-SETUP.md']!,/Multi-Attach/);
  }
  for(const changed of [{size:65537},{iops:80001},{throughput:2001},{size:159,iops:80000},{iops:3000,throughput:751},{size:true},{size:null},{size:' '},{aws_region:'unknown'}]){
    const result=AWS_EBS_SERVICE.build({...values,...changed} as any);assert.ok(result.findings.length,JSON.stringify(changed));assert.deepEqual(result.files,{});
  }
});

test('EBS snapshot restore selects one owned source without changing or formatting original data',()=>{
  const result=AWS_EBS_SERVICE.build({...values,source:'SNAPSHOT',snapshot:'snap-0123456789abcdef0'});assert.deepEqual(result.findings,[]);
  const code=result.files['main.tf']!;assert.match(code,/data "aws_ebs_snapshot" "source"/);assert.match(code,/owners\s+= \["self"\]/);assert.match(code,/snapshot_ids\s+= \["snap-0123456789abcdef0"\]/);assert.match(code,/snapshot_id\s+= data.aws_ebs_snapshot.source.id/);
  for(const property of ['owner_id','storage_tier','volume_size','state','outpost_arn'])assert.ok(code.includes('data.aws_ebs_snapshot.source.'+property));
  assert.doesNotMatch(code,/resource "aws_ebs_snapshot"|force_detach\s+= true/);assert.match(result.files['SERVICE-SETUP.md']!,/Never format a restored snapshot volume/);
  for(const changed of [{source:'UNKNOWN'},{source:'SNAPSHOT',snapshot:''},{source:'SNAPSHOT',snapshot:'snap-invalid'}]){const invalid=AWS_EBS_SERVICE.build({...values,...changed});assert.ok(invalid.findings.length);assert.deepEqual(invalid.files,{});}
  const empty=AWS_EBS_SERVICE.build({...values,source:'EMPTY',snapshot:'ignored-hidden-value'});assert.deepEqual(empty.findings,[]);assert.doesNotMatch(empty.files['main.tf']!,/aws_ebs_snapshot|snapshot_id/);
});
