import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addServicesFor } from './add-service-catalog.ts';
import { AWS_SERVICE_SETUP_ALIASES } from './aws-service-setup-aliases.ts';

test('Bedrock Service billing/catalog label opens actual Bedrock setup without merging runtime, AgentCore or prices',()=>{
 const rows=addServicesFor('aws'),alias=rows.find(row=>row.id==='amazon-bedrock-service')!,source=rows.find(row=>row.id==='amazon-bedrock')!;
 assert.equal(alias.setupAliasOf,source.id);assert.deepEqual(alias.terraform,source.terraform);assert.deepEqual(alias.native,source.native);
 assert.ok(alias.terraform.some(build=>build.id==='aws_service_bedrock_inference'));assert.ok(alias.native.every(type=>type.startsWith('AWS::Bedrock::')));
 assert.equal(alias.category,'ai-ml');assert.ok(alias.categories?.includes('ai-ml'));
 assert.match(alias.description,/does not merge or duplicate charges/);
 assert.equal(rows.find(row=>row.id==='amazon-bedrock-runtime')?.setupAliasOf,undefined);
 assert.equal(rows.find(row=>row.id==='amazon-bedrock-agentcore')?.setupAliasOf,undefined);
});
test('Verified control-plane catalog aliases reuse the actual canonical builders', () => {
  const rows = addServicesFor('aws');
  for (const [id, metadata] of Object.entries(AWS_SERVICE_SETUP_ALIASES)) {
    const alias = rows.find(row => row.id === id)!, canonical = rows.find(row => row.id === metadata.canonical)!;
    assert.equal(alias.setupAliasOf, canonical.id);
    assert.ok(canonical.terraform.length > 0);
    assert.equal(alias.terraform[0], canonical.terraform[0]);
    for (const form of canonical.terraform) assert.ok(alias.terraform.includes(form));
  }
  assert.ok(rows.find(row => row.id === 'amazon-managed-service-for-apache-flink')!.terraform.every(form => form.emits.some(type => type.startsWith('aws_kinesisanalyticsv2_')) && form.emits.every(type => !type.startsWith('aws_kinesisanalytics_'))));
});
test('Runtime APIs and third-party fees do not receive misleading infrastructure aliases', () => {
  for (const id of ['amazon-cognito-identity','aws-transform','amazon-bedrock-runtime', 'amazon-ec2-optimize-cpu-license-included-third-party-fees', 'amazon-neptunedata']) assert.equal(addServicesFor('aws').find(row => row.id === id)?.setupAliasOf, undefined);
});

test('GameLift Servers reuses server resources without inventing Streams hosting',()=>{
 const rows=addServicesFor('aws'),servers=rows.find(row=>row.id==='amazon-gamelift-servers')!,legacy=rows.find(row=>row.id==='amazon-gamelift')!,streams=rows.find(row=>row.id==='amazon-gamelift-streams')!;
 assert.equal(servers.setupAliasOf,legacy.id);assert.ok(servers.terraform.length>0);
 assert.ok(servers.terraform.every(form=>form.id==='aws_service_gamelift_queue'||form.emits.length>0&&form.emits.every(type=>type.startsWith('aws_gamelift_'))));
 assert.ok(servers.native.every(type=>type.startsWith('AWS::GameLift::')));
 assert.equal(streams.setupAliasOf,undefined);assert.ok(streams.terraform.every(form=>!servers.terraform.includes(form)));
});

test('CloudHSMv2 exposes actual v2 Terraform resources and the published CloudHSM native namespace',()=>{
 const rows=addServicesFor('aws'),alias=rows.find(row=>row.id==='aws-cloudhsm-v2')!,canonical=rows.find(row=>row.id==='aws-cloudhsm')!;
 assert.equal(alias.setupAliasOf,canonical.id);assert.deepEqual(alias.terraform,canonical.terraform);assert.ok(alias.terraform.some(b=>b.id==='res_aws_cloudhsm_v2_cluster'));assert.ok(alias.terraform.every(b=>b.emits.every(type=>type.startsWith('aws_cloudhsm_v2_'))));assert.deepEqual(alias.native,['AWS::CloudHSM::Cluster']);assert.deepEqual(alias.native,canonical.native);
});
