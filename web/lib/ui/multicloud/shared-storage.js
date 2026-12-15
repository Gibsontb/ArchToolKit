import{el,append,clear,downloadFile}from'../dom.js';import{field,select}from'../components.js';import{fill,note,rowsTable}from'./pane-kit.js';                                               import{planModel}from'./plan-model.js';
import{readStoredInventoryFresh}from'../../kit/estate-store.js';import{zip}from'../../kit/archive.js';
import{RDM_SERVICES,rdmContext,buildRdmSnapshot,prepareRdmLedger,parseRdmLedger,reviewRdmDisposition,reconcileRdmLedger,                                     }from'../../vmware/aws-rdm-ledger.js';
                                                                                                                                            
                                                                                                                      
const signature=(value                     )=>JSON.stringify([rdmContext(value.plan,value.decision,value.design),value.plan.sharedStorage??null]);
/** Re-read persisted inventory now and again after archive generation. Never trust a page's inventory cache. */
export async function currentSharedStorageEvidence(context                                   ,readInventory                                =readStoredInventoryFresh){
 const start=context();if(!start)throw Error('A current decided AWS plan is required for shared-storage reconciliation.');const expected=signature(start);
 const check=()=>{const value=context();if(!value||signature(value)!==expected)throw Error('Plan, AWS target or shared-storage decisions changed; reconcile again before downloading.');return value;};
 const stored=await readInventory();check();
 if(!stored){if(start.plan.sharedStorage)throw Error('Import current inventory before reconciling the saved shared-storage ledger.');return{files:undefined,result:undefined,snapshot:undefined,inventorySavedAt:undefined,assertCurrent:async()=>{const latest=await readInventory();check();if(latest)throw Error('Current inventory appeared during generation; reconcile shared storage again.');}};}
 const ctx=rdmContext(start.plan,start.decision,start.design),snapshot=buildRdmSnapshot(stored.inventory,ctx);
 const ledger=start.plan.sharedStorage?parseRdmLedger(start.plan.sharedStorage):prepareRdmLedger(snapshot,ctx),result=reconcileRdmLedger(ledger,snapshot,ctx);
 const files                                       =snapshot.rows.length||snapshot.issues.length||start.plan.sharedStorage?{ledger:JSON.stringify(ledger,null,2)+'\n',json:result.json,csv:result.csv,markdown:result.markdown}:undefined;
 const assertCurrent=async()=>{const latest=await readInventory();const now=check();if(!latest||latest.savedAt!==stored.savedAt||buildRdmSnapshot(latest.inventory,rdmContext(now.plan,now.decision,now.design)).signature!==snapshot.signature)throw Error('Current shared-storage inventory changed during generation; reconcile and review again.');};
 return{files,result,snapshot,inventorySavedAt:stored.savedAt,assertCurrent};
}

