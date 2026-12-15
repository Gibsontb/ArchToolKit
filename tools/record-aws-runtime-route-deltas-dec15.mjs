import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {AWS_RUNTIME_APIS} from '../src/cloud/aws-runtime-apis.ts';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const file='docs/platform-delivery-reviews.json',r=read(file);
const modelPath='.work/tmp/model-runtime-routes-yL4I9c/report.json',models=read(modelPath);
assert.deepEqual(models.pageErrors,[]);assert.equal(models.realAwsCalls,0);
const eksPath='.work/tmp/eks-auth-route-ZD22fz/report.json',eks=read(eksPath);
assert.deepEqual(eks.pageErrors,[]);assert.equal(eks.realAwsCalls,0);
for(const row of [...models.routes,{entry:eks.entry,parent:eks.destination,engine:eks.engine,blueprint:eks.blueprint}]){
 const runtime=AWS_RUNTIME_APIS[row.entry],review=r.aws.services[row.entry],progress=r.aws.serviceProgress[row.entry];
 assert.equal(runtime.setupService,row.parent);assert.equal(runtime.setupEngine,row.engine);assert.equal(runtime.setupBlueprint,row.blueprint);
 assert.ok(!progress.routeEvidence,'Already recorded; do not replay.');
 const proof=row.entry==='amazon-eks-auth'?eksPath:modelPath;
 const completed=`Exact actual GUI route to ${row.parent}/${row.blueprint} qualified in ${proof}; no independent resource creation, model invocation or credential API call was performed.`;
 progress.routeEvidence={date:'2026-12-15',proof,setupService:row.parent,blueprint:row.blueprint};
 progress.completedWork=[...(progress.completedWork??[]),completed];
 const obsolete=review.remainingWork[0];
 review.remainingWork=review.remainingWork.filter(x=>x!==obsolete);
 progress.remainingWork=progress.remainingWork.filter(x=>x!==obsolete);
 progress.evidence=String(progress.evidence??'').replace(/^undefined\s*/, '')+' '+completed;
 progress.state='navigation-qualified-runtime-contract-open';
 progress.updated='2026-12-15';
}
writeFileSync(file,JSON.stringify(r,null,2)+'\n');
console.log('Recorded three qualified navigation deltas; runtime coverage remains open.');
