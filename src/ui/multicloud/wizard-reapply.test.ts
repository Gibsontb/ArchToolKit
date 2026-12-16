import{test}from'node:test';import assert from'node:assert/strict';
import{emptyPlan}from'../../multicloud/plan/store.ts';import{emptyInventory}from'../../vmware/inventory.ts';import type{StoredEstate}from'../../kit/estate-store.ts';
import{applyWizardHandoffPolicy,WIZARD_UNASSIGNED_SOURCES_KEY}from'../../multicloud/plan/intake/wizard-handoff-policy.ts';
import{createWizardHandoff,previewWizardInventory,applyWizardIntent,WIZARD_RECEIPT_KEY,assertWizardHandoffCurrent,parseWizardHandoff,type WizardIntent}from'./wizard-handoff.ts';
import{createWizardReapply,previewWizardReapply}from'./wizard-reapply.ts';
import{govMgnFixture}from'../../testing/aws-gov-mgn-fixture.ts';
const now=Date.parse('2026-12-15T12:00:00Z');
const intent:WizardIntent={mode:'migrate',name:'Retained source initiative',description:'Same saved answers',source:'vsphere',target:'aws',offering:'commercial',region:'us-west-2',answers:{initiativeType:'migration',workloadName:'Retained source initiative',description:'Same saved answers',migrationScope:'portfolio',migrationApproach:'rehost',dataSensitivity:'internal',securityBaseline:'standard',secretsModel:'secrets-manager',criticality:'tier1',rto:'hour',rpo:'hour'}};
async function fixture(){
 const estate:StoredEstate={version:1,savedAt:'2026-12-15T11:00:00Z',origin:'Synthetic RVTools',findings:[],inventory:{...emptyInventory(),vms:[0,1,2].map(i=>({name:'same-name',vcenter:'vc-'+i,uuid:'instance-'+i,smbiosUuid:'11111111-2222-3333-4444-55555555555'+i,powerState:'poweredOn',vcpu:2,memoryGib:8,provisionedGib:10,guestOs:'Ubuntu Linux 22.04',folder:i?undefined:'/Apps/Payments',customAttributes:{Application:i?'':'Payments'}}))}};
 const p=emptyPlan(),handoff=await createWizardHandoff(intent,null,estate,now),preview=previewWizardInventory(p,estate),applied=applyWizardIntent(p,preview,handoff,preview.appIds,false,true),mapped=applyWizardHandoffPolicy(applied,{answers:intent.answers,target:intent.target,offering:intent.offering,region:intent.region}).plan;
 const receipt={kind:'archtoolkit.wizard-selection',v:1,handoffId:handoff.id,appliedAt:new Date(now).toISOString(),...intent,appIds:preview.appIds};
 const plan={...mapped,designOverrides:{...mapped.designOverrides,[WIZARD_RECEIPT_KEY]:JSON.stringify(receipt)}};
 return{plan,estate,blank:plan.workloads.filter(w=>!w.app),app:plan.apps[0]!};
}
test('saved-answer review scopes only assigned marked sources and preserves every other server and shared app edit',async()=>{
 const f=await fixture(),assigned=f.blank[0]!,stillBlank=f.blank[1]!,original={...f.plan,apps:f.plan.apps.map(a=>({...a,rto:'15m' as const,edited:['rto'] as const})),workloads:f.plan.workloads.map(w=>w.id===assigned.id?{...w,app:f.app.name,edited:['app'] as const}:w.id===stillBlank.id?w:{...w,rto:'72h' as const,edited:['rto'] as const})};
 const h=await createWizardReapply(original,f.estate,now),preview=await previewWizardReapply(original,f.estate,h);
 assert.equal(JSON.stringify(h.answers),JSON.stringify(intent.answers));assert.deepEqual(parseWizardHandoff(JSON.stringify(h)),h);assert.deepEqual(preview.workloadIds,[assigned.id]);assert.deepEqual(preview.reapply?.fullyScopedAppIds,[]);
 const out=applyWizardIntent(original,preview,h,preview.appIds,false,false);
 for(const w of original.workloads.filter(w=>w.id!==assigned.id))assert.deepEqual(out.workloads.find(row=>row.id===w.id),w);
 assert.deepEqual(out.apps,original.apps);assert.deepEqual(out.appPlans,original.appPlans);assert.equal(out.workloads.find(w=>w.id===assigned.id)?.rto,'15m');assert.equal(out.workloads.length,3);
 assert.deepEqual(JSON.parse(out.designOverrides[WIZARD_UNASSIGNED_SOURCES_KEY]!),{v:1,rows:[{workload:stillBlank.id,sourceUid:stillBlank.sourceUid}]});
});
test('explicit new App name is previewed and applied without re-entering answers or altering the original app',async()=>{
 const f=await fixture(),assigned=f.blank[0]!,p={...f.plan,workloads:f.plan.workloads.map(w=>w.id===assigned.id?{...w,app:'User named group',edited:['app'] as const}:w)};
 const h=await createWizardReapply(p,f.estate,now),preview=await previewWizardReapply(p,f.estate,h);assert.equal(p.apps.length,1);assert.equal(preview.appIds.length,1);assert.equal(preview.plan.apps.find(a=>a.id===preview.appIds[0])?.name,'User named group');
 const out=applyWizardIntent(p,preview,h,preview.appIds,false,false);assert.deepEqual(out.appPlans?.find(a=>a.app===f.app.id),p.appPlans?.find(a=>a.app===f.app.id));assert.deepEqual(out.appPlans?.find(a=>a.app===preview.appIds[0])?.design?.answers,intent.answers);assert.equal(out.workloads.length,3);
});
test('partial existing app conflicts cannot overwrite unmarked targets even with replacement checked',async()=>{
 const f=await fixture(),assigned=f.blank[0]!,p={...f.plan,workloads:f.plan.workloads.map(w=>w.id===assigned.id?{...w,app:f.app.name}:w),appPlans:f.plan.appPlans!.map(ap=>({...ap,design:{...ap.design!,answers:{...ap.design!.answers,description:'Manual application answer'}}}))};
 const h=await createWizardReapply(p,f.estate,now),preview=await previewWizardReapply(p,f.estate,h);assert.throws(()=>applyWizardIntent(p,preview,h,preview.appIds,true,false),/unmarked servers.*shared design differs/);
});
test('blank, missing, malformed and incompatible scope stops before mutation; fresh fingerprints reject later edits',async()=>{
 const f=await fixture();await assert.rejects(createWizardReapply(f.plan,f.estate,now),/Assign at least one/);
 const p={...f.plan,workloads:f.plan.workloads.map(w=>w.id===f.blank[0]!.id?{...w,app:'Reviewed group'}:w)};
 const h=await createWizardReapply(p,f.estate,now);await assertWizardHandoffCurrent(h,p,f.estate,now+1);
 await assert.rejects(assertWizardHandoffCurrent(h,{...p,name:'Later edit'},f.estate,now+1),/project changed/);
 await assert.rejects(previewWizardReapply({...p,workloads:p.workloads.map(w=>w.id===f.blank[0]!.id?{...w,app:'Changed group'}:w)},f.estate,h),/scope changed/);
 for(const designOverrides of [{...p.designOverrides,[WIZARD_RECEIPT_KEY]:'{}'},{...p.designOverrides,[WIZARD_UNASSIGNED_SOURCES_KEY]:'{"v":1,"rows":[{"workload":"missing","sourceUid":"missing"}]}'}])await assert.rejects(createWizardReapply({...p,designOverrides},f.estate,now));
 await assert.rejects(createWizardReapply({...p,requirements:{...p.requirements,regions:{...p.requirements.regions,aws:{primary:'us-east-1'}}}},f.estate,now),/target region differs/);
});
test('successful narrow reapply never carries a previous Gov scope review forward',async()=>{
 const f=await fixture(),previous=(await govMgnFixture()).record,p={...f.plan,awsMigrationBoundary:previous,workloads:f.plan.workloads.map(w=>w.id===f.blank[0]!.id?{...w,app:'Explicit new group'}:w)};
 const h=await createWizardReapply(p,f.estate,now),preview=await previewWizardReapply(p,f.estate,h),out=applyWizardIntent(p,preview,h,preview.appIds,false,false);
 assert.ok(previous.review);assert.equal(out.awsMigrationBoundary?.review,undefined);assert.equal(out.awsMigrationBoundary?.account,previous.account);assert.equal(p.awsMigrationBoundary.review,previous.review);
});