export function sharedStorageEditor(ctx            ,onRefresh                          )            {
 const root=el('section',{class:'stack',attrs:{'data-control':'shared-storage-editor'}}),status=el('div',{attrs:{role:'status','data-control':'rdm-status'}}),summary=el('div'),rows=el('div',{class:'stack'}),pageLabel=el('span',{class:'small'});let page=0,revision=0;const dirty=new Set        ();
 const current=()                               =>{const plan=ctx.session.plan(),model=planModel(plan);return model.failure?undefined:{plan,decision:model.decision,design:model.design};};
 let loaded                                                                   ;
 const owner=el('input',{attrs:{type:'text',placeholder:'e.g. Storage owner','data-control':'rdm-owner-role'},style:{width:'14rem',maxWidth:'100%'}})                   ;
 const date=el('input',{attrs:{type:'date','data-control':'rdm-review-date'},style:{width:'10rem'}})                   ;date.value=new Date().toISOString().slice(0,10);
 const button=(text       ,control       ,run         )=>el('button',{class:'btn btn-small',text,attrs:{type:'button','data-control':control},on:{click:run}});
 const fail=(error        )=>{status.textContent='Shared storage: '+(error instanceof Error?error.message:String(error));};
 const refresh=async(discardDrafts=false)=>{if(discardDrafts)dirty.clear();const version=++revision;status.textContent='Reading current inventory and AWS target…';try{const value=await currentSharedStorageEvidence(current);if(version!==revision)return;loaded=value;if(dirty.size){summary.hidden=true;status.textContent='Unsaved row changes preserved. Save or review each edited row before exporting; Refresh discards unsaved fields.';return;}summary.hidden=false;render();status.textContent=value.result?'Current source attachments reconciled. Review states below are not migration approval.':'No current inventory is available for shared-storage reconciliation.';}catch(error){if(version===revision){loaded=undefined;if(!dirty.size)clear(rows);fail(error);}}};
 const save=(row             ,decision               )=>{const value=current();if(!value||!loaded?.snapshot)throw Error('Refresh current shared storage first.');const ledger=prepareRdmLedger(loaded.snapshot,rdmContext(value.plan,value.decision,value.design),value.plan.sharedStorage);const next=parseRdmLedger({...ledger,decisions:{...ledger.decisions,[row.id]:decision}});ctx.session.update(plan=>({...plan,sharedStorage:next}));};
 function render()     {
  clear(rows);if(!loaded?.result){fill(summary,note('Import inventory and choose AWS workloads before recording shared-storage exceptions.'));pageLabel.textContent='';return;}
  const report=loaded.result.report;page=Math.max(0,Math.min(page,Math.max(0,Math.ceil(report.rows.length/25)-1)));pageLabel.textContent=`${report.rows.length? page*25+1:0}–${Math.min((page+1)*25,report.rows.length)} of ${report.rows.length}`;
  fill(summary,note(`Scoped reported LUNs: ${report.counts.current} · reviewed: ${report.counts.reviewed} · review required: ${report.counts.reviewRequired} · unpriced: ${report.counts.unpriced} · unresolved: ${report.counts.unresolved} · historical: ${report.counts.historical}`),note(`Separate AWS target planning subtotal USD/month: ${report.monthlyUsd}; upfront: ${report.upfrontUsd}. No TCO costs are added and no MGN/shared-disk blocker is removed.`),...(report.issues.length?[note(report.issues.join(' '),'rdm-source-issues')]:[]));
  for(const row of report.rows.slice(page*25,(page+1)*25))renderRow(row);
 }
 function renderRow(row                                                      )     {
  const prior=row.decision,details=el('details',{attrs:{'data-rdm-id':row.id}});append(details,el('summary',{text:`${row.rawLunId??'Unidentified RDM'} · ${row.vcenter||'vCenter unknown'} · ${row.sourceCapacityGib??'unknown'} GiB · ${row.attachments.length} attachment(s) · ${row.status}`}));
  const form=el('div',{style:{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(12rem,1fr))',gap:'0.75rem',padding:'0.75rem 0'}});
  const input=(id       ,label       ,value       ,type='text')=>{const box=el('input',{attrs:{type,'data-rdm-field':id},style:{width:'12rem',maxWidth:'100%'}})                   ;box.value=value;append(form,field(label,box));return box;};
  const picker=(id       ,label       ,options                  ,value       )=>{const box=select([{value:'',label:'Select…'},...options.map(value=>({value,label:value}))],value);box.dataset.rdmField=id;box.style.maxWidth='14rem';append(form,field(label,box));return box;};
  const disposition=picker('disposition','Disposition',['unresolved','retain-source','separate-data-migration'],prior?.disposition??'unresolved');
  const rationale=input('rationale','Rationale',prior?.rationale??'');
  const service=picker('service','Separate AWS target service',RDM_SERVICES,prior?.target?.service??'');
  const value=current(),regions=value?rdmContext(value.plan,value.decision,value.design).awsRegions:[];
  const region=picker('region','Target region',[...new Set(regions)],prior?.target?.region??'');
  const capacity=input('capacity','Target capacity (GiB)',prior?.target?String(prior.target.capacityGib):'','number');capacity.min='0.000001';
  const basis=picker('capacity-basis','Capacity basis',['source-provisioned','owner-reviewed'],prior?.target?.capacityBasis??'');
  const retained=prior?.retainedSource;
  const design=input('design-reference','Design reference',prior?.target?.designReference??retained?.designReference??'');
  const runbook=input('runbook-reference','Migration / retained-source runbook',prior?.target?.migrationRunbookReference??retained?.runbookReference??'');
  const recovery=input('recovery-reference','Recovery evidence reference',prior?.target?.recoveryEvidenceReference??retained?.recoveryEvidenceReference??'');
  const priced=el('input',{attrs:{type:'checkbox','data-rdm-field':'priced'}})                   ;priced.checked=!!prior?.target?.cost;append(form,field('Record separate owner-estimate cost',priced));
  const monthly=input('monthly','Separate estimate USD / month',prior?.target?.cost?.monthly??'');
  const upfront=input('upfront','Separate estimate USD upfront',prior?.target?.cost?.upfront??'');
  const reference=input('cost-reference','Estimate / quote reference',prior?.target?.cost?.reference??'');
  const observed=input('cost-date','Estimate date',prior?.target?.cost?.observedOn??'','date');
  const markDirty=()=>{if(!dirty.has(row.id)){dirty.add(row.id);details.querySelector('summary') .textContent+=' · unsaved changes';}summary.hidden=true;status.textContent='Unsaved row changes. Save or review before exporting.';};form.addEventListener('input',markDirty);form.addEventListener('change',markDirty);
  const relevant=()=>{const separate=disposition.value==='separate-data-migration',references=separate||disposition.value==='retain-source';for(const box of[service,region,capacity,basis,priced])if(box.parentElement)box.parentElement.hidden=!separate;for(const box of[design,runbook,recovery])if(box.parentElement)box.parentElement.hidden=!references;for(const box of[monthly,upfront,reference,observed])if(box.parentElement)box.parentElement.hidden=!(separate&&priced.checked);};disposition.addEventListener('change',relevant);priced.addEventListener('change',relevant);relevant();
  const decision=()               =>{
   const selected=disposition.value                                 ;if(!['unresolved','retain-source','separate-data-migration'].includes(selected))throw Error('Choose a disposition.');
   const base={sourceFingerprint:row.fingerprint,disposition:selected,rationale:rationale.value};
   if(selected==='retain-source')return{...base,retainedSource:{designReference:design.value,runbookReference:runbook.value,recoveryEvidenceReference:recovery.value}};
   if(selected!=='separate-data-migration')return base;
   return{...base,target:{platform:'aws',service:service.value                               ,region:region.value,capacityGib:Number(capacity.value),capacityBasis:basis.value                                         ,designReference:design.value,migrationRunbookReference:runbook.value,recoveryEvidenceReference:recovery.value,...(priced.checked?{cost:{currency:'USD',monthly:monthly.value,upfront:upfront.value,reference:reference.value,observedOn:observed.value,basis:'owner-reviewed-estimate'}}:{})}};
  };
  const actions=el('div',{class:'btn-row'},button('Save unreviewed','rdm-save',()=>{try{save(row,decision());dirty.delete(row.id);void refresh();}catch(error){fail(error);}}),button('Review this disposition','rdm-review',()=>{void(async()=>{try{const fresh=await currentSharedStorageEvidence(current);if(!fresh.snapshot)throw Error('No current shared-storage source.');const currentRow=fresh.snapshot.rows.find(source=>source.id===row.id);if(!currentRow)throw Error('Source LUN no longer belongs to the current AWS scope. Refresh first.');const context=current() ;const reviewed=reviewRdmDisposition(currentRow,decision(),fresh.snapshot,rdmContext(context.plan,context.decision,context.design),owner.value,date.value);await fresh.assertCurrent();loaded=fresh;save(currentRow,reviewed);dirty.delete(row.id);await refresh();}catch(error){fail(error);}})();}));
  append(details,note('Source attachments are read-only; all current VM attachments bind review, including members outside the selected AWS plan.'),rowsTable(['VM','Source kind','Scoped source identity','Planned workload IDs','Raw mode / sharing'],row.attachments.map(a=>[a.vmName,a.sourceKind??'workload',a.sourceUid,a.workloadIds.join(', ')||'Outside current AWS selection',[a.rawMode,a.sharing,a.sharedBus].filter(Boolean).join(' / ')])),form,actions,note(row.issues.join(' ')||'No source-data issues reported.'));append(rows,details);
 }
 const exportEvidence=async()=>{try{if(dirty.size)throw Error('Save or review unsaved row fields before exporting.');const value=await currentSharedStorageEvidence(current);if(!value.files)throw Error('No current RDM evidence to export.');const files={'rdm-ledger.json':value.files.ledger,'rdm-reconciliation.json':value.files.json,'rdm-reconciliation.csv':value.files.csv,'rdm-reconciliation.md':value.files.markdown},bytes=await zip(files,new Date());await value.assertCurrent();downloadFile('shared-storage-evidence.zip',bytes,'application/zip');status.textContent='Downloaded current reconciliation, including any unresolved or unpriced states. No costs or migration permissions changed.';}catch(error){fail(error);}};
 const changePage=(step       )=>{if(dirty.size){fail(Error('Save edited rows before changing pages.'));return;}page+=step;render();};
 append(root,note('Record each scoped reported LUN once. These decisions are planning evidence; source TCO already includes RDM capacity, and MGN/shared-disk restrictions remain in force.'),el('div',{class:'btn-row'},button('Refresh current RDM inventory','rdm-refresh',()=>void refresh(true)),button('Download shared storage evidence','rdm-export',()=>void exportEvidence())),el('div',{class:'field-row'},field('Reviewing owner role',owner),field('Review date',date)),summary,el('div',{class:'btn-row'},button('Previous 25','rdm-page-prev',()=>changePage(-1)),pageLabel,button('Next 25','rdm-page-next',()=>changePage(1))),rows,status);
 onRefresh?.(()=>void refresh());void refresh();return root;
}
