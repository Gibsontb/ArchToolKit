import {parseUniqueJson} from '../../core/strict-json.js';
import {allFields} from '../../multicloud/wizard/steps.js';
import {PLATFORM_VALUES,PLAN_MODE_OPTIONS,SOURCE_PLATFORM_OPTIONS} from '../../multicloud/plan/options.js';
import {EXIT_TARGETS} from '../../multicloud/plan/dcexit/vmware-exit.js';
                                                                           
                                                            
import {loadPlan} from '../../multicloud/plan/store.js';
import {readStoredInventoryFresh} from '../../kit/estate-store.js';
import {appPlanOf,defaultAppPlan,withAppPlan} from '../../multicloud/plan/apps/components.js';
import {setDesignCloud,withRoute} from '../../multicloud/plan/apps/design.js';
import {applyWizardRecovery,wizardRecoveryConflicts,                        } from '../../multicloud/plan/apps/wizard-recovery.js';
export {wizardRecovery} from '../../multicloud/plan/apps/wizard-recovery.js';
import {workloadsFromInventory,inventoryOptions} from '../../multicloud/plan/intake/from-inventory.js';
import {applyIntake,intakeSettings} from './sources-model.js';
import {WIZARD_UNASSIGNED_SOURCES_KEY} from '../../multicloud/plan/intake/wizard-handoff-policy.js';

