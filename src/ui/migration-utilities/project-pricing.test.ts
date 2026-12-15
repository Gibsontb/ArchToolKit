import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectWithPricing, currentProjectDownload, captureReportAttachments } from './project-pricing.ts';
import { zip } from '../../kit/archive.ts';
import { openZip } from '../../core/zip.ts';

test('an initially absent report attachment requested during async generation blocks the download',async()=>{
  for(const changed of ['pricing','mgn'] as const){
    const state={pricing:false,mgn:false},selection=captureReportAttachments(()=>state.pricing,()=>state.mgn);
    await assert.rejects(currentProjectDownload(async()=>{await Promise.resolve();state[changed]=true;return 'archive';},selection.assertCurrent),/attachments changed/);
  }
  const selection=captureReportAttachments(()=>false,()=>false);
  assert.equal(await currentProjectDownload(async()=>'unchanged archive',selection.assertCurrent),'unchanged archive');
});

const fixture = () => ({ root: 'project', files: {
  'project/README.md': '# Project',
  'project/reports/migration-project-plan.md': '# Migration',
  'project/reports/migration-project-plan.html': '<html><body>Migration</body></html>',
  'project/code/main.tf': '# unchanged',
} });
const evidence = () => ({ originalAssignment: ' {"vms":["a|uuid:id","b|uuid:id"]}\n', reconciliation: '{"actualBillingVerified":false,"targetBinding":"DECLARED_PLANNING_CONSISTENCY"}', markdown: '# Two source VMs', csv: 'uid\na|uuid:id\nb|uuid:id\n' });

test('combined project archive keeps original evidence, fixed indexes and untouched code; unattached output is identical', async () => {
  const original=fixture(),value=evidence();
  assert.equal(projectWithPricing(original), original);
  const project=projectWithPricing(original,value),archive=await openZip(await zip(project.files));
  assert.equal(await archive.text('project/pricing/original-assignment.json'),value.originalAssignment);
  assert.equal(await archive.text('project/code/main.tf'),'# unchanged');
  assert.equal(archive.entries.length,Object.keys(original.files).length+4);
  for (const path of ['original-assignment.json','reconciliation.json','wave-pricing.md','wave-pricing.csv']) {
    assert.match(project.files['project/reports/migration-project-plan.md'],new RegExp('\\.\\./pricing/'+path));
    assert.ok(project.files['project/reports/migration-project-plan.html'].includes('href="../pricing/'+path+'"'));
    assert.ok(project.files['project/README.md'].includes('(pricing/'+path+')'));
  }
  assert.match(project.files['project/reports/migration-project-plan.html'],/Actual billing verified: false/);
  assert.equal(Object.keys(original.files).length,4);
  assert.throws(()=>projectWithPricing(project,value),/overwrite/);
  const injected={...value,fileName:'../../escape'};
  assert.throws(()=>projectWithPricing(original,injected),/four fixed/);
});

test('project download refuses changed context before/during archive and changed estate during final assertion', async () => {
  let current=true,built=false;
  const check=()=>{if(!current)throw Error('changed context');};
  assert.equal(await currentProjectDownload(async()=>42,check,async()=>{}),42);
  current=false;
  await assert.rejects(currentProjectDownload(()=>{built=true;return 42;},check),/changed context/);
  assert.equal(built,false);
  current=true;
  await assert.rejects(currentProjectDownload(async()=>{current=false;return 42;},check),/changed context/);
  current=true;
  await assert.rejects(currentProjectDownload(()=>42,check,async()=>{throw Error('changed estate');}),/changed estate/);
  await assert.rejects(currentProjectDownload(()=>42,check,async()=>{current=false;}),/changed context/);
});
