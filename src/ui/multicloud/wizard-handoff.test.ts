import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyPlan,planEnvelope,planFromEnvelope} from '../../multicloud/plan/store.ts';
import {emptyInventory} from '../../vmware/inventory.ts';
import type {StoredEstate} from '../../kit/estate-store.ts';
import {planModel} from './plan-model.ts';
import {createWizardHandoff,parseWizardHandoff,assertWizardHandoffCurrent,previewWizardInventory,applyWizardIntent,wizardRecovery,WIZARD_HANDOFF_TTL,WIZARD_RECEIPT_KEY,type WizardIntent} from './wizard-handoff.ts';
const now=Date.parse('2026-12-15T12:00:00Z');
function estate():StoredEstate{return{version:1,savedAt:'2026-12-15T11:00:00Z',origin:'Synthetic RVTools',findings:[],inventory:{...emptyInventory(),vms:[0,1].map(i=>({name:'same-name',vcenter:'vc-'+i,uuid:'instance-'+i,smbiosUuid:i?'22222222-3333-4444-5555-666666666666':'11111111-2222-3333-4444-555555555555',powerState:'poweredOn',vcpu:2,memoryGib:8,provisionedGib:10,guestOs:'Ubuntu Linux 22.04',folder:'/Apps/Payments',customAttributes:{Application:'Payments'}}))}};}
const intent:WizardIntent={mode:'migrate',name:'Payments AWS move',description:'Preserve this description',source:'vsphere',target:'aws',offering:'commercial',region:'us-west-2',answers:{initiativeType:'migration',workloadName:'Payments AWS move',description:'Preserve this description',migrationScope:'portfolio',architectureType:'web-api',migrationApproach:'rehost',teamSkills:['linux','iac'],dataSensitivity:'internal',securityBaseline:'standard',dataProtection:'in-transit-and-at-rest'}};
test('wizard handoff preserves typed answers and rejects expiry, changed project and changed source snapshots',async()=>{
 const p=emptyPlan(),e=estate(),h=await createWizardHandoff(intent,p,e,now);
 assert.deepEqual(parseWizardHandoff(JSON.stringify(h)),h);await assertWizardHandoffCurrent(h,p,e,now+100);
 await assert.rejects(assertWizardHandoffCurrent(h,p,e,now+WIZARD_HANDOFF_TTL+1),/expired/);
 await assert.rejects(assertWizardHandoffCurrent(h,{...p,name:'Other edit'},e,now),/project changed/);
 await assert.rejects(assertWizardHandoffCurrent(h,p,{...e,inventory:{...e.inventory,vms:[{...e.inventory.vms[0]!,memoryGib:16},e.inventory.vms[1]!]}},now),/inventory changed/);
 assert.throws(()=>parseWizardHandoff(JSON.stringify({...h,answers:{...h.answers,unknownFilePayload:'not allowed'}})),/Unknown wizard answer/);
 assert.throws(()=>parseWizardHandoff(JSON.stringify({...h,description:'x'.repeat(10000)})),/initiative fields/);
});
test('normal inventory preview and scoped intent retain two distinct same-name source identities and selected AWS design',async()=>{
 const p=emptyPlan(),e=estate(),h=await createWizardHandoff(intent,null,e,now),preview=previewWizardInventory(p,e);
 assert.equal(preview.plan.workloads.length,2);assert.equal(preview.appIds.length,1);
 const out=applyWizardIntent(p,preview,h,preview.appIds,false,true);
 assert.equal(out.name,intent.name);assert.equal(out.requirements.regions.aws?.primary,'us-west-2');
 assert.equal(new Set(out.workloads.map(w=>w.sourceUid)).size,2);assert.ok(out.workloads.every(w=>w.sourceUid));
 assert.equal(out.appPlans?.[0]?.platform,'aws');assert.deepEqual(out.appPlans?.[0]?.design?.answers.teamSkills,['linux','iac']);
 assert.equal(out.appPlans?.[0]?.design?.answers.description,intent.description);
 assert.equal(previewWizardInventory(out,e).plan.workloads.length,2,'Repeated mapping refreshes stable identities rather than adding rows');
});
test('saved project roundtrip retains every supplied wizard answer including non-secret secrets-model enum and raw receipt',async()=>{
 const p=emptyPlan(),e=estate(),answers={...intent.answers,secretsModel:'secrets-manager'},h=await createWizardHandoff({...intent,answers},null,e,now),preview=previewWizardInventory(p,e);
 const applied=applyWizardIntent(p,preview,h,preview.appIds,false,true),receipt=JSON.stringify({kind:'archtoolkit.wizard-selection',v:1,target:'aws',offering:h.offering,region:h.region,answers:h.answers,description:h.description});
 const before={...applied,designOverrides:{...applied.designOverrides,[WIZARD_RECEIPT_KEY]:receipt}};
 const reopened=planFromEnvelope(JSON.parse(JSON.stringify(planEnvelope(before))));
 if(!('ok'in reopened))throw Error(reopened.error);assert.ok('ok' in reopened);
 assert.deepEqual(reopened.ok.appPlans?.[0]?.design?.answers,answers);
 assert.equal(reopened.ok.designOverrides[WIZARD_RECEIPT_KEY],receipt);assert.equal(reopened.ok.requirements.regions.aws?.primary,'us-west-2');
 assert.deepEqual(reopened.ok.workloads.map(w=>w.sourceUid),before.workloads.map(w=>w.sourceUid));
});
test('declared recovery changes selected typed requirements and backup design while preserving narrower constraints',async()=>{
 const p=emptyPlan(),e=estate(),h=await createWizardHandoff({...intent,answers:{...intent.answers,criticality:'tier1',rto:'hour',rpo:'hour'}},null,e,now),preview=previewWizardInventory(p,e);
 const out=applyWizardIntent(p,preview,h,preview.appIds,false,true);
 assert.ok(out.apps.every(a=>a.criticality==='tier1'&&a.rto==='1h'&&a.rpo==='1h'));
 assert.ok(out.workloads.every(w=>w.criticality==='tier1'&&w.rto==='1h'&&w.rpo==='1h'));
 const model=planModel({...out,networks:{aws:{networks:[{id:'n',name:'n',role:'spoke',region:'us-west-2',env:'prod',state:'new',base:'10.20.0.0',prefix:16,ipv6:'no'}],subnets:[{id:'app-a',network:'n',name:'app-a',purpose:'app',zone:'us-west-2a',prefix:24,base:'10.20.1.0',ipv6:'no'},{id:'app-b',network:'n',name:'app-b',purpose:'app',zone:'us-west-2b',prefix:24,base:'10.20.2.0',ipv6:'no'}]}}});assert.equal(model.failure,undefined);
 const aws=model.design.platforms.find(d=>d.platform==='aws');assert.equal(aws?.compute.length,2);assert.ok(aws?.compute.every(c=>c.backupTier==='gold'));
 assert.equal(aws?.backup.tiers.find(t=>t.tier==='gold')?.frequency,'1h');
 const narrower={...preview.plan,workloads:preview.plan.workloads.map((w,i)=>i? w:{...w,criticality:'tier0' as const,rto:'15m' as const,rpo:'15m' as const,edited:['criticality','rto','rpo'] as const})};
 const protectedResult=applyWizardIntent(narrower,{...preview,plan:narrower},h,preview.appIds,false,false);
 assert.equal(protectedResult.workloads[0]?.criticality,'tier0');assert.equal(protectedResult.workloads[0]?.rto,'15m');assert.equal(protectedResult.workloads[0]?.rpo,'15m');
 const edited={...preview.plan,workloads:preview.plan.workloads.map(w=>({...w,edited:['rto'] as const}))};
 assert.throws(()=>applyWizardIntent(edited,{...preview,plan:edited},h,preview.appIds,false,false),/different saved choices/);
 assert.ok(applyWizardIntent(edited,{...preview,plan:edited},h,preview.appIds,true,false).workloads.every(w=>w.rto==='1h'));
 assert.throws(()=>wizardRecovery({rto:'unbounded'}),/No recovery default/);
 assert.deepEqual(wizardRecovery({rto:'mins',rpo:'zero',criticality:'tier0'}),{criticality:'tier0',rpo:'0',rto:'15m'});
});
test('selected scope preserves unrelated edited applications and refuses implicit replacement or shared-region changes',async()=>{
 const empty=emptyPlan(),e=estate(),preview=previewWizardInventory(empty,e),h=await createWizardHandoff(intent,null,e,now);
 const selected=preview.appIds[0]!,oldApp={...preview.plan.apps[0]!,id:'old-app',name:'Existing application',notes:'Keep owner edit'};
 const oldWorkload={...preview.plan.workloads[0]!,id:'old-workload',name:'old-vm',app:oldApp.name,source:'manual' as const,sourceUid:undefined,edited:['vcpu' as const],vcpu:12};
 const oldAp={app:oldApp.id,origin:'migrate' as const,status:'draft' as const,platform:'azure' as const,variants:{},answers:{},landingZone:'included' as const,design:{cloud:'azure' as const,answers:{description:'Keep saved answer'}}};
 const existing={...empty,apps:[oldApp],workloads:[oldWorkload],appPlans:[oldAp]};
 const merged=previewWizardInventory(existing,e),out=applyWizardIntent(existing,merged,h,[selected],false,false);
 assert.equal(out.name,empty.name);assert.deepEqual(out.apps.find(a=>a.id===oldApp.id),oldApp);assert.deepEqual(out.workloads.find(w=>w.id===oldWorkload.id),oldWorkload);assert.deepEqual(out.appPlans?.find(a=>a.app===oldApp.id),oldAp);
 const conflict={...preview.plan,appPlans:[{...oldAp,app:selected}]};
 assert.throws(()=>applyWizardIntent(conflict,preview,h,[selected],false,false),/different saved choices/);
 const otherAws={...existing,requirements:{...existing.requirements,regions:{aws:{primary:'us-east-1'}}},appPlans:[{...oldAp,platform:'aws' as const}]};
 assert.throws(()=>applyWizardIntent(otherAws,previewWizardInventory(otherAws,e),h,[selected],false,false),/shared platform region/);
 const two=previewWizardInventory(empty,{...e,inventory:{...e.inventory,vms:e.inventory.vms.map((vm,i)=>({...vm,customAttributes:{Application:i?'Separate app':'Payments'}}))}});
 const only=applyWizardIntent(empty,two,h,[two.appIds[0]!],false,true);assert.equal(only.apps.length,1);assert.equal(only.workloads.length,1,'Unselected new applications are not silently imported by scoped Continue');
});
test('unassigned sources are retained unchanged and markers survive unrelated scope but clear after explicit grouping and reapply',async()=>{
 const p=emptyPlan(),e=estate();const mixed={...e,inventory:{...e.inventory,vms:e.inventory.vms.map((v,i)=>i?{...v,folder:undefined,customAttributes:{Application:''}}:v)}};
 const h=await createWizardHandoff(intent,null,mixed,now),preview=previewWizardInventory(p,mixed),out=applyWizardIntent(p,preview,h,preview.appIds,false,true);
 assert.equal(out.workloads.length,2);const blank=out.workloads.find(w=>!w.app)!;assert.deepEqual(blank,preview.plan.workloads.find(w=>w.id===blank.id));
 const key='migration:setup:unassigned-source-workloads';assert.deepEqual(JSON.parse(out.designOverrides[key]!),{v:1,rows:[{workload:blank.id,sourceUid:blank.sourceUid}]});
 const subset={...mixed,inventory:{...mixed.inventory,vms:[mixed.inventory.vms[0]!]}};const subsetPreview=previewWizardInventory(out,subset),kept=applyWizardIntent(out,subsetPreview,h,subsetPreview.appIds,false,false);assert.equal(kept.designOverrides[key],out.designOverrides[key]);
 const assignedOutside={...out,workloads:out.workloads.map(w=>w.id===blank.id?{...w,app:out.apps[0]!.name,edited:['app'] as const}:w)};const outsidePreview=previewWizardInventory(assignedOutside,subset),outside=applyWizardIntent(assignedOutside,outsidePreview,h,outsidePreview.appIds,false,false);assert.equal(outside.designOverrides[key],out.designOverrides[key],'Selecting the same app in another source subset cannot clear an uncovered source review');
 const group={...out.apps[0]!,id:'a:manual-review-group',name:'Manual review group'};const grouped={...out,apps:[...out.apps,group],workloads:out.workloads.map(w=>w.id===blank.id?{...w,app:group.name,edited:['app'] as const}:w)};
 const nextPreview=previewWizardInventory(grouped,mixed);assert.ok(nextPreview.appIds.includes(group.id));const done=applyWizardIntent(grouped,nextPreview,h,nextPreview.appIds,false,false);assert.equal(done.designOverrides[key],undefined);assert.equal(done.workloads.find(w=>w.id===blank.id)?.app,group.name);assert.equal(done.appPlans?.find(a=>a.app===group.id)?.design?.answers.description,intent.description);assert.equal(done.workloads.length,2);
});

