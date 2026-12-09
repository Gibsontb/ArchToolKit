import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inventoryAssignmentReportMetadata as metadata,inventoryAssignmentStorageSummary} from './aws-inventory-assignment-report.ts';

const evidence={mode:'ONE_SOURCE_VM_TO_ONE_EC2_INSTANCE',scope:'running',coverage:{selected:3,assigned:2,excluded:1,unresolved:0,changed:0,identityErrors:0}};
test('TCO context preserves selected and excluded counts without claiming whole-estate savings coverage',()=>{
 const result=metadata(JSON.stringify(evidence),false);
 assert.equal(result.inventoryTargetAssigned,2);assert.equal(result.inventoryTargetExcluded,1);
 assert.match(String(result.onPremInventoryScope),/Independent editable on-premises baseline/);
 assert.match(String(result.inventoryTargetStorage),/do not automatically reduce storage/);
 assert.equal(result.inventoryTargetCoverageStale,false);
 assert.match(String(metadata(JSON.stringify(evidence),true).inventoryTargetCoverage),/Prior recorded mapping/);
});
test('missing or malformed recorded coverage cannot become a complete current mapping',()=>{
 assert.deepEqual(metadata(undefined,false),{});
 for(const raw of ['null','{bad}',JSON.stringify({...evidence,coverage:{...evidence.coverage,assigned:4}}),JSON.stringify({...evidence,coverage:{...evidence.coverage,excluded:-1}}),JSON.stringify({...evidence,scope:'all-estates'})]){
  const result=metadata(raw,false);assert.equal(result.inventoryTargetCoverageStale,true);assert.match(String(result.inventoryTargetCoverage),/unavailable/);
 }
});

test('large per-VM evidence is not copied into quota-limited TCO browser persistence',()=>{
 const value={...evidence,coverage:{...evidence.coverage,complete:true,removed:['historical-source']},sourceRows:Array.from({length:16794},(_,i)=>({uid:'source-'+i,fingerprint:'capacity'}))};
 const summary=inventoryAssignmentStorageSummary(value);
 assert.ok(JSON.stringify(summary).length<1024);
 assert.equal(summary.sourceRowsStored,false);assert.equal(summary.coverage.removedCount,1);
 assert.equal(metadata(JSON.stringify(summary),false).inventoryTargetAssigned,2);
});
