import { it } from 'node:test';
import assert from 'node:assert/strict';
import { resourceBlueprint } from './schema-blueprints.ts';
import { defaultValues } from '../kit/blueprint.ts';
import { rawAwsFindings, FIREHOSE_BACKUP_MODES } from './aws-raw-contracts.ts';
const fsx = resourceBlueprint('aws_fsx_windows_file_system', 'res');
const firehose = resourceBlueprint('aws_kinesis_firehose_delivery_stream', 'res');
const build = (b: typeof fsx, values: Record<string, string | boolean>) => b.build({ ...defaultValues(b), ...values }, 'raw_check');
it('corrects only the two raw resource dropdowns and rejects incompatible choices', () => {
  assert.deepEqual(fsx.inputs.find(i => i.id === 'r.storage_type')?.options?.map(i => i.value), ['SSD','HDD']);
  assert.equal(firehose.inputs.find(i => i.id === 'r.destination')?.options?.length, 9);
  for (const [destination,modes] of Object.entries(FIREHOSE_BACKUP_MODES)) assert.deepEqual(firehose.inputs.find(i=>i.id===`r.${destination}_configuration.s3_backup_mode`)?.options?.map(i=>i.value),modes);
  for (const [b,v] of [[fsx,{'r.storage_type':'MULTI_AZ_1'}],[firehose,{'r.destination':'s3'}],[firehose,{'r.destination':'extended_s3'}]] as const) {
    const output = build(b,v); assert.deepEqual(output.files,{}); assert.ok((output.findings ?? []).some(i => i.severity === 'error'));
  }
});
it('rejects plaintext without leaking it and preserves explicit sensitive variable references', () => {
  for (const [b,path,extra] of [[fsx,'self_managed_active_directory.password',{'b.self_managed_active_directory':true}],[firehose,'splunk_configuration.hec_token',{'r.destination':'splunk','b.splunk_configuration':true}]] as const) {
    const output = build(b,{...extra,[`r.${path}`]:'do-not-export-me'});
    assert.deepEqual(output.files,{}); assert.ok(!JSON.stringify(output).includes('do-not-export-me'));
    const safe = build(b,{...extra,[`r.${path}`]:'var.reviewed_secret'});
    assert.match(safe.files['main.tf']!,/variable "reviewed_secret"\s*\{[^}]*sensitive\s*=\s*true/s);
    assert.match(safe.files['RESOURCE-REVIEW.md']!,/sensitive variables still enter state/);
  }
});
it('preserves write-only password semantics and rejects AD credential conflicts', () => {
  const base = {'b.self_managed_active_directory':true,'r.self_managed_active_directory.password_wo':'var.password'};
  assert.deepEqual(build(fsx,base).files,{});
  const safe=build(fsx,{...base,'r.self_managed_active_directory.password_wo_version':'1'});
  assert.match(safe.files['main.tf']!,/required_version = ">= 1.11.0"/);
  assert.deepEqual(build(fsx,{...base,'r.self_managed_active_directory.password_wo_version':'1','r.active_directory_id':'d-0123456789'}).files,{});
});
it('guards actual AWS database passwords while preserving non-AWS emitter behavior', () => {
  const db=resourceBlueprint('aws_db_instance','res');
  const rejected=build(db,{'r.password':'never-log-this-secret'});
  assert.deepEqual(rejected.files,{});assert.ok(!JSON.stringify(rejected).includes('never-log-this-secret'));
  const accepted=build(db,{'r.password':'var.database_password'});
  assert.match(accepted.files['main.tf']!,/variable "database_password"\s*\{[^}]*sensitive\s*=\s*true/s);
  const vm=resourceBlueprint('vsphere_virtual_machine');
  assert.deepEqual(rawAwsFindings('vsphere_virtual_machine',{'r.clone.customize.windows_options.admin_password':'legacy-literal'},vm.inputs),[]);
  const legacy=build(vm,{'b.clone':true,'b.clone.customize':true,'b.clone.customize.windows_options':true,'r.clone.customize.windows_options.admin_password':'legacy-literal'});
  assert.match(legacy.files['main.tf']!,/admin_password\s*=\s*"legacy-literal"/);
});