export const WIZARD_HANDOFF_LIMIT=98304;
export const WIZARD_HANDOFF_TTL=30*60*1000;
export const WIZARD_RECEIPT_KEY='migration:setup:wizard-receipt';
const PREFIX='archtoolkit.wizard-handoff.';
                                                                             
                              
                                                                                                
                                                                                                        
                                                                                                          
 
                                                    
                                                                            
                                                                                                                      
 
function fail(message       )      {throw Error(message);}
const object=(v        )                            =>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=(v        ,max=512)            =>typeof v==='string'&&v.length<=max&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v);
function canonical(value        )        {return Array.isArray(value)?value.map(canonical):object(value)?Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)])):value;}
export async function wizardFingerprint(value        )                {const bytes=new TextEncoder().encode(JSON.stringify(canonical(value)));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');}
export const handoffPlatform=(target       )                   =>{const value=target==='vcf'?'vmware':target==='gcp'?'google':target;return PLATFORM_VALUES.find(p=>p===value);};

/** Only known visible wizard data, never arbitrary inputs, files or credentials. */
export function legacyWizardAnswers(root           )               {
 const out                                        ={};
 for(const field of allFields()){
  const node=root.querySelector('#'+field.id)                                                               ;
  if(field.control==='checkboxes'){
   const boxes=[...root.querySelectorAll                  ('input[type=checkbox][name="'+field.id+'"]')];
   if(boxes.length)out[field.id]=boxes.filter(box=>box.checked).map(box=>box.value);
  }else if(node&&node.type!=='file'&&node.type!=='password'){
   out[field.id]=node instanceof HTMLSelectElement&&node.multiple?[...node.selectedOptions].map(option=>option.value):node.value;
  }
 }
 // Hidden initiative-specific groups can retain values from an earlier selection.
 const initiative=out.initiativeType;
 for(const key of initiative==='migration'?['newServiceType','newServiceStage','existingChangeType','existingPainPoints','maintenanceFocus','maintenanceCadence']:[])delete out[key];
 return out;
}

export function parseWizardHandoff(raw       )              {
 const value=parseUniqueJson(raw,{maxCharacters:WIZARD_HANDOFF_LIMIT,maxNodes:3000});
 const keys=['kind','v','id','createdAt','expiresAt','planHash','inventoryHash','mode','name','description','source','target','offering','region','answers'];
 if(!object(value)||Object.keys(value).some(k=>!keys.includes(k)&&k!=='reapply')||keys.some(k=>!Object.hasOwn(value,k))||value.kind!=='archtoolkit.wizard-handoff'||value.v!==1)fail('The pending wizard handoff has an invalid version or shape. Return to the wizard; its stored intent has not been applied.');
 if(value.reapply!==undefined&&(!object(value.reapply)||Object.keys(value.reapply).sort().join(',')!=='kind,sourceScopeHash,v'||value.reapply.kind!=='retained-source-reapply'||value.reapply.v!==1||typeof value.reapply.sourceScopeHash!=='string'||!/^[a-f0-9]{64}$/.test(value.reapply.sourceScopeHash)))fail('Invalid retained-source wizard reapply scope.');
 if(typeof value.id!=='string'||!/^[a-f0-9-]{36}$/.test(value.id)||typeof value.createdAt!=='number'||!Number.isSafeInteger(value.createdAt)||typeof value.expiresAt!=='number'||value.expiresAt!==value.createdAt+WIZARD_HANDOFF_TTL)fail('Invalid wizard handoff identity or lifetime.');
 for(const key of ['planHash','inventoryHash'])if(value[key]!==null&&(typeof value[key]!=='string'||!/^[a-f0-9]{64}$/.test(value[key]          )))fail('Invalid wizard source fingerprint.');
 if(!PLAN_MODE_OPTIONS.some(o=>o.value===value.mode)||!text(value.name,256)||!value.name.trim()||!text(value.description,8192)||!text(value.offering,80)||!text(value.region,256))fail('The pending wizard initiative fields are invalid.');
 if(!text(value.source,80)||![...SOURCE_PLATFORM_OPTIONS.map(o=>o.value),...EXIT_TARGETS.map(t=>t.id)].includes(value.source)||!text(value.target,80)||!handoffPlatform(value.target))fail('This handoff has no supported domain source/target. No substitute cloud will be selected.');
 if(!object(value.answers))fail('Invalid wizard answers.');
 const fields=new Map(allFields().map(field=>[field.id,field]));
 for(const [key,answer]of Object.entries(value.answers)){
  const field=fields.get(key);if(!field)fail('Unknown wizard answer: '+key);
  if(Array.isArray(answer)){if(!['multiselect','checkboxes'].includes(field.control)&&!['teamSkills','iaCTools','envScope','f5Usage'].includes(key)||answer.length>64||answer.some(v=>!text(v,512)))fail('Invalid wizard selection: '+key);}
  else if(!text(answer,8192))fail('Invalid wizard text: '+key);
 }
 if(value.answers.initiativeType!=='migration'||value.answers.workloadName!==value.name||value.answers.description!==value.description)fail('The initiative and detailed wizard answers disagree.');
 return value                            ;
}

export async function createWizardHandoff(intent             ,plan          ,estate                  ,now=Date.now())                       {
 const value={...intent,kind:'archtoolkit.wizard-handoff'         ,v:1         ,id:crypto.randomUUID(),createdAt:now,expiresAt:now+WIZARD_HANDOFF_TTL,planHash:plan?await wizardFingerprint(plan):null,inventoryHash:estate?await wizardFingerprint({savedAt:estate.savedAt,inventory:estate.inventory}):null};
 const raw=JSON.stringify(value);if(new TextEncoder().encode(raw).length>WIZARD_HANDOFF_LIMIT)fail('The wizard handoff exceeds its bounded local allowance.');return parseWizardHandoff(raw);
}
export async function storeLegacyWizardHandoff(intent             )                {
 const [plan,estate]=await Promise.all([loadPlan(),readStoredInventoryFresh()]);
 const value=await createWizardHandoff(intent,plan,estate);return storeWizardHandoff(value);
}
export function storeWizardHandoff(value              )       {const checked=parseWizardHandoff(JSON.stringify(value));sessionStorage.setItem(PREFIX+checked.id,JSON.stringify(checked));return checked.id;}
export function pendingWizardHandoff(id       )              {
 if(!/^[a-f0-9-]{36}$/.test(id))fail('Invalid wizard handoff reference.');
 const raw=sessionStorage.getItem(PREFIX+id);if(!raw)fail('The pending wizard handoff is missing or already consumed. No answers or target were silently substituted. Return to the wizard.');
 const value=parseWizardHandoff(raw);if(value.id!==id)fail('Wizard handoff reference mismatch.');return value;
}
export function consumeWizardHandoff(id       )     {sessionStorage.removeItem(PREFIX+id);}
export async function assertWizardHandoffCurrent(value              ,stored          ,estate                  ,now=Date.now())              {
 if(now<value.createdAt-60000||now>value.expiresAt)fail('The pending wizard handoff expired. Its intent remains stored and unapplied; return to the wizard to refresh it.');
 if((stored?await wizardFingerprint(stored):null)!==value.planHash)fail('The saved project changed after the wizard handoff. Pending intent is preserved; review the current project and restart the wizard rather than overwrite edits.');
 if(value.inventoryHash!==null&&(!estate||await wizardFingerprint({savedAt:estate.savedAt,inventory:estate.inventory})!==value.inventoryHash))fail('The imported inventory changed after the wizard handoff. Its intent is preserved; refresh it against the current estate.');
}

                                                                                                                                                                                                                                                                                                                                                                                           
/** Same intake/merge as Sources, once; only the preview is built until Continue. */
export function previewWizardInventory(plan     ,estate             )                       {
 if(new Set(plan.apps.map(app=>app.id)).size!==plan.apps.length)fail('Existing applications share an ID. Reconcile the saved application identities before applying new wizard intent; no saved identity was re-keyed.');
 const settings=inventoryOptions(intakeSettings(plan));
 const intake=workloadsFromInventory(estate.inventory,plan.intake?settings:{includePoweredOff:settings.includePoweredOff});
 if(!intake.workloads.length)fail('No VMware workloads match the current source scope. Select/import the intended inventory before continuing.');
 const merged=applyIntake(plan,intake,'merge');
 if(merged.findings.some(f=>f.severity==='error'))fail('Source intake requires reconciliation: '+merged.findings.filter(f=>f.severity==='error').map(f=>f.message).join(' '));
 const sourceUids=new Set(intake.workloads.flatMap(w=>w.sourceUid?[w.sourceUid]:[])),sourceIds=new Set(intake.workloads.map(w=>w.id));
 const currentSource=(row                              )=>row.sourceUid?sourceUids.has(row.sourceUid):sourceIds.has(row.id);
 const currentWorkloads=merged.plan.workloads.filter(currentSource);
 const names=new Set([...currentWorkloads.map(w=>w.app),...merged.plan.databases.filter(currentSource).map(d=>d.app)].filter(Boolean));
 const unassigned=currentWorkloads.filter(w=>!w.app.trim());
 if(unassigned.some(w=>!w.sourceUid))fail('Unassigned source workloads require a stable source identity before handoff; review the inventory identifiers.');
 return{plan:{...merged.plan,designOverrides:{...merged.plan.designOverrides,'migration:setup:vmware-inventory':estate.savedAt}},appIds:merged.plan.apps.filter(app=>names.has(app.name)).map(app=>app.id),workloadIds:currentWorkloads.map(w=>w.id),unassignedSources:unassigned.map(w=>({workload:w.id,sourceUid:w.sourceUid }))};
}
export function wizardAppConflicts(plan     ,value              ,appId       ,scope                     )         {
 const ap=appPlanOf(plan,appId),cloud=handoffPlatform(value.target),out         =[];
 if(ap?.platform&&ap.platform!==cloud)out.push('chosen platform');
 for(const [key,answer]of Object.entries(value.answers)){const prior=ap?.design?.answers[key];if(prior!==undefined&&JSON.stringify(prior)!==JSON.stringify(answer))out.push(key);}
 out.push(...wizardRecoveryConflicts(plan,appId,value.answers,scope));
 return out;
}
export function applyWizardIntent(original     ,preview                       ,value              ,appIds                  ,replaceExisting        ,renameProject        )     {
 const target=handoffPlatform(value.target);if(!target)fail('The selected target has no domain implementation; no default was used.');
 const ids=new Set(appIds);if(!ids.size||ids.size!==appIds.length||appIds.some(id=>!preview.appIds.includes(id)))fail('Select the exact imported applications this initiative will change.');
 if(!!value.reapply!==!!preview.reapply||value.reapply&&value.reapply.sourceScopeHash!==preview.reapply?.sourceScopeHash)fail('The retained-source scope does not match this reviewed handoff.');
 const recoveryScope=preview.reapply?{workloadIds:new Set(preview.reapply.sourceRows.filter(row=>ids.has(row.app)).map(row=>row.workload)),applicationIds:new Set(preview.reapply.fullyScopedAppIds.filter(id=>ids.has(id))),inheritAppConstraints:true}:undefined;
 if(value.mode==='single'&&ids.size!==1)fail('A single-application initiative must select exactly one imported application.');
 if(preview.reapply)for(const id of appIds)if(!recoveryScope .applicationIds.has(id)){
  const ap=appPlanOf(original,id);if(!ap?.design||ap.platform!==target||Object.entries(value.answers).some(([key,answer])=>JSON.stringify(ap.design?.answers[key])!==JSON.stringify(answer)))fail('A selected existing application also contains unmarked servers and its shared design differs from the saved wizard. Preserve those choices: review its existing workspace or group the retained servers in a separate application before this narrow reapply.');
 }
 if(!replaceExisting&&appIds.some(id=>wizardAppConflicts(original,value,id,recoveryScope).length))fail('Selected applications already have different saved choices. Explicitly choose replacement or narrow the scope.');
 const priorRegion=original.requirements.regions[target]?.primary;
 if(value.region&&priorRegion&&priorRegion!==value.region&&(original.appPlans??[]).some(ap=>ap.platform===target&&!ids.has(ap.app)))fail('Changing this shared platform region would affect an unselected application. Include those applications or use a separate project.');
 const names=new Set(preview.plan.apps.filter(app=>ids.has(app.id)).map(app=>app.name));
 const retained=new Set(preview.unassignedSources.map(row=>row.workload));
 const retainedUids=new Set(preview.unassignedSources.map(row=>row.sourceUid));
 const scoped=                                                                                                      (old             ,fresh             ,isApp=false,unassigned=false)    =>{
  const before=new Set(old.map(row=>row.id)),incoming=new Map(fresh.map(row=>[row.id,row]));
  const included=(row  )=>isApp?ids.has(row.id):names.has(row.app??'')||unassigned&&!row.app?.trim()&&(retained.has(row.id)||!!row.sourceUid&&retainedUids.has(row.sourceUid));
  return[...old.map(row=>included(row)?incoming.get(row.id)??row:row),...fresh.filter(row=>!before.has(row.id)&&included(row))];
 };
 const workloads=scoped(original.workloads,preview.plan.workloads,false,true),databases=scoped(original.databases,preview.plan.databases,false,true),apps=scoped(original.apps,preview.plan.apps,true);
 let out     ={...preview.plan,workloads,databases,apps,edges:original.edges,...(renameProject?{name:value.name}:{}),...(!original.apps.length?{mode:value.mode}:{}),requirements:{...preview.plan.requirements,regions:{...preview.plan.requirements.regions,[target]:{...preview.plan.requirements.regions[target],primary:value.region}}}};
 const pending=new Map(preview.unassignedSources.map(row=>[row.workload,row])),covered=new Set(preview.workloadIds);
 const currentSources=new Map(out.workloads.map(w=>[w.id+'\u0000'+w.sourceUid,w])),currentIds=new Set(out.workloads.map(w=>w.id)),currentUids=new Set(out.workloads.map(w=>w.sourceUid));
 const previous=original.designOverrides[WIZARD_UNASSIGNED_SOURCES_KEY];
 if(previous!==undefined){
  const parsed=parseUniqueJson(previous,{maxCharacters:8*1024*1024,maxNodes:100000})                              ;
  if(!parsed||typeof parsed!=='object'||parsed.v!==1||Object.keys(parsed).sort().join(',')!=='rows,v'||!Array.isArray(parsed.rows))fail('The retained unassigned source scope requires reconciliation.');
  const seenIds=new Set        (),seenUids=new Set        ();
  for(const row of parsed.rows){
   if(!row||typeof row!=='object'||Object.keys(row).sort().join(',')!=='sourceUid,workload'||typeof row.workload!=='string'||!row.workload||row.workload.length>1024||typeof row.sourceUid!=='string'||!row.sourceUid||row.sourceUid.length>2048||seenIds.has(row.workload)||seenUids.has(row.sourceUid))fail('The retained unassigned source scope requires reconciliation.');
   seenIds.add(row.workload);seenUids.add(row.sourceUid);
   const current=currentSources.get(row.workload+'\u0000'+row.sourceUid);
   if(current?(!covered.has(current.id)||!names.has(current.app)):currentIds.has(row.workload)||currentUids.has(row.sourceUid))pending.set(row.workload,{workload:row.workload,sourceUid:row.sourceUid});
  }
 }
 const overrides={...out.designOverrides};delete overrides[WIZARD_UNASSIGNED_SOURCES_KEY];if(pending.size)overrides[WIZARD_UNASSIGNED_SOURCES_KEY]=JSON.stringify({v:1,rows:[...pending.values()]});out={...out,designOverrides:overrides};
 out=applyWizardRecovery(out,appIds,value.answers,recoveryScope);
 for(const id of appIds){
  if(recoveryScope&&!recoveryScope.applicationIds.has(id))continue;
  const app=out.apps.find(app=>app.id===id) ;const ap=appPlanOf(out,id)??defaultAppPlan(app);
  out=withAppPlan(out,{...ap,design:{cloud:target,answers:{...(ap.design?.answers??{}),...value.answers}}});
  const route=value.answers.migrationApproach;if(typeof route==='string'&&route)out=withRoute(out,id,route);
  out=setDesignCloud(out,id,target).plan;
 }
 if(preview.reapply&&out.awsMigrationBoundary?.review){const{review,...declaration}=out.awsMigrationBoundary;void review;out={...out,awsMigrationBoundary:declaration};}
 return out;
}


