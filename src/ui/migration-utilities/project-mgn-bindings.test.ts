import{test}from'node:test';import assert from'node:assert/strict';
import{projectWithMgnBindings,reportMgnEvidence}from'./project-mgn-bindings.ts';
import{reportMgnEvidenceFiles}from'../../multicloud/plan/governance/mgn-evidence-files.ts';
import{mgnBindingFixture}from'../../testing/mgn-binding-fixture.ts';
import{govMgnFixture}from'../../testing/aws-gov-mgn-fixture.ts';
import{reconcileMgnBindingBatch,mgnBindingFiles}from'../../vmware/aws-mgn-binding.ts';
import{MGN_BINDING_RUNTIME}from'../../multicloud/plan/execute/paths/mgn-binding-runtime.ts';
import{zip}from'../../kit/archive.ts';import{openZip}from'../../core/zip.ts';
async function fixture(partial=false,gov=false){
 const f=gov?await govMgnFixture():await mgnBindingFixture();
 const batch=await reconcileMgnBindingBatch(partial?f.inputs.slice(0,1):f.inputs,f.inventory,f.context,f.account,1);
 const manifest={kind:'archtoolkit.migration-manifest',v:1,planId:f.context.plan.id,...(f.context.plan.awsMigrationBoundary?{awsMigrationBoundary:f.context.plan.awsMigrationBoundary}:{}),items:f.context.plan.workloads.map(w=>({id:w.id,name:w.name,resource:'stable-'+w.id,kind:'workload',path:'aws-mgn',wave:1,source:{platform:'vsphere',sourceUid:w.sourceUid},target:{platform:'aws',region:f.region}}))};
 const p='project/migration/execute/';
 const project={root:'project',files:{'project/README.md':'# Project','project/reports/migration-project-plan.md':'# Migration','project/reports/migration-project-plan.html':'<html><body>Migration</body></html>','project/reports/generated-code-index.json':'{}',[p+'manifest/items.json']:JSON.stringify(manifest),[p+'paths/aws-mgn/mgn.sh']:'# Current script --require-complete-wave verb_prepare() verb_test() verb_cutover() verb_rollback()',[p+'paths/aws-mgn/README.md']:'# Procedure',[p+'paths/aws-mgn/verify-source-binding.py']:MGN_BINDING_RUNTIME,[p+'paths/aws-mgn/servers.json']:JSON.stringify(Object.fromEntries(f.context.plan.workloads.map(w=>[w.id,{file:'stable-'+w.id}]))),'project/code/main.tf':'# unchanged'}};
 for(const w of f.context.plan.workloads)for(const phase of ['test','cutover'])project.files[p+'paths/aws-mgn/launch/stable-'+w.id+'.'+phase+'.json']='{}';
 return{f,batch,project,manifest,p};
}
test('Gov project attachment requires exact current boundary and partition, never a standalone pilot claim',async()=>{const{batch,project,manifest,p}=await fixture(false,true);const attached=await projectWithMgnBindings(project,batch);const hints=JSON.parse(attached.files['project/reviewed-mgn/pilot-input-hints.json']!);assert.equal(hints.nextBuilder,null);assert.equal(hints.standalonePilotQualified,false);for(const boundary of[undefined,{...manifest.awsMigrationBoundary,account:'999999999999'}]){const changed={...project,files:{...project.files,[p+'manifest/items.json']:JSON.stringify({...manifest,awsMigrationBoundary:boundary})}};await assert.rejects(()=>projectWithMgnBindings(changed,batch));}await assert.rejects(()=>projectWithMgnBindings(project,{...batch,bindings:batch.bindings.map(b=>({...b,sourceArn:b.sourceArn.replace('arn:aws-us-gov:','arn:aws:')}))}));});
test('combined MGN project installs exact binding bytes and metadata, preserves originals, indexes one wave and leaves unattached project identical',async()=>{
 const{f,batch,project,p}=await fixture();assert.equal(await projectWithMgnBindings(project),project);
 const result=await projectWithMgnBindings(project,batch),archive=await openZip(await zip(result.files));
 const raw=mgnBindingFiles(batch)['mgn/source-bindings.json'];
 assert.equal(await archive.text(p+'paths/aws-mgn/source-bindings.json'),raw);
 assert.equal(await archive.text('project/reviewed-mgn/source-bindings.json'),raw);
 const parsed=JSON.parse(raw!);assert.equal(parsed.originals[0].config,f.inputs[0]!.config);assert.equal(parsed.originals[1].handoff,f.inputs[1]!.handoff);
 assert.equal(await archive.text('project/code/main.tf'),'# unchanged');assert.equal(Object.keys(result.files).length,Object.keys(project.files).length+5);
 assert.match(result.files['project/README.md'],/Selected-wave binding coverage is complete/);assert.match(result.files['project/reports/migration-project-plan.html'],/href="..\/migration\/execute\/paths\/aws-mgn\/mgn.sh"/);
 const index=JSON.parse(result.files['project/reports/generated-code-index.json']);assert.equal(index.mgnEvidence.liveIdentityVerified,false);assert.deepEqual(index.mgnEvidence.builders,['aws_service_mgn_bootstrap','aws_service_mgn_pilot','aws_service_mgn_cutover']);
 const metadata=reportMgnEvidenceFiles(reportMgnEvidence(result),[]);assert.equal(Object.keys(metadata).length,4);assert.ok(!Object.keys(metadata).some(s=>s.startsWith('migration/execute')));
 await assert.rejects(projectWithMgnBindings(result,batch),/overwrite/);
});
test('partial MGN attachment remains status only and other waves are explicitly outside the attachment',async()=>{
 const{batch,project,manifest,p}=await fixture(true);manifest.items.push({...manifest.items[1]!,id:'other-wave',wave:2,resource:'other-resource',source:{platform:'vsphere',sourceUid:'vc-2|uuid:other'}});project.files[p+'manifest/items.json']=JSON.stringify(manifest);
 const result=await projectWithMgnBindings(project,batch);assert.match(result.files['project/README.md']!,/PARTIAL BATCH: read-only status only/);assert.match(result.files['project/README.md']!,/1 MGN items in other waves/);
 const runtime=JSON.parse(result.files[p+'paths/aws-mgn/source-bindings.json']!);assert.equal(runtime.waveCoverageComplete,false);assert.equal(runtime.pending.length,1);
});
test('MGN project attachment rejects current plan identity/resource drift, original tampering, coverage forgery, old guard and collisions',async()=>{
 for(const mode of ['plan','uid','wave','region','resource','duplicate-source','config','handoff','pending','guard','launch','collision']){
  const{batch,project,manifest,p}=await fixture();
  if(mode==='plan')manifest.planId='other';if(mode==='uid')manifest.items[0]!.source.sourceUid='other';if(mode==='wave')manifest.items[0]!.wave=2;if(mode==='region')manifest.items[0]!.target.region='us-west-2';if(mode==='resource')manifest.items[0]!.resource='other';
  if(mode==='duplicate-source')manifest.items.push({...manifest.items[0]!,id:'duplicate'});
  if(mode==='config')batch.originals[0]!.config+=' ';if(mode==='handoff')batch.originals[0]!.handoff=batch.originals[0]!.handoff.replace('reviewed-source-0','other-source');
  if(mode==='pending')batch.waveCoverageComplete=false;if(mode==='guard')project.files[p+'paths/aws-mgn/verify-source-binding.py']='old';if(mode==='launch')delete project.files[p+'paths/aws-mgn/launch/stable-workload-0.test.json'];if(mode==='collision')project.files['project/reviewed-mgn/source-bindings.json']='existing';
  project.files[p+'manifest/items.json']=JSON.stringify(manifest);
  await assert.rejects(projectWithMgnBindings(project,batch),undefined,mode);
 }
});
test('evidence-pack metadata rejects extra paths and overwrites',async()=>{
 const{project,batch}=await fixture(),result=await projectWithMgnBindings(project,batch),value=reportMgnEvidence(result);
 const extra={...value,fileName:'../../escape'};assert.throws(()=>reportMgnEvidenceFiles(extra,[]),/four fixed/);
 assert.throws(()=>reportMgnEvidenceFiles(value,['reviewed-mgn/source-bindings.json']),/overwrite/);
 assert.throws(()=>reportMgnEvidence({...result,files:{}}),/bounded/);
});
