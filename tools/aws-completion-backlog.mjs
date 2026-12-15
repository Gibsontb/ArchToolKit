/** Reconcile the fixed AWS scope, actual catalog wiring and completion evidence.
 * This is a work queue, not an availability claim, new scope or completion shortcut.
 */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {addServicesFor} from '../src/cloud/add-service-catalog.ts';
import {snapshot,deliveryStatus,remainingRequirements} from './platform-delivery.mjs';
import {ROOT} from './work.mjs';
import{aliasNextAction}from'./aws-alias-next-action.mjs';

const read=path=>JSON.parse(readFileSync(resolve(ROOT,path),'utf8'));
const scope=read('docs/platform-delivery-scope.json').platforms.find(p=>p.platform==='aws');
const reviews=read('docs/platform-delivery-reviews.json').aws;
const catalog=addServicesFor('aws'),current=snapshot('aws',catalog),status=deliveryStatus(scope,current,reviews);
assert.deepEqual(status.scopeErrors,[],'Resolve scope errors without replacing the frozen scope');
const byId=new Map(catalog.map(row=>[row.id,row]));
const statusById=new Map(status.services.map(item=>[item.id,item]));
const dedicatedIds=new Set(catalog.flatMap(row=>row.terraform.filter(b=>b.id.startsWith('aws_service_')).map(b=>b.id)));

function wiring(row){
 if(row.availability?.status==='retired')return'retired';
 if(row.terraform.some(b=>b.id.startsWith('aws_service_')))return'dedicated-workflow';
 if(row.terraform.length||row.ansible.length)return'existing-resource-forms';
 if(row.native.length)return'native-resource-forms';
 if(row.runtimeApi)return'runtime-route';
 if(row.entryGuidance)return'reference-route';
 return'unwired';
}
function action(item,row){
 if(item.state==='locally-verified')return'closed-local-review';
 const alias=aliasNextAction(row,byId.get(row.setupAliasOf),statusById.get(row.setupAliasOf)?.state==='locally-verified',item.disposition);if(alias)return alias.action;
 if(item.open.length===1&&item.open[0]==='variant-coverage-review')return'reconcile-recorded-variant-coverage';
 const kind=wiring(row);
 if(kind==='dedicated-workflow')return item.disposition==='unreviewed'?'qualify-existing-workflow':'finish-reviewed-workflow-variants';
 if(kind==='existing-resource-forms'||kind==='native-resource-forms')return'qualify-and-complete-existing-resource-forms';
 if(kind==='runtime-route')return'qualify-runtime-workflow';
 if(kind==='reference-route')return'qualify-reference-route';
 if(kind==='retired')return'qualify-lifecycle-export-block';
 return'review-and-implement-unwired-entry';
}
const domainOrder=[
 ['compute',/ec2|compute|autoscaling|fargate|elastic-container|kubernetes|eks|ecs|batch|lightsail/],
 ['network',/vpc|virtual-private|network|route-53|route53|load-balanc|cloudfront|api-gateway|apigateway|direct-connect|global-accelerator/],
 ['storage',/storage|s3|glacier|elastic-block|elastic-file|fsx|backup|datasync/],
 ['database',/rds|relational-database|dynamo|aurora|sql|neptune|documentdb|memorydb|elasticache|keyspaces/],
 ['identity-security',/identity|iam|cognito|directory|kms|key-management|security|guardduty|inspector|macie|certificate|waf|shield|secrets|artifact|control-tower/],
 ['cost-governance',/pricing|price-list|cost|billing|budget|license|account|quota|support|advisor|tagging|resource-explorer/],
 ['migration-operations',/migration|transform|application-discovery|systems-manager|cloudwatch|cloudtrail|recovery|arc-|service-catalog|config/],
];
function domain(id){return domainOrder.find(([,pattern])=>pattern.test(id))?.[0]??'other-catalog-services';}
const records=status.services.map(item=>{
 const row=byId.get(item.id);assert.ok(row,item.id);
 const review=reviews.services?.[item.id];
 return {id:item.id,name:item.name,domain:domain(item.id),action:action(item,row),wiring:wiring(row),reviewDisposition:item.disposition,state:item.state,
  canonical:row.setupAliasOf??null,availability:row.availability?.status??null,
  dedicatedBuilds:row.terraform.filter(b=>b.id.startsWith('aws_service_')).map(b=>b.id),otherTerraformForms:row.terraform.filter(b=>!b.id.startsWith('aws_service_')).length,ansibleForms:row.ansible.length,nativeForms:row.native.length,
  reviewedVariants:(review?.variants??[]).map(v=>({id:v.id,missingEvidence:item.open.filter(key=>key.startsWith(v.id+':')).map(key=>key.slice(v.id.length+1))})),
  openGates:item.open,rationale:review?.rationale??null,effortEstimate:null,estimateStatus:'not-estimated-from-entry-counts'};
});
assert.equal(new Set(records.map(r=>r.id)).size,scope.services.length);
const groups={};for(const row of records){groups[row.action]??={count:0,ids:[]};groups[row.action].count++;groups[row.action].ids.push(row.id);}
assert.equal(Object.values(groups).reduce((n,g)=>n+g.count,0),scope.services.length);

