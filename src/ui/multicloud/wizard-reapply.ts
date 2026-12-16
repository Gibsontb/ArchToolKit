import{parseUniqueJson}from'../../core/strict-json.ts';
import type{Plan}from'../../multicloud/plan/types.ts';
import type{StoredEstate}from'../../kit/estate-store.ts';
import{ensureApps}from'../../multicloud/plan/intake/merge.ts';
import{inventoryOptions,workloadsFromInventory}from'../../multicloud/plan/intake/from-inventory.ts';
import{intakeSettings}from'./sources-model.ts';
import{WIZARD_UNASSIGNED_SOURCES_KEY,applyWizardHandoffPolicy}from'../../multicloud/plan/intake/wizard-handoff-policy.ts';
import{WIZARD_RECEIPT_KEY,WIZARD_HANDOFF_LIMIT,createWizardHandoff,storeWizardHandoff,wizardFingerprint,handoffPlatform,type WizardIntent,type WizardHandoff,type WizardInventoryPreview}from'./wizard-handoff.ts';
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
function fail(message:string):never{throw Error(message);}

/** Only the current persisted declaration; a consumed session ID is not reused. */
function receiptIntent(plan:Plan):WizardIntent{
 const raw=plan.designOverrides[WIZARD_RECEIPT_KEY];if(typeof raw!=='string')fail('There is no complete saved wizard receipt. Complete the existing wizard once before reviewing saved answers.');
 const r=parseUniqueJson(raw,{maxCharacters:WIZARD_HANDOFF_LIMIT,maxNodes:3000});
 const allowed=['kind','v','handoffId','appliedAt','name','description','source','target','requestedTarget','offering','region','mode','answers','appIds','policyFindings','reapply'];
 if(!object(r)||r.kind!=='archtoolkit.wizard-selection'||r.v!==1||Object.keys(r).some(k=>!allowed.includes(k))||!object(r.answers))fail('The saved wizard receipt is malformed. Reconcile it through the existing wizard; no answers were inferred.');
 for(const key of['name','description','source','target','offering','region','mode'])if(typeof r[key]!=='string')fail('The saved receipt lacks its complete initiative and target. Review the existing wizard; no project defaults were substituted.');
 if(!['vsphere','vcf'].includes(r.source as string))fail('Saved-answer reapply requires the existing VMware source scope.');
 const target=handoffPlatform(r.target as string);if(!target||plan.requirements.regions[target]?.primary!==r.region)fail('The saved wizard target region differs from the current shared project target. Reconcile that choice explicitly before reviewing saved answers.');
 return{mode:r.mode as WizardIntent['mode'],name:r.name as string,description:r.description as string,source:r.source as string,target:r.target as string,offering:r.offering as string,region:r.region as string,answers:r.answers as WizardIntent['answers']};
}

