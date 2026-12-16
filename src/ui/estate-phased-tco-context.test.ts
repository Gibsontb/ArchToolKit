import {test} from 'node:test';import assert from 'node:assert/strict';
import {createEstatePhasedTcoContext,type PhasedTcoSourceInputs} from './estate-phased-tco-context.ts';
import {mgnBindingFixture} from '../testing/mgn-binding-fixture.ts';import {awsEc2RateFixture,awsWindowsEc2RateFixture} from '../testing/aws-price-fixture.ts';
import {inventoryAssignmentSnapshot,calculateInventoryAssignment,type VmTargetDecision} from '../vmware/aws-inventory-assignment.ts';
import type {ComputeTarget,Plan,PlanDecision,Option} from '../multicloud/plan/types.ts';import type {StoredEstate} from '../kit/estate-store.ts';import type {PlanModel} from './multicloud/plan-model.ts';
import {rdmContext,buildRdmSnapshot,prepareRdmLedger} from '../vmware/aws-rdm-ledger.ts';
async function fixture(withRdm=false){
 const f=await mgnBindingFixture();let plan:Plan={...f.context.plan,workloads:f.context.plan.workloads.map((w,i)=>({...w,os:i?'win-2022':'ubuntu-22.04'})),apps:[{id:'shop',name:'shop',criticality:'tier2',residency:'any',latencyToOnPrem:'tolerant',special:'none',route:'rehost'}],waveSettings:{...f.context.plan.waveSettings,start:'2027-01-04'}};
 let inventory=f.inventory;if(withRdm)inventory={...inventory,vms:inventory.vms.map((v,i)=>i?v:{...v,rdmGib:100,disks:[{label:'RDM',raw:true,rawLunId:'naa.shared',capacityGib:100}]})};
 let stored:StoredEstate={version:1,savedAt:'2026-12-15T12:00:00Z',origin:'Synthetic fixture',inventory,findings:[]};
 const chosen:Option[]=[{platform:'aws',score:10,hits:[],licence:{kind:'none',model:'n/a',count:0,note:'Synthetic Linux declaration'}},{platform:'aws',score:10,hits:[],licence:{kind:'windows-core',model:'li',count:2,note:'Synthetic Windows LI declaration'}}];
 const decision:PlanDecision={...f.context.decision,items:Object.fromEntries(plan.workloads.map((w,i)=>[w.id,{...f.context.decision.items[w.id]!,chosen:chosen[i]!,options:[chosen[i]!]}]))};
 const compute:ComputeTarget[]=plan.workloads.map(w=>({workload:w.id,size:'m5.large',vcpu:2,ramGib:8,image:{kind:'replicated',note:'Declared source OS'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'replicate'}));
 let model:PlanModel={decision,design:{...f.context.design,platforms:[{...f.context.design.platforms[0]!,compute}]}};
 let source:PhasedTcoSourceInputs={baseline:{years:1,purchaseNow:false,refreshMonths:60,firstRefreshMonths:60,hardwareCost:1000,sourceMonthly:100,sourceGrowth:0,hardwareGrowth:0,discountRate:0},sourceBuckets:[{id:'storage',label:'Storage',baseMonthlyUsd:'60',reference:'Source costs'},{id:'staff',label:'Staff',baseMonthlyUsd:'40',reference:'Source costs'}],sourceAssumptions:{reviewed:true,reference:'Owner source review'},sourceProvenance:'rates-v1',displayCurrency:{code:'USD',unitsPerUsd:'1',reference:'USD'}};
 const snapshot=inventoryAssignmentSnapshot(inventory,'all'),decisions=new Map<string,VmTargetDecision>();snapshot.rows.forEach((r,i)=>decisions.set(r.uid,{fingerprint:r.fingerprint,action:'target',platform:i?'WINDOWS_LI':'LINUX',quoteId:i?'windows':'linux',hours:'100'}));
 const calculated=calculateInventoryAssignment(snapshot,decisions,[{id:'linux',report:awsEc2RateFixture()},{id:'windows',report:awsWindowsEc2RateFixture()}],true),raw=JSON.stringify({...calculated.mapping,inventoryAssignmentEvidence:calculated.evidence});
 const adapter=createEstatePhasedTcoContext(()=>source,{loadPlan:async()=>plan,readInventory:async()=>stored,model:()=>model});
 return{adapter,raw,get plan(){return plan;},set plan(v:Plan){plan=v;},get stored(){return stored;},set stored(v:StoredEstate){stored=v;},get source(){return source;},set source(v:PhasedTcoSourceInputs){source=v;},get model(){return model;},set model(v:typeof model){model=v;}};
}
test('fresh original assignment reconciles distinct scoped same-name targets without writing source objects',async()=>{
 const f=await fixture(),before=JSON.stringify([f.plan,f.stored,f.source]),captured=await f.adapter.attachOriginal(f.raw,'all');assert.equal(captured.pricing.report.complete,true);assert.equal(captured.pricing.report.monthlyComputeUsd,'37.3450000');assert.equal(captured.context.waves[0]!.start,'2027-01-04');assert.deepEqual(captured.context.retainedRdmIds,[]);await f.adapter.assertCurrent(captured);assert.equal(JSON.stringify([f.plan,f.stored,f.source]),before);
 await assert.rejects(f.adapter.attachOriginal(JSON.stringify({complete:true,monthlyComputeUsd:'1'}),'all'));
 f.adapter.clear();assert.equal(f.adapter.attached(),false);await assert.rejects(f.adapter.capture(),/Attach the original/);
});
test('current inventory, plan dates, actual target, source provenance and FX each invalidate prior export review',async()=>{
 const mutations=[(f:Awaited<ReturnType<typeof fixture>>)=>{f.stored={...f.stored,inventory:{...f.stored.inventory,vms:f.stored.inventory.vms.map((v,i)=>i?v:{...v,memoryGib:16})}};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.plan={...f.plan,waveSettings:{...f.plan.waveSettings,start:'2027-02-01'}};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.model={...f.model,design:{...f.model.design,platforms:f.model.design.platforms.map(p=>({...p,region:'us-west-2'}))}};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.source={...f.source,sourceProvenance:'rates-v2 same totals'};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.source={...f.source,sourceBuckets:f.source.sourceBuckets.map((b,i)=>({...b,baseMonthlyUsd:i?'30':'70'}))};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.source={...f.source,displayCurrency:{code:'EUR',unitsPerUsd:'0.9',reference:'Owner FX'}};},(f:Awaited<ReturnType<typeof fixture>>)=>{f.source={...f.source,sourceAssumptions:{reviewed:false,reference:'Review reset'}};}];
 for(const mutate of mutations){const f=await fixture(),captured=await f.adapter.attachOriginal(f.raw,'all');mutate(f);await assert.rejects(f.adapter.assertCurrent(captured));}
});
test('unresolved current RDM and every ledger edit remain explicit and cannot be replaced by uploaded approval flags',async()=>{
 const f=await fixture(true),captured=await f.adapter.attachOriginal(f.raw,'all');assert.ok(captured.context.rdmIssues.length);const ctx=rdmContext(f.plan,f.model.decision,f.model.design);f.plan={...f.plan,sharedStorage:prepareRdmLedger(buildRdmSnapshot(f.stored.inventory,ctx),ctx)};await assert.rejects(f.adapter.assertCurrent(captured),/changed/);
 const next=await f.adapter.capture();assert.ok(next.context.rdmIssues.length);assert.notEqual(next.context.rdmLedgerSignature,captured.context.rdmLedgerSignature);
});
test('source edits and inventory replacement during asynchronous capture withhold evidence',async()=>{
 const f=await fixture();let reads=0;const racing=createEstatePhasedTcoContext(()=>f.source,{loadPlan:async()=>f.plan,model:()=>f.model,readInventory:async()=>{reads++;if(reads===2)f.stored={...f.stored,savedAt:'2026-12-15T12:01:00Z'};return f.stored;}});await assert.rejects(racing.attachOriginal(f.raw,'all'),/changed during/);assert.equal(racing.attached(),false);
 f.source={...f.source,displayCurrency:{code:'EUR',unitsPerUsd:null,reference:'Missing'}};await assert.rejects(f.adapter.attachOriginal(f.raw,'all'),/exchange rate/);
});
test('caller-edited captured context and cleared/replaced originals cannot retain review authority',async()=>{
 const f=await fixture(),captured=await f.adapter.attachOriginal(f.raw,'all');captured.context.sourceSnapshotSignature='fake';await assert.rejects(f.adapter.assertCurrent(captured),/evidence or assignment changed/);const next=await f.adapter.capture();f.adapter.clear();await assert.rejects(f.adapter.assertCurrent(next),/changed/);
});
test('slow stale original hashing cannot overwrite a newer successful attachment SHA or review',async()=>{
 const f=await fixture(),rawA=f.raw+'\n',rawB=f.raw+'\n\n',subtle=crypto.subtle,own=Object.getOwnPropertyDescriptor(subtle,'digest'),digest=subtle.digest.bind(subtle);
 let release!:()=>void,entered!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;}),started=new Promise<void>(resolve=>{entered=resolve;});
 Object.defineProperty(subtle,'digest',{configurable:true,value:async(algorithm:AlgorithmIdentifier,data:BufferSource)=>{if(new TextDecoder().decode(data)===rawA){entered();await gate;}return digest(algorithm,data);}});
 try{
  const rejectedA=assert.rejects(f.adapter.attachOriginal(rawA,'all'),/attachment changed/);await started;
  const b=await f.adapter.attachOriginal(rawB,'all');const expected=[...new Uint8Array(await digest('SHA-256',new TextEncoder().encode(rawB)))].map(v=>v.toString(16).padStart(2,'0')).join('');assert.equal(b.assignmentSha256,expected);
  release();await rejectedA;const current=await f.adapter.capture();assert.equal(current.assignmentSha256,expected);assert.equal(current.signature,b.signature);await f.adapter.assertCurrent(b);assert.equal(f.adapter.attached(),true);
 }finally{release();if(own)Object.defineProperty(subtle,'digest',own);else Reflect.deleteProperty(subtle,'digest');}
});

test('RI handoff exposes exact original and current identity context while rejecting altered payloads',async()=>{
 const f=await fixture(),captured=await f.adapter.attachOriginal(f.raw,'all');
 assert.equal(captured.originalAssignment,f.raw);assert.equal(captured.assignmentSnapshot.rows.length,2);assert.equal(captured.wavePricingContext.plan.id,f.plan.id);
 await f.adapter.assertCurrent(captured);captured.originalAssignment+=' ';
 await assert.rejects(f.adapter.assertCurrent(captured),/evidence or assignment changed/);
});
