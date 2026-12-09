import {parseUniqueJson} from '../core/strict-json.js';

/** Keep browser persistence small; the full per-VM record belongs in the exported file. */
export function inventoryAssignmentStorageSummary(evidence                                                                                                                                                                                        ){
 const c=evidence.coverage;
 return {mode:evidence.mode,scope:evidence.scope,coverage:{selected:c.selected,assigned:c.assigned,excluded:c.excluded,unresolved:c.unresolved,changed:c.changed,identityErrors:c.identityErrors,complete:c.complete,removedCount:c.removed.length},sourceRowsStored:false,storageChanged:false,capacitySuitabilityProven:false,sourceOperatingSystemLicensingInferred:false};
}

/** Recorded comparison context only; this never verifies live inventory or licenses. */
export function inventoryAssignmentReportMetadata(raw                 ,stale        )                                     {
 if(!raw)return {};
 const unavailable={inventoryTargetCoverage:'Recorded coverage unavailable; review current inventory assignments',inventoryTargetCoverageStale:true};
 try{
  if(raw.length>16*1024*1024)return unavailable;
  const evidence=parseUniqueJson(raw)                          ;
  if(!evidence||typeof evidence!=='object'||Array.isArray(evidence)||evidence.mode!=='ONE_SOURCE_VM_TO_ONE_EC2_INSTANCE'||!['all','running'].includes(String(evidence.scope)))return unavailable;
  const c=evidence.coverage                          ;
  if(!c||typeof c!=='object'||Array.isArray(c))return unavailable;
  for(const key of ['selected','assigned','excluded','unresolved','changed','identityErrors'])if(typeof c[key]!=='number'||!Number.isSafeInteger(c[key])||c[key]<0)return unavailable;
  if((c.assigned          )+(c.excluded          )+(c.unresolved          )!==c.selected||(c.changed          )>(c.unresolved          ))return unavailable;
  return {
   onPremInventoryScope:'Independent editable on-premises baseline; imported quantities initially cover the whole estate and target assignments can be a subset',
   inventoryTargetMode:'One selected source VM per EC2 instance; explicit exclusions',
   inventoryTargetScope:evidence.scope==='all'?'All selected workloads excluding templates and SRM placeholders':'Powered-on or unknown-power workloads excluding templates and SRM placeholders',
   inventoryTargetSelected:c.selected          ,inventoryTargetAssigned:c.assigned          ,
   inventoryTargetExcluded:c.excluded          ,inventoryTargetUnresolved:c.unresolved          ,
   inventoryTargetChanged:c.changed          ,inventoryTargetIdentityErrors:c.identityErrors          ,
   inventoryTargetCoverageStale:stale,
   inventoryTargetCoverage:stale?'Prior recorded mapping; re-review current inventory and target decisions':'Recorded reviewed mapping; no live inventory, sizing or licensing assurance',
   inventoryTargetStorage:'Separate storage and shared RDM sizing; exclusions do not automatically reduce storage',
  };
 }catch{return unavailable;}
}
