import {readFileSync,writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
import {addServicesFor} from '../src/cloud/add-service-catalog.ts';import {LOCAL_GATES} from './platform-delivery.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8')),file='docs/platform-delivery-reviews.json',reviews=read(file);
const proposal=read('.work/tmp/monitoring-expert-contracts-8TTCoI/full-offered-contract-proposal.json'),guided=read(proposal.proof.guided),gui=read(proposal.proof.actualGUI),branches=read(proposal.proof.additionalBranches);
assert.equal(proposal.services.length,2);assert.equal(guided.packages,38);assert.ok(guided.results.every(r=>r.builderFilesSourceExact));assert.deepEqual(gui.pageErrors,[]);assert.equal(gui.results.length,4);
for(const offered of proposal.services){
 const row=addServicesFor('aws').find(r=>r.id===offered.id),review=reviews.aws.services[offered.id];
 assert.equal(review.variantCoverage,'','Already recorded; do not replay.');assert.ok(!review.remainingWork?.length&&!reviews.aws.serviceProgress[offered.id]?.remainingWork?.length);
 for(const key of ['terraform','ansible','native'])assert.deepEqual(key==='native'?[...row.native]:row[key].map(b=>b.id),offered.offeredSurface[key]);
 assert.ok(review.variants.some(v=>v.id===offered.retainGuidedVariant));assert.equal(offered.newVariants.length,2);
 for(const variant of [...review.variants,...offered.newVariants])for(const gate of LOCAL_GATES)assert.ok(variant.evidence[gate]?.trim(),`${offered.id}:${gate}`);
 review.variants.push(...offered.newVariants);
 review.variantCoverage='December15 finite complete offered software surface: exactly the guided builder, raw provider resource and native registry resource enumerated in docs/aws-monitoring-contracts-dec15.json. All38 current guided artifacts retain byte-exact builder output; old implementation indexes have documented guide-link-only deltas. Four new actual expert GUI packages and additional provider/native branches cover the previously missing resource contracts. Wrong offered controls and explicit zero omission risks are corrected or rejected with an available native alternative. Arbitrary owner references/guest configuration, regional service compatibility, actual costs and live readiness require reviewed plans/change sets and operational acceptance; they are not claimed by local software qualification.';
}
writeFileSync(file,JSON.stringify(reviews,null,2)+'\n');writeFileSync('docs/aws-monitoring-contracts-dec15.json',JSON.stringify({...proposal,state:'ACCEPTED_FINITE_LOCAL_OFFERED_CONTRACTS',reviewRecordsChanged:true,liveOperations:false},null,2)+'\n');console.log('Accepted AppInsights and Internet Monitor offered contracts.');
