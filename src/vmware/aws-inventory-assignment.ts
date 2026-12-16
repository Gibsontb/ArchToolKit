import{inventoryVmSourceUid,type Inventory,type InventoryVm}from'./inventory.ts';
import{isDestinationVm,type DestinationScope}from'./estate-cost.ts';
import{parseAwsComputeRateInput,type ComputeRateObservation}from'./aws-compute-rate-input.ts';
import{calculateAwsComputePortfolio,EC2_MIXED_OS_PORTFOLIO_SCOPE}from'./aws-compute-portfolio.ts';
import{INVENTORY_ASSIGNMENT_QUOTE_MAX_BYTES}from'./aws-assignment-json.ts';
export interface AssignmentSource{readonly uid:string;readonly fingerprint:string;readonly vm:InventoryVm}
export interface VmTargetDecision{readonly fingerprint:string;readonly action:'target'|'exclude';readonly platform?:string;readonly quoteId?:string;readonly hours?:string;readonly reason?:string}
export interface AssignmentSnapshot{readonly scope:DestinationScope;readonly rows:readonly AssignmentSource[];readonly errors:readonly string[];readonly signature:string}
export function inventoryAssignmentSnapshot(inventory:Inventory|undefined,scope:DestinationScope):AssignmentSnapshot{
 const rows:AssignmentSource[]=[],errors:string[]=[],seen=new Set<string>();
 for(const vm of inventory?.vms??[]){if(!isDestinationVm(vm,scope))continue;const uid=inventoryVmSourceUid(vm);if(!uid){errors.push('Missing stable UUID/MoRef for '+vm.name);continue;}if(seen.has(uid)){errors.push('Duplicate stable identity '+uid);continue;}seen.add(uid);
  const fingerprint=JSON.stringify([vm.vcpu,vm.memoryGib,vm.guestOs??'',vm.guestOsTools??'',Object.entries(vm.guestDetail??{}).sort(([a],[b])=>a.localeCompare(b)),vm.powerState,vm.provisionedGib,vm.usedGib??null,vm.totalDiskGib??null,vm.rdmGib??null,vm.disks??[]]);rows.push({uid,fingerprint,vm});
 }
 const signature=JSON.stringify([scope,rows.map(r=>[r.uid,r.fingerprint]).sort((a,b)=>a[0]!.localeCompare(b[0]!)),errors]);return{scope,rows,errors,signature};
}
export function assignmentCoverage(snapshot:AssignmentSnapshot,decisions:ReadonlyMap<string,VmTargetDecision>){
 let assigned=0,excluded=0,unresolved=0,changed=0;const current=new Set(snapshot.rows.map(r=>r.uid));
 for(const row of snapshot.rows){const d=decisions.get(row.uid);if(!d){unresolved++;continue;}if(d.fingerprint!==row.fingerprint){changed++;unresolved++;continue;}if(d.action==='target')assigned++;else if(d.action==='exclude'&&d.reason?.trim())excluded++;else unresolved++;}
 const removed=[...decisions.keys()].filter(uid=>!current.has(uid));return{selected:snapshot.rows.length,assigned,excluded,unresolved,changed,removed,identityErrors:snapshot.errors.length,complete:snapshot.rows.length>0&&!snapshot.errors.length&&!unresolved};
}
export function calculateInventoryAssignment(snapshot:AssignmentSnapshot,decisions:ReadonlyMap<string,VmTargetDecision>,quotes:readonly{id:string;report:unknown}[],reviewed:boolean){
 const coverage=assignmentCoverage(snapshot,decisions);if(!reviewed||!coverage.complete)throw Error('Review every selected VM once or record an exclusion; resolve changed/missing/duplicate identities first.');
 if(!coverage.assigned)throw Error('At least one selected VM needs an explicit target; no all-excluded compute price.');
 const quoteMap=new Map<string,unknown>();for(const row of quotes){if(quoteMap.has(row.id))throw Error('Duplicate quote ID.');quoteMap.set(row.id,row.report);}
 const groups=new Map<string,{id:string;platform:string;observationId:string;hours:string;instances:number}>(),used=new Set<string>(),parsed=new Map<string,ComputeRateObservation>();
 for(const row of snapshot.rows){const d=decisions.get(row.uid)!;if(d.action==='exclude')continue;if(d.platform!=='LINUX'&&d.platform!=='WINDOWS_LI')throw Error('Each target requires explicit supported OS/licensing.');const report=quoteMap.get(d.quoteId??'');if(!report)throw Error('The selected VM references a missing quote.');let quote=parsed.get(d.quoteId!);if(!quote){quote=parseAwsComputeRateInput(report);parsed.set(d.quoteId!,quote);}if(d.platform!==(quote.operatingSystem==='Windows'?'WINDOWS_LI':'LINUX'))throw Error('Target OS/licensing does not match the quote.');
  const key=JSON.stringify([d.platform,d.quoteId,d.hours]);let group=groups.get(key);if(!group){group={id:'mapped-'+(groups.size+1),platform:d.platform,observationId:d.quoteId!,hours:d.hours??'',instances:0};groups.set(key,group);}group.instances++;used.add(d.quoteId!);
 }
 const mapping={scope:EC2_MIXED_OS_PORTFOLIO_SCOPE,currency:'USD',mappingReviewed:true,observations:quotes.filter(q=>used.has(q.id)),groups:[...groups.values()]};const result=calculateAwsComputePortfolio(mapping);
 const evidence={mode:'ONE_SOURCE_VM_TO_ONE_EC2_INSTANCE',scope:snapshot.scope,snapshotSignature:snapshot.signature,coverage,sourceRows:snapshot.rows.map(row=>({uid:row.uid,name:row.vm.name,vcenter:row.vm.vcenter??'',fingerprint:row.fingerprint,decision:decisions.get(row.uid)})),removedDecisions:coverage.removed.map(uid=>({uid,decision:decisions.get(uid),status:'NOT_IN_CURRENT_SELECTED_SCOPE'})),storageChanged:false,capacitySuitabilityProven:false,sourceOperatingSystemLicensingInferred:false};
 return{mapping,result,evidence};
}

