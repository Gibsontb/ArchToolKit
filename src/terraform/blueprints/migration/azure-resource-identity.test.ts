import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../../../kit/blueprint.ts';
import {MIGRATION_TERRAFORM_AZURE} from './azure.ts';
import {parseVms} from './common.ts';
import {azureItemResourceName as itemResourceName} from '../../../multicloud/plan/execute/contract.ts';

const blueprint=MIGRATION_TERRAFORM_AZURE.find(b=>b.id==='azure_mig_compute')!;
const row=(key='',name='same-name',wave='1')=>[name,'ubuntu-22.04','replicated','Standard_D2s_v5','','Premium_LRS:100','prod','app','a','li','silver','replicate','app','','prod',wave,'',key].join(' | ');
const build=(rows:readonly string[])=>blueprint.build({...defaultValues(blueprint),plan_id:'identity-plan-0001',vms:rows.join('\n')},'test');

test('Azure compute rejects ambiguous resource keys instead of dropping a source row',()=>{
 for(const rows of [[row(),row()],[row('w:a'),row('w:a','other-name')]]){
  const result=build(rows);assert.deepEqual(result.files,{});
  assert.ok(result.findings?.some(f=>f.severity==='error'&&f.code==='tf.mig.azure-duplicate-resource-key'));
 }
});

test('Azure immutable item keys keep duplicate display names distinct through rename, reorder and waves',()=>{
 const original=[row('w:vc-a/vm-1'),row('w:vc-b/vm-1')],changed=[row('w:vc-b/vm-1','renamed','4'),original[0]!];
 for(const rows of [original,changed]){
  const result=build(rows);assert.ok(!result.findings?.some(f=>f.severity==='error'));
  const tf=result.files['main.tf']!;
  for(const key of ['w:vc-a/vm-1','w:vc-b/vm-1']){
   assert.ok(tf.includes(JSON.stringify(key)),'Workload key missing');
   assert.ok(tf.includes(JSON.stringify(itemResourceName('identity-plan-0001',key))),'Stable native resource name missing');
  }
  assert.ok(/\bname\s*=\s*each\.value\.resource_name\b/.test(tf),'Physical resource name must not use an opaque map key');
  assert.ok(result.files['AZURE-COMPUTE-IDENTITY-UPGRADE.md']?.includes('does not move state'));
 }
 assert.deepEqual(parseVms(original.join('\n'),'Premium_LRS',[],'plan',true).map(v=>v.key).sort(),parseVms(changed.join('\n'),'Premium_LRS',[],'plan',true).map(v=>v.key).sort());
 assert.notEqual(itemResourceName('identity-plan-0001','w:vc-a/vm-1'),itemResourceName('identity-plan-0001','w:vc-b/vm-1'));
 const long=itemResourceName('identity-plan-0001','w:'+('shared-long-prefix-'.repeat(8))+'unique-tail');
 assert.ok(long.length<=63&&/^[a-z][a-z0-9-]*-[0-9a-f]{16}$/.test(long),'Azure native name must retain the full identity suffix within its limit');
});

test('Azure blank-key standalone grids retain legacy names and do not invent a state upgrade',()=>{
 const result=build([row('','legacy-a'),row('','legacy-b')]);
 assert.ok(!result.findings?.some(f=>f.severity==='error'));
 const parsed=parseVms([row('','legacy-a'),row('','legacy-b')].join('\n'),'Premium_LRS',[],'plan',true);
 assert.deepEqual(parsed.map(v=>v.key),['legacy-a','legacy-b']);
 assert.equal(result.files['AZURE-COMPUTE-IDENTITY-UPGRADE.md'],undefined);
 assert.ok(result.files['main.tf']?.includes('resource_name = "legacy-a"'));
});