// Detect source implementations absent from dropdown wiring. These are review candidates;
// a legacy/exported object must not be wired automatically or deleted as dead code.
const sourceCandidates=[],consumedImplementations=[];
// The established Access Analyzer form deliberately wraps this shared implementation.
// Do not turn its internal ID into a duplicate dropdown option.
const implementationWrappers=new Map([['aws_service_accessanalyzer','aws_service_access_analyzer']]);
function inspect(value,name,path){
 if(Array.isArray(value)){for(const item of value)inspect(item,name,path);return;}
 if(value&&typeof value==='object'&&typeof value.id==='string'&&value.id.startsWith('aws_service_')&&typeof value.build==='function'&&!dedicatedIds.has(value.id)){
  const wrapper=implementationWrappers.get(value.id);
  if(wrapper&&dedicatedIds.has(wrapper))consumedImplementations.push({id:value.id,export:name,file:path,consumedBy:wrapper,reason:'Shared implementation called by the established public form; do not add a duplicate setup option.'});
  else sourceCandidates.push({id:value.id,export:name,file:path,action:'review-source-not-currently-wired'});
 }
}
for(const file of readdirSync(resolve(ROOT,'src/cloud')).filter(name=>/^aws-.*-services?\.ts$/.test(name))){
 const path='src/cloud/'+file,module=await import(pathToFileURL(resolve(ROOT,path)).href);
 for(const [name,value]of Object.entries(module))inspect(value,name,path);
}
const orphaned=[...new Map(sourceCandidates.map(item=>[item.id,item])).values()];
const report={schemaVersion:1,meaning:'Fixed-scope AWS work queue. Open review does not mean absent implementation; wiring does not mean feature completion. Counts cannot support a calendar ETA. No scope removal, new availability determination, live deployment or authorization is performed.',
 scopeEntries:scope.services.length,counts:status.counts,actionGroups:groups,sourceImplementationsToReview:orphaned,integrationGates:status.integration,
 completionCriteria:['Every frozen catalog entry has a reviewed applicable disposition.','Every deployable/runtime service has an explicit relevant variant list and all required local evidence.','Explicit remaining requirements in either review or progress records must be resolved; coverage prose cannot override them.','Aliases inherit only their actual canonical implementation and remain open while it is open.','All eight integration gates have specific evidence and no explicit unfinished requirements.','The platform-delivery check passes without narrowing the frozen scope.'],
 sourceImplementationsConsumedByWrappers:consumedImplementations,records};
writeFileSync(resolve(ROOT,'docs/aws-completion-backlog.json'),JSON.stringify(report,null,2)+'\n');
// A bounded execution list: already-wired code is not a new implementation job,
// and aliases must not trigger duplicate implementations or repeated validation.
const queue=records.filter(row=>row.state!=='locally-verified').map(row=>{
 const service=byId.get(row.id),review=reviews.services?.[row.id],progress=reviews.serviceProgress?.[row.id];
 const remaining=remainingRequirements(review?.remainingWork,progress?.remainingWork);
 const coverageOnly=row.openGates.length===1&&row.openGates[0]==='variant-coverage-review';
 const alias=aliasNextAction(service,byId.get(service.setupAliasOf),statusById.get(service.setupAliasOf)?.state==='locally-verified',row.reviewDisposition);
 const primary=alias?.work??(coverageOnly?'reconcile-recorded-variant-coverage':row.wiring==='unwired'?'resolve-applicability-and-implementation':row.openGates.includes('variant-coverage-review')?'finish-explicit-variant-requirements':'complete-open-evidence');
 return {id:row.id,name:row.name,domain:row.domain,work:primary,
  dependsOn:alias?.dependsOn??[],
  ...(alias?{uncoveredInterfaces:alias.uncoveredInterfaces,nextAction:alias.nextAction}:{}),
  existing:{terraform:service.terraform.map(b=>b.id),ansible:service.ansible.map(b=>b.id),native:[...service.native],runtime:service.runtimeApi??null,featureRoutes:service.entryGuidance?.setups??(service.entryGuidance?.setup?[service.entryGuidance.setup]:[])},
  acceptance:row.openGates,
  requirements:remaining.items,
  requirementsStatus:remaining.invalid?'invalid-requirements-record':remaining.items.length?'explicit-open-requirements':alias?.requirementsStatus??(coverageOnly?'reconcile-current-coverage-contract':'requirements-must-be-reconciled-before-more-variants'),
  progress:progress??null,
  evidenceAlreadyRecorded:row.reviewedVariants,
 };
});
assert.equal(queue.length,status.counts.open);
assert.ok(queue.every(item=>item.dependsOn.every(id=>records.some(row=>row.id===id))));
const execution={scopeEntries:scope.services.length,softwareComplete:status.softwareComplete,
 policy:'Finish the fixed scope. Reconcile missing requirements before expanding a reviewed workflow. Reuse relevant unchanged evidence, never relabel a reused validation result as a new run. No optional expansion or live deployment.',
 counts:{openServices:queue.length,unresolvedEntries:queue.filter(t=>t.work==='resolve-applicability-and-implementation').length,canonicalDependencies:queue.filter(t=>t.work==='canonical-dependency').length,uncoveredAliasInterfaces:queue.filter(t=>t.work==='qualify-uncovered-alias-interfaces').length,closedCanonicalAliasReconciliations:queue.filter(t=>t.work==='reconcile-alias-local-requirements').length,requirementsReviews:queue.filter(t=>t.work==='finish-explicit-variant-requirements').length,coverageReconciliations:queue.filter(t=>t.work==='reconcile-recorded-variant-coverage').length},
 integration:status.integration.filter(gate=>gate.state==='open').map(gate=>({...gate,progress:reviews.integrationProgress?.[gate.id]??null})),
 tasks:queue,
 closedScopeEntries:records.filter(row=>row.state==='locally-verified').map(row=>row.id),
 completionCheck:'node tools/platform-delivery.mjs --check',
};
assert.equal(execution.closedScopeEntries.length+execution.tasks.length,scope.services.length);
writeFileSync(resolve(ROOT,'docs/aws-completion-queue.json'),JSON.stringify(execution,null,2)+'\n');
console.log(JSON.stringify({scopeEntries:report.scopeEntries,counts:status.counts,actions:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.count])),sourceImplementationsToReview:orphaned},null,2));
