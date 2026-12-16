import {el,append} from '../dom.js';
import {card,field,findingsList} from '../components.js';
import {button,buttonRow} from '../application-migration/kit.js';
import {fill,note,rowsTable} from './pane-kit.js';
                                                  
import {mountEstateBar} from '../estate-bar.js';
import {readStoredInventoryFresh} from '../../kit/estate-store.js';
                                                            
import {loadPlan} from '../../multicloud/plan/store.js';
import {allFields} from '../../multicloud/wizard/steps.js';
import {PLATFORM_LABELS} from '../../multicloud/plan/options.js';
import {applyWizardHandoffPolicy} from '../../multicloud/plan/intake/wizard-handoff-policy.js';
import{previewWizardReapply}from'./wizard-reapply.js';
import {
 pendingWizardHandoff,assertWizardHandoffCurrent,previewWizardInventory,wizardFingerprint,
 applyWizardIntent,wizardAppConflicts,handoffPlatform,consumeWizardHandoff,WIZARD_RECEIPT_KEY,
                                                
} from './wizard-handoff.js';

/** One pending intent review, not another wizard. Existing project changes only on Continue. */
export async function mountWizardHandoffReview(root            ,ctx            ,id       )              {
 const status=el('div',{attrs:{role:'status','data-control':'wizard-handoff-status'}}),summary=el('div'),scope=el('div'),policy=el('div'),estateSlot=el('div');
 const replace=el('input',{attrs:{type:'checkbox','data-control':'wizard-handoff-replace'}});
 const rename=el('input',{attrs:{type:'checkbox','data-control':'wizard-handoff-rename'}});
 let value                        ,preview                                 ,estate                  =null,sessionHash='',reviewInventoryHash='',busy=false,revision=0;
 const selected=new Set        ();
 const resume=el('a',{class:'btn',text:'Return to the wizard with these answers',attrs:{href:'../cloud-decision-logic-kit/multi-cloud-decision-matrix.html?resume-handoff='+encodeURIComponent(id)}});
 const proceed=button('Apply wizard intent and continue to source inventory',()=>void apply(),{primary:true,control:'wizard-handoff-continue',disabled:true});
 const labels=new Map(allFields().map(f=>[f.id,f.label]));
 const fail=(error        )=>{proceed.disabled=true;status.textContent=error instanceof Error?error.message:String(error);};
 append(root,card('Review migration wizard handoff',
  note('Apply the pending initiative only to the selected imported applications. Unselected applications and their saved design choices remain unchanged. Recognized criticality and recovery choices update typed requirements; existing stricter recovery constraints are retained.'),summary,
  estateSlot,scope,field('Replace conflicting saved design choices in the selected applications',replace),
  field('Use this initiative name for the project',rename),policy,buttonRow(proceed,resume),status));
 root.setAttribute('data-control','wizard-handoff-review');
 const selectionChanged=()=>{revision++;};replace.addEventListener('change',selectionChanged);rename.addEventListener('change',selectionChanged);
 async function review(currentEstate                  ){
  const version=++revision;proceed.disabled=true;preview=undefined;selected.clear();fill(scope);fill(policy);
  if(!value)return;
  const stored=await loadPlan();if(version!==revision)return;
  await assertWizardHandoffCurrent(value,stored,currentEstate);if(version!==revision)return;
  if(!currentEstate){status.textContent='Import the intended RVTools snapshot here. The pending wizard answers are preserved; no empty project was generated.';return;}
  const source=value.source==='vcf'?'vsphere':value.source;if(source!=='vsphere')throw Error('This bridge requires the selected VMware source. No alternative source was silently substituted.');
  const current=ctx.session.plan();const initialHash=await wizardFingerprint(current);if(version!==revision)return;
  const candidate=value.reapply?await previewWizardReapply(current,currentEstate,value):previewWizardInventory(current,currentEstate);
  const snapshot=await wizardFingerprint({savedAt:currentEstate.savedAt,inventory:currentEstate.inventory});if(version!==revision)return;
  preview=candidate;estate=currentEstate;sessionHash=initialHash;reviewInventoryHash=snapshot;
  const title=el('h3',{text:'Imported application scope'}),items=el('div',{class:'stack'}),appById=new Map(candidate.plan.apps.map(app=>[app.id,app]));
  const recoveryScope=candidate.reapply?{workloadIds:new Set(candidate.reapply.sourceRows.map(row=>row.workload)),applicationIds:new Set(candidate.reapply.fullyScopedAppIds),inheritAppConstraints:true}:undefined;
  for(const appId of candidate.appIds){
   const app=appById.get(appId) ;
   const conflicts=wizardAppConflicts(current,value,appId,recoveryScope),box=el('input',{attrs:{type:'checkbox','data-app-id':appId}});
   box.checked=!conflicts.length;if(box.checked)selected.add(appId);
   box.addEventListener('change',()=>{if(box.checked)selected.add(appId);else selected.delete(appId);selectionChanged();});
   append(items,el('label',{},box,' '+app.name+(conflicts.length?' — existing choices: '+conflicts.join(', '):'')));
  }
  fill(scope,title,note(candidate.workloadIds.length+' source workloads · '+candidate.appIds.length+' applications. Source identities and edited intake fields are retained by the existing merge.'),items);
  if(candidate.reapply){const workloadById=new Map(candidate.plan.workloads.map(w=>[w.id,w]));append(scope,note('Only the marked, now-assigned source rows below are in this review. Unmarked servers and their recovery settings remain unchanged. Existing applications containing other servers keep their shared saved design; conflicting shared choices require separate workspace or grouping review.'),rowsTable(['Source workload','Stable source UID','Explicit application'],candidate.reapply.sourceRows.map(row=>[workloadById.get(row.workload)?.name??row.workload,row.sourceUid,appById.get(row.app)?.name??row.app])));}
  if(candidate.unassignedSources.length)append(scope,note(candidate.unassignedSources.length+' unassigned source workloads will also be retained unchanged. They have no imported application assignment; selected application answers will not be applied to them. Assign and review them before executable export.'));
  const target=handoffPlatform(value.target) ;
  const mapped=applyWizardHandoffPolicy(candidate.plan,{answers:value.answers,target,offering:value.offering,region:value.region});
  fill(policy,findingsList(mapped.findings));
  status.textContent=mapped.findings.some(f=>f.severity==='error')?'Declarations are preserved. These findings will block executable exports until the handoff is reconciled.':'Review the scope, then Continue to apply these answers. No cloud action will run.';
  proceed.disabled=false;
 }
 async function apply(){
  if(busy||!value||!preview||!estate)return;busy=true;proceed.disabled=true;
  const version=revision,baseline=value,chosen=[...selected],replaceChoices=replace.checked,useName=rename.checked;
  try{
   const [stored,fresh]=await Promise.all([loadPlan(),readStoredInventoryFresh()]);
   await assertWizardHandoffCurrent(baseline,stored,fresh);
   if(version!==revision||!fresh||await wizardFingerprint({savedAt:fresh.savedAt,inventory:fresh.inventory})!==reviewInventoryHash||await wizardFingerprint(ctx.session.plan())!==sessionHash)throw Error('The source, project or reviewed scope changed. Pending intent remains unapplied; review it again.');
   const next=applyWizardIntent(ctx.session.plan(),preview,baseline,chosen,replaceChoices,useName),target=handoffPlatform(baseline.target) ;
   const mapped=applyWizardHandoffPolicy(next,{answers:baseline.answers,target,offering:baseline.offering,region:baseline.region});
   const receipt={kind:'archtoolkit.wizard-selection',v:1,handoffId:baseline.id,appliedAt:new Date().toISOString(),name:baseline.name,description:baseline.description,source:baseline.source,target,requestedTarget:baseline.target,offering:baseline.offering,region:baseline.region,mode:baseline.mode,answers:baseline.answers,appIds:chosen,policyFindings:mapped.findings,...(baseline.reapply?{reapply:baseline.reapply}:{})};
   const applied={...mapped.plan,designOverrides:{...mapped.plan.designOverrides,[WIZARD_RECEIPT_KEY]:JSON.stringify(receipt)}};
   ctx.session.update(()=>applied);
   const saved=await ctx.session.save();if(saved!=='saved')throw Error('The project could not be saved without conflict. Pending intent is preserved; resolve the project conflict before continuing.');
   consumeWizardHandoff(baseline.id);
   ctx.go(ctx.page==='application-migration'?'sources':'source-inventory');
  }catch(error){fail(error);}finally{busy=false;}
 }
 try{
  value=pendingWizardHandoff(id);
  rename.checked=!ctx.session.plan().apps.length&&!ctx.session.plan().workloads.length;
  const target=handoffPlatform(value.target) ;
  fill(summary,rowsTable(['Setting','Pending selection'],[['Initiative',value.name],['Description',value.description||''],['Source',value.source],['Destination',PLATFORM_LABELS[target]+' / '+value.offering],['Region / site',value.region||'Unresolved']]),
   el('details',{},el('summary',{text:'Detailed wizard answers'}),rowsTable(['Question','Answer'],Object.entries(value.answers).map(([key,answer])=>[labels.get(key)??key,Array.isArray(answer)?answer.join(', '):String(answer)]))));
  await mountEstateBar(estateSlot,{purpose:'the exact source snapshot for this pending initiative',singleSnapshot:true,onEstate:e=>{void review(e).catch(fail);}});
 }catch(error){fail(error);}
}
