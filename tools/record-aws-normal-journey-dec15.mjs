// Record normal-entry-point evidence without closing broader integration coverage.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const file='docs/platform-delivery-reviews.json';
const reviews=JSON.parse(readFileSync(file,'utf8'));
const proof='.work/tmp/aws-real-journey-ogArCG/report.json';
const journey=JSON.parse(readFileSync(proof,'utf8'));
assert.equal(journey.zipSha256,'cc472b2f0c9979d1e1960367eb32dc81c168ee2dd8765093a61e79e722661560');
assert.equal(journey.stateWritesInjected,false);
assert.deepEqual(journey.pageErrors,[]);
assert.equal(journey.liveAwsCalls,0);
assert.ok(existsSync('.work/tmp/gui-terraform-validate-glI15R/report.json'));
const note='December 15 normal-entry-point core qualification: '+proof+' begins at homepage and real RVTools file input, preserves 39 supplied wizard answers and two distinct same-name VM identities across explicit Continue and two reloads, reaches real TCO quote/assignment controls and actual Reports project download. Canonical ZIP SHA256 '+journey.zipSha256+'. Exact three Terraform roots pass cached offline init/validate in gui-terraform-validate-glI15R/report.json; 32 shell and two Python files pass syntax-only checks in core-priced-final-syntax-dec15. Actual derived waves propagate to manifest/Terraform/Ansible; four pricing files preserve original reviewed assignment bytes. Zero page/generation errors, six visible warnings. Synthetic compute-only prices, no live AWS or generated migration execution; wider catalog, variants and operational acceptance remain open.';
for(const id of ['plan-procedures-code-report','waves-and-dependencies','inventory-to-sizing','region-and-platform-routing','onprem-destination-tco']){
 const progress=reviews.aws.integrationProgress[id];
 assert.ok(progress,id);
 assert.ok(!progress.normalEntryPointCoreEvidence,'Already recorded; do not replay.');
 progress.normalEntryPointCoreEvidence={date:'2026-12-15',proof,summary:note,broaderGateClosed:false};
 progress.updated='2026-12-15';
}
writeFileSync(file,JSON.stringify(reviews,null,2)+'\n');
console.log('Recorded genuine core evidence against five integration lanes; broader gates remain open.');
