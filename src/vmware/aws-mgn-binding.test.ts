import{test}from'node:test';import assert from'node:assert/strict';
import{mgnBindingFixture}from'../testing/mgn-binding-fixture.ts';
import{mgnBindingFiles,mgnBindingSha256,mgnBindingContextSignature,reconcileMgnBindingBatch}from'./aws-mgn-binding.ts';
import{buildManifest}from'../multicloud/plan/execute/manifest.ts';import{resolvePlanPaths}from'../multicloud/plan/execute/paths.ts';
import type{WavePlan}from'../multicloud/plan/types.ts';
type Fixture=Awaited<ReturnType<typeof mgnBindingFixture>>;
test('owner review context includes full AWS design and execution settings',async()=>{
 const f=await mgnBindingFixture(),original=mgnBindingContextSignature(f.context);
 f.context={...f.context,design:{...f.context.design,platforms:f.context.design.platforms.map(p=>({...p,logRetentionDays:180}))}};
 assert.notEqual(mgnBindingContextSignature(f.context),original);
 const designChanged=mgnBindingContextSignature(f.context);
 f.context={...f.context,plan:{...f.context.plan,execution:{...f.context.plan.execution!,mgn:{...f.context.plan.execution!.mgn!,bandwidthMbps:50}}}};
 assert.notEqual(mgnBindingContextSignature(f.context),designChanged);
});
function workloadPatch(f:Fixture,index:number,patch:Partial<Fixture['context']['plan']['workloads'][number]>){f.context={...f.context,plan:{...f.context.plan,workloads:f.context.plan.workloads.map((w,i)=>i===index?{...w,...patch}:w)}};}

test('same display names bind distinct explicit SMBIOS identities and preserve stable manifest UID',async()=>{
 const f=await mgnBindingFixture(),result=await reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1);
 assert.deepEqual(result.bindings.map(b=>b.sourceUid),['vc-0|uuid:instance-0','vc-1|uuid:instance-1']);assert.equal(result.waveCoverageComplete,true);assert.equal(result.liveIdentityVerified,false);assert.equal(result.readyForPilot,false);
 const files=mgnBindingFiles(result);assert.deepEqual(Object.keys(files),['mgn/source-bindings.json','mgn/source-bindings.csv','mgn/SOURCE-LINKAGE.md','mgn/pilot-input-hints.json']);assert.equal(JSON.parse(files['mgn/source-bindings.json']!).originals[0].config,f.inputs[0]!.config);assert.match(files['mgn/SOURCE-LINKAGE.md']!,/unsigned/);assert.match(files['mgn/SOURCE-LINKAGE.md']!,/source-bindings.json.*migration\/execute\/paths\/aws-mgn\/source-bindings.json/);
 const wave:WavePlan={settings:f.context.plan.waveSettings,groups:[{id:'g1',items:f.context.plan.workloads.map(w=>w.id),why:'app',wave:1,method:'replicate'}],waves:[{n:1,groups:['g1']}],findings:[]};
 const routes=resolvePlanPaths(f.context.plan,f.context.decision),manifest=buildManifest(f.context.plan,f.context.decision,f.context.design,wave,[...routes.workloads,...routes.databases]);assert.deepEqual(manifest.items.map(i=>i.source.sourceUid),result.bindings.map(b=>b.sourceUid));
 const partial=await reconcileMgnBindingBatch(f.inputs.slice(0,1),f.inventory,f.context,f.account,1);assert.equal(partial.waveCoverageComplete,false);assert.equal(partial.pending.length,1);
});

test('generic UUID, name, duplicate BIOS/UID and known shared storage never become MGN bindings',async()=>{
 const mutations=[
  (f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>{f.inventory.vms[0]={...f.inventory.vms[0]!,uuid:JSON.parse(f.inputs[0]!.config).biosUuid,smbiosUuid:undefined};},
  (f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>{f.inventory.vms[1]={...f.inventory.vms[1]!,smbiosUuid:f.inventory.vms[0]!.smbiosUuid};},
  (f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>{f.inventory.vms[1]={...f.inventory.vms[1]!,vcenter:f.inventory.vms[0]!.vcenter,uuid:f.inventory.vms[0]!.uuid};},
  (f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>{f.inventory.vms[0]={...f.inventory.vms[0]!,rdmGib:10};},
  (f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>{workloadPatch(f,0,{sourceUid:undefined});},
 ];
 for(const mutate of mutations){const f=await mgnBindingFixture();mutate(f);await assert.rejects(reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1));}
});

test('foreign account/region/routes, duplicate plan/wave mapping and tampered handoff fail closed',async()=>{
 const mutators:((f:Awaited<ReturnType<typeof mgnBindingFixture>>)=>void)[]=[
  f=>{f.context={...f.context,design:{...f.context.design,platforms:[{...f.context.design.platforms[0]!,region:'us-west-2'}]}};},
  f=>{f.context={...f.context,design:{...f.context.design,platforms:[{...f.context.design.platforms[0]!,scope:'999999999999'}]}};},
  f=>{const id=f.context.plan.workloads[0]!.id;f.context={...f.context,decision:{...f.context.decision,items:{...f.context.decision.items,[id]:{...f.context.decision.items[id]!,chosen:{platform:'azure',score:10,hits:[]}}}}};},
  f=>{workloadPatch(f,1,{sourceUid:f.context.plan.workloads[0]!.sourceUid});},
  f=>{f.context={...f.context,waves:[...f.context.waves,{n:2,apps:[],items:[f.context.waves[0]!.items[0]!]}]};},
  f=>{const h=JSON.parse(f.inputs[0]!.handoff);h.readyForPilot=true;f.inputs[0]={...f.inputs[0]!,handoff:JSON.stringify(h)};},
  f=>{const h=JSON.parse(f.inputs[0]!.handoff);h.userProvidedID='other';f.inputs[0]={...f.inputs[0]!,handoff:JSON.stringify(h)};},
  f=>{const h=JSON.parse(f.inputs[0]!.handoff);h.observedBeforeActionReplicationState={unexpected:'metadata'};f.inputs[0]={...f.inputs[0]!,handoff:JSON.stringify(h)};},
  f=>{f.inputs[0]={...f.inputs[0]!,config:f.inputs[0]!.config+' '};},
 ];
 for(const mutate of mutators){const f=await mgnBindingFixture();mutate(f);await assert.rejects(reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1));}
 const f=await mgnBindingFixture();await assert.rejects(reconcileMgnBindingBatch([f.inputs[0]!,f.inputs[0]!],f.inventory,f.context,f.account,1));
});

test('a rename keeps identity while wrong route and duplicate immutable user ID remain blocked',async()=>{
 const f=await mgnBindingFixture();f.inventory.vms[0]={...f.inventory.vms[0]!,name:'renamed'};workloadPatch(f,0,{name:'renamed'});assert.equal((await reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1)).bindings[0]!.name,'renamed');
 const c=JSON.parse(f.inputs[1]!.config),h=JSON.parse(f.inputs[1]!.handoff);c.userId=JSON.parse(f.inputs[0]!.config).userId;h.userProvidedID=c.userId;const config=JSON.stringify(c);h.configSha256=await mgnBindingSha256(config);f.inputs[1]={config,handoff:JSON.stringify(h)};await assert.rejects(reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1));
});
