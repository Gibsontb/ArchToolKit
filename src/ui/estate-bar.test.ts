import assert from 'node:assert/strict';
import { test } from 'node:test';
import { estateWorkbook } from '../testing/estate-fixture.ts';
import { importEstateFiles } from './estate-bar.ts';

test('single costing snapshot rejects duplicate CSV tab identities instead of silently replacing rows', async () => {
  const info='VM,Powerstate,CPUs,Memory,Provisioned MiB,In Use MiB\nexample,poweredOn,4,8192,102400,51200';
  const host='Host,# CPU,Cores per CPU,# Cores,# Memory\nexample-host,2,16,32,65536';
  const files=[new File([info],'vInfo.csv'),new File([info.replace(',4,',',8,')],'other-name.csv')];
  await assert.rejects(importEstateFiles(files,undefined,true),/More than one vInfo CSV tab/);
  const coherent=await importEstateFiles([files[0]!,new File([host],'vHost.csv')],undefined,true);
  assert.equal(coherent.inventory.vms.length,1);
  assert.equal(coherent.inventory.vms[0]?.vcpu,4);
  assert.equal(coherent.inventory.hosts.length,1);
  assert.equal(coherent.sourceFiles?.length,2);
  // Other inventory callers retain their established multi-file behavior.
  const legacy=await importEstateFiles(files);
  assert.equal(legacy.inventory.vms[0]?.vcpu,8);
});

test('reads a costing workbook once and rejects a second workbook before reading it', async () => {
  const workbook = await estateWorkbook();
  const buffer = new Uint8Array(workbook).buffer;
  let reads = 0;
  const file = {
    name: 'rvtools.xlsx',
    arrayBuffer: async () => { reads++; return buffer; },
  } as File;
  const snapshots: string[] = [];
  const result = await importEstateFiles([file], (message) => {
    if (message.startsWith('Reading ')) snapshots.push(message.split(' (')[0]!);
  }, true);
  assert.equal(reads, 1);
  assert.equal(result.sourceFiles?.length, 1);
  assert.equal(result.sourceFiles?.[0]?.name, 'rvtools.xlsx');
  assert.deepEqual(result.sourceFiles?.[0]?.bytes, new Uint8Array(buffer));
  assert.equal(result.inventory.vms.filter(({ name }) => name === 'app-01').length, 1);
  assert.equal(new Set(snapshots).size, snapshots.length);
  await assert.rejects(importEstateFiles([file, file], undefined, true), /one RVTools workbook/);
  assert.equal(reads, 1);
});
