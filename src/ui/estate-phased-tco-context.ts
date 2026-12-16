import {loadPlan} from '../multicloud/plan/store.ts';
import type {Plan} from '../multicloud/plan/types.ts';
import {readStoredInventoryFresh} from '../kit/estate-store.ts';
import {planModel,type PlanModel} from './multicloud/plan-model.ts';
import {wavePlanFor} from './multicloud/wave-model.ts';
import {waveViews} from '../multicloud/plan/governance/comms.ts';
import {parseInventoryAssignmentJson} from '../vmware/aws-assignment-json.ts';
import {inventoryAssignmentSnapshot} from '../vmware/aws-inventory-assignment.ts';
import {reconcileAwsWavePricing,wavePricingContextSignature} from '../vmware/aws-wave-pricing.ts';
import {rdmContext,buildRdmSnapshot,reconcileRdmLedger,parseRdmLedger} from '../vmware/aws-rdm-ledger.ts';
import type {PhasedTcoContext} from '../vmware/estate-phased-tco.ts';

export interface PhasedTcoSourceInputs {
 readonly baseline:PhasedTcoContext['baseline'];
 readonly sourceBuckets:PhasedTcoContext['sourceBuckets'];
 readonly sourceAssumptions:{readonly reviewed:boolean;readonly reference:string};
 readonly sourceProvenance?:string;
 readonly displayCurrency:{readonly code:string;readonly unitsPerUsd:string|null;readonly reference:string};
}
export interface PhasedTcoContextDependencies {
 readonly loadPlan:()=>Promise<Plan|null>;
 readonly readInventory:typeof readStoredInventoryFresh;
 readonly model:(plan:Plan)=>PlanModel;
}
const defaults:PhasedTcoContextDependencies={loadPlan,readInventory:readStoredInventoryFresh,model:planModel};
const serial=(value:unknown)=>JSON.stringify(value);
async function sha(value:string):Promise<string>{return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(v=>v.toString(16).padStart(2,'0')).join('');}
/** In-memory original assignment only. No Plan, inventory, rate or ledger writes. */
export function createEstatePhasedTcoContext(source:()=>PhasedTcoSourceInputs,dependencies:Partial<PhasedTcoContextDependencies>={}){
 const deps={...defaults,...dependencies};let original='',scope:'all'|'running'='all',revision=0,assignmentSha256='';
 const receipts=new WeakMap<object,{signature:string;revision:number;context:string;riPayload:string}>();
 const capture=async()=>{
  if(!original)throw Error('Attach the original reviewed AWS identity assignment first.');
  const version=revision,raw=original,selectedScope=scope,sourceAtStart=serial(source());
  const sourceInputs=JSON.parse(sourceAtStart) as PhasedTcoSourceInputs;
  if(!sourceInputs.displayCurrency.unitsPerUsd||!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(sourceInputs.displayCurrency.unitsPerUsd)||!Number.isFinite(Number(sourceInputs.displayCurrency.unitsPerUsd))||Number(sourceInputs.displayCurrency.unitsPerUsd)<=0)throw Error('Enter a valid current report exchange rate before phased calculation/export.');
  const plan=await deps.loadPlan();if(!plan)throw Error('Save a current migration plan before phased TCO reconciliation.');
  const planAtStart=serial(plan),model=deps.model(plan);if(model.failure)throw Error('Current migration plan cannot be evaluated: '+model.failure);
  const waves=waveViews(plan,wavePlanFor(plan,model.decision)),waveContext={plan,decision:model.decision,design:model.design,waves};
  const stored=await deps.readInventory();if(!stored)throw Error('Import current persisted inventory before phased TCO reconciliation.');
  const snapshot=inventoryAssignmentSnapshot(stored.inventory,selectedScope);
  // Reparse the actual original, never an uploaded reconciliation complete:true flag.
  const pricing=reconcileAwsWavePricing(parseInventoryAssignmentJson(raw),snapshot,waveContext);
  const rdmCtx=rdmContext(plan,model.decision,model.design),rdmSnapshot=buildRdmSnapshot(stored.inventory,rdmCtx),ledger=plan.sharedStorage?parseRdmLedger(plan.sharedStorage):undefined,rdm=reconcileRdmLedger(ledger,rdmSnapshot,rdmCtx);
  const rdmLedgerSignature=await sha(serial([rdmSnapshot,ledger??null]));
  const binding={assignmentSha256,scope:selectedScope,plan:planAtStart,waves:wavePricingContextSignature(waveContext),inventorySavedAt:stored.savedAt,inventorySnapshot:snapshot.signature,rdmLedgerSignature,source:sourceAtStart};
  const signature=await sha(serial(binding));
  const [currentPlan,currentInventory]=await Promise.all([deps.loadPlan(),deps.readInventory()]);
  if(version!==revision||raw!==original||serial(source())!==sourceAtStart||!currentPlan||serial(currentPlan)!==planAtStart)throw Error('Plan, assignment or source assumptions changed during phased reconciliation; review again.');
  if(!currentInventory||currentInventory.savedAt!==stored.savedAt||inventoryAssignmentSnapshot(currentInventory.inventory,selectedScope).signature!==snapshot.signature||buildRdmSnapshot(currentInventory.inventory,rdmCtx).signature!==rdmSnapshot.signature)throw Error('Inventory or shared-storage membership changed during phased reconciliation; review again.');
  const rdmIssues=[...rdm.report.issues,...rdm.report.rows.flatMap(r=>[...r.issues,...(!r.reviewCurrent?[r.id+': current shared-storage disposition review required']:[])])];
  const context:PhasedTcoContext={baseline:sourceInputs.baseline,sourceBuckets:sourceInputs.sourceBuckets,sourceAssumptions:sourceInputs.sourceAssumptions,displayCurrency:{...sourceInputs.displayCurrency,unitsPerUsd:sourceInputs.displayCurrency.unitsPerUsd},pricing:pricing.report,sourceSnapshotSignature:signature,rdmLedgerSignature,retainedRdmIds:rdm.report.rows.filter(r=>r.decision?.disposition==='retain-source').map(r=>r.id),waves:waves.map(w=>({wave:w.n,...(w.start?{start:w.start}:{}),...(w.end?{end:w.end}:{})})),rdmIssues};
  const captured={context,signature,pricing,rdm,plan,waves,assignmentSha256,scope:selectedScope,inventorySavedAt:stored.savedAt,originalAssignment:raw,assignmentSnapshot:snapshot,wavePricingContext:waveContext};
  receipts.set(captured,{signature,revision:version,context:serial(context),riPayload:serial([raw,snapshot,waveContext])});return captured;
 };
 return{
  async attachOriginal(raw:string,selectedScope:'all'|'running'){
   if(selectedScope!=='all'&&selectedScope!=='running')throw Error('Select the current source scope.');
   parseInventoryAssignmentJson(raw);const version=++revision;original=raw;scope=selectedScope;const nextSha256=await sha(raw);
   if(version!==revision)throw Error('Pricing attachment changed during loading; review again.');
   assignmentSha256=nextSha256;
   try{return await capture();}catch(error){if(version===revision){original='';assignmentSha256='';revision++;}throw error;}
  },
  clear(){original='';assignmentSha256='';revision++;},
  attached:()=>!!original,
  capture,
  async assertCurrent(value:Awaited<ReturnType<typeof capture>>){
   const receipt=receipts.get(value);if(!receipt||receipt.revision!==revision||serial(value.context)!==receipt.context||serial([value.originalAssignment,value.assignmentSnapshot,value.wavePricingContext])!==receipt.riPayload)throw Error('Phased evidence or assignment changed; revalidate before export.');
   const fresh=await capture();if(fresh.signature!==receipt.signature)throw Error('Current inventory, plan, waves, RDM ledger or source assumptions changed; phased export withheld.');
  },
 };
}
export type CapturedPhasedTcoContext=Awaited<ReturnType<ReturnType<typeof createEstatePhasedTcoContext>['capture']>>;