/** Restore current identities only; file provenance is not authentication or owner approval. */
export function restoreInventoryAssignment(value:unknown,snapshot:AssignmentSnapshot){
 type Obj=Record<string,unknown>;
 const object=(value:unknown):Obj=>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Assignment restore needs explicit JSON objects.');return value as Obj;};
 const input=object(value),e=object(input.inventoryAssignmentEvidence);
 if(snapshot.errors.length||!snapshot.rows.length||e.mode!=='ONE_SOURCE_VM_TO_ONE_EC2_INSTANCE'||e.scope!==snapshot.scope||e.snapshotSignature!==snapshot.signature)throw Error('Assignment file does not match the current stable identities, source capacities, guest OS and selected scope.');
 if(input.scope!==EC2_MIXED_OS_PORTFOLIO_SCOPE||input.currency!=='USD'||input.mappingReviewed!==true||e.storageChanged!==false||e.capacitySuitabilityProven!==false||e.sourceOperatingSystemLicensingInferred!==false)throw Error('Unsupported assignment scope or assurance claim.');
 if(!Array.isArray(e.sourceRows)||e.sourceRows.length!==snapshot.rows.length||e.sourceRows.length>100000||!Array.isArray(input.observations)||!input.observations.length||input.observations.length>256)throw Error('Assignment rows/quotes must exactly cover the bounded current scope.');
 const current=new Map(snapshot.rows.map(row=>[row.uid,row])),decisions=new Map<string,VmTargetDecision>();
 for(const value of e.sourceRows){const row=object(value);if(typeof row.uid!=='string'||decisions.has(row.uid))throw Error('Duplicate or missing stable source identity.');const source=current.get(row.uid);if(!source||row.fingerprint!==source.fingerprint)throw Error('Source identity or fingerprint changed; review current inventory instead of restoring by name.');const d=object(row.decision);if(d.fingerprint!==source.fingerprint)throw Error('Decision fingerprint does not match its source.');
  if(d.action==='exclude'){if(typeof d.reason!=='string'||!d.reason.trim()||d.reason.length>512||d.platform!==undefined||d.quoteId!==undefined||d.hours!==undefined)throw Error('Exclusions require an explicit bounded reason and no target fields.');decisions.set(row.uid,{fingerprint:source.fingerprint,action:'exclude',reason:d.reason});}
  else if(d.action==='target'){if((d.platform!=='LINUX'&&d.platform!=='WINDOWS_LI')||typeof d.quoteId!=='string'||typeof d.hours!=='string'||d.reason!==undefined)throw Error('Each restored target needs explicit supported OS, quote and hours.');decisions.set(row.uid,{fingerprint:source.fingerprint,action:'target',platform:d.platform,quoteId:d.quoteId,hours:d.hours});}
  else throw Error('Unknown or unresolved decision cannot be restored.');
 }
 let quoteBytes=0;
 const quotes=input.observations.map(value=>{const row=object(value);if(typeof row.id!=='string')throw Error('Missing quote ID.');quoteBytes+=new TextEncoder().encode(JSON.stringify(row.report)).length;if(quoteBytes>INVENTORY_ASSIGNMENT_QUOTE_MAX_BYTES)throw Error('Combined rate observations exceed16MiB.');return{id:row.id,report:row.report};});
 const restored=calculateInventoryAssignment(snapshot,decisions,quotes,true),original=calculateAwsComputePortfolio(input);
 const groups=(value:unknown)=>{const list=object(value).groups;if(!Array.isArray(list))throw Error('Missing portfolio groups.');return list.map(value=>{const row=object(value);return JSON.stringify([row.platform,row.observationId,row.instances,row.hours]);}).sort();};
 if(JSON.stringify(groups(input))!==JSON.stringify(groups(restored.mapping))||original.instanceCount!==restored.result.instanceCount||original.monthlyComputeUsd!==restored.result.monthlyComputeUsd)throw Error('Portable target groups/counts do not reconcile with one decision per source VM.');
 const coverage=object(e.coverage);for(const key of ['selected','assigned','excluded','unresolved','changed','identityErrors','complete'] as const)if(coverage[key]!==restored.evidence.coverage[key])throw Error('Recorded coverage does not reconcile with current source decisions.');
 return{decisions,quotes,calculation:restored,historicalRowsNotRestored:Array.isArray(e.removedDecisions)?e.removedDecisions.length:0};
}
