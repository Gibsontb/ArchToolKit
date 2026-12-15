import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyPlan} from '../../multicloud/plan/store.ts';
import {emptyInventory} from '../../vmware/inventory.ts';
import type {StoredEstate} from '../../kit/estate-store.ts';
import {createWizardHandoff,parseWizardHandoff,assertWizardHandoffCurrent,previewWizardInventory,applyWizardIntent,WIZARD_HANDOFF_TTL,type WizardIntent} from './wizard-handoff.ts';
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