/** Linear lookup over existing marked source identities; no folder/name grouping or intake merge. */
function scope(plan:Plan,estate:StoredEstate):Omit<WizardInventoryPreview,'reapply'>&{rows:readonly{workload:string;sourceUid:string;app:string}[];fullyScopedAppIds:readonly string[]}{
 const raw=plan.designOverrides[WIZARD_UNASSIGNED_SOURCES_KEY];if(typeof raw!=='string')fail('No retained unassigned-source scope remains to review.');
 const marker=parseUniqueJson(raw,{maxCharacters:8*1024*1024,maxNodes:100000});
 if(!object(marker)||marker.v!==1||Object.keys(marker).sort().join(',')!=='rows,v'||!Array.isArray(marker.rows))fail('The retained source marker is malformed; no source was silently removed.');
 const current=new Map(plan.workloads.map(w=>[w.id,w])),seenIds=new Set<string>(),seenUids=new Set<string>(),planUidCounts=new Map<string,number>();
 for(const w of plan.workloads)if(w.sourceUid)planUidCounts.set(w.sourceUid,(planUidCounts.get(w.sourceUid)??0)+1);
 const inventoryUidCounts=new Map<string,number>();for(const w of workloadsFromInventory(estate.inventory,inventoryOptions(intakeSettings(plan))).workloads)if(w.sourceUid)inventoryUidCounts.set(w.sourceUid,(inventoryUidCounts.get(w.sourceUid)??0)+1);
 const marked:typeof plan.workloads[number][]=[],blank:{workload:string;sourceUid:string}[]=[];
 for(const value of marker.rows){
  if(!object(value)||Object.keys(value).sort().join(',')!=='sourceUid,workload'||typeof value.workload!=='string'||!value.workload||value.workload.length>1024||typeof value.sourceUid!=='string'||!value.sourceUid||value.sourceUid.length>2048||seenIds.has(value.workload)||seenUids.has(value.sourceUid))fail('Retained source identities are malformed or duplicated.');
  seenIds.add(value.workload);seenUids.add(value.sourceUid);const w=current.get(value.workload);
  if(!w||w.sourceUid!==value.sourceUid||planUidCounts.get(value.sourceUid)!==1||inventoryUidCounts.get(value.sourceUid)!==1)fail('A marked source no longer matches exactly one current plan and inventory identity. Reconcile Sources before reapplying answers.');
  if(!w.app.trim())blank.push({workload:w.id,sourceUid:value.sourceUid});else{if(w.app.trim().length>256)fail('Use a bounded explicit application name in Servers.');marked.push(w);}
 }
 if(!marked.length)fail('Assign at least one marked server to an application in Servers, then review saved wizard answers. Still-blank sources remain blocked.');
 // New app objects use only names explicitly assigned on these marked Servers rows, and exist only in the preview until Continue.
 const apps=ensureApps(plan.apps,marked,[]),byName=new Map<string,typeof apps[number]>();
 if(new Set(apps.map(a=>a.id)).size!==apps.length)fail('Application IDs conflict; no application was re-keyed.');
 for(const app of apps){const name=app.name.trim().toLowerCase();if(byName.has(name))fail('Application names are ambiguous; choose unique explicit names before reapplying answers.');byName.set(name,app);}
 const rows=marked.map(w=>({workload:w.id,sourceUid:w.sourceUid!,app:byName.get(w.app.trim().toLowerCase())!.id})).sort((a,b)=>a.workload.localeCompare(b.workload));
 const rowById=new Map(rows.map(row=>[row.workload,row])),appById=new Map(apps.map(a=>[a.id,a])),ids=new Set(rows.map(row=>row.app)),markedIds=new Set(rows.map(row=>row.workload));
 const candidate={...plan,apps,workloads:plan.workloads.map(w=>rowById.has(w.id)?{...w,app:appById.get(rowById.get(w.id)!.app)!.name}:w)};
 const outsideNames=new Set(candidate.workloads.filter(w=>!markedIds.has(w.id)).map(w=>w.app));
 for(const db of plan.databases)outsideNames.add(db.app);
 return{plan:candidate,appIds:[...ids],workloadIds:rows.map(row=>row.workload),unassignedSources:blank,rows,fullyScopedAppIds:[...ids].filter(id=>!outsideNames.has(appById.get(id)!.name))};
}

export async function createWizardReapply(plan:Plan,estate:StoredEstate,now=Date.now()):Promise<WizardHandoff>{
 const intent=receiptIntent(plan),preview=scope(plan,estate),mapped=applyWizardHandoffPolicy(plan,{answers:intent.answers,target:intent.target,offering:intent.offering,region:intent.region});
 if(await wizardFingerprint(mapped.plan.requirements)!==await wizardFingerprint(plan.requirements))fail('The saved wizard conflicts with current shared project requirements. Review those choices explicitly; no current region, security or key choice was overwritten.');
 const sourceScopeHash=await wizardFingerprint(preview.rows);
 return createWizardHandoff({...intent,reapply:{kind:'retained-source-reapply',v:1,sourceScopeHash}},plan,estate,now);
}
export async function storeWizardReapply(plan:Plan,estate:StoredEstate):Promise<string>{return storeWizardHandoff(await createWizardReapply(plan,estate));}
export async function previewWizardReapply(plan:Plan,estate:StoredEstate,value:WizardHandoff):Promise<WizardInventoryPreview>{
 if(!value.reapply)fail('This is not a retained-source review.');const preview=scope(plan,estate),sourceScopeHash=await wizardFingerprint(preview.rows);
 if(sourceScopeHash!==value.reapply.sourceScopeHash)fail('The marked source/application scope changed. Review the current assignments again.');
 return{plan:preview.plan,appIds:preview.appIds,workloadIds:preview.workloadIds,unassignedSources:preview.unassignedSources,reapply:{sourceScopeHash,sourceRows:preview.rows,fullyScopedAppIds:preview.fullyScopedAppIds}};
}
