/** Fixed catalog scope and shared AWS/Azure delivery checklist. Never deploys resources.
 * node tools/platform-delivery.mjs --capture  (initial capture; never overwrites scope)
 * node tools/platform-delivery.mjs           (refresh status against existing scope)
 * node tools/platform-delivery.mjs --check   (fail until reviewed scope and local gates close)
 */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {addServicesFor} from '../src/cloud/add-service-catalog.ts';
import {ROOT} from './work.mjs';

export const LOCAL_GATES=['requirements','implementation','input-validation','code-export','provider-validation','browser-flow','procedures','cost-inputs','data-boundary'];
export const INTEGRATIONS=['inventory-once-and-units','inventory-to-sizing','region-and-platform-routing','onprem-destination-tco','waves-and-dependencies','plan-procedures-code-report','classification-and-authorization','module-isolation-and-navigation'];
const dispositions=['workflow','runtime-api','alias','retired','not-deployable'];
const readJson=path=>JSON.parse(readFileSync(path,'utf8'));
const unique=values=>[...new Set(values)].sort();
/** Merge both records; an empty review list cannot hide unfinished progress work. */
export function remainingRequirements(...values){
 const items=[];let invalid=false;
 for(const value of values){
  if(value===undefined)continue;
  if(!Array.isArray(value)){invalid=true;continue;}
  for(const item of value){if(typeof item!=='string'||!item.trim()){invalid=true;continue;}items.push(item.trim());}
 }
 return {items:[...new Set(items)],invalid};
}
export const wiringDigest=row=>createHash('sha256').update(JSON.stringify(row)).digest('hex');
export function snapshot(platform,rows){
 return {platform,services:rows.map(row=>({id:row.id,name:row.name,category:row.category,
  ...(row.setupAliasOf?{aliasOf:row.setupAliasOf}:{}),...(row.availability?{availability:row.availability}:{}),
  ...(row.runtimeApi?{runtimeApi:row.runtimeApi}:{}),terraform:unique(row.terraform.map(b=>b.id)),ansible:unique(row.ansible.map(b=>b.id)),native:unique(row.native),
  ...(row.entryGuidance?{entryGuidance:row.entryGuidance}:{}),
 })).sort((a,b)=>a.id.localeCompare(b.id))};
}
export function deliveryStatus(scope,current,reviews={}){
 const errors=[],items=[];
 if(current.platform!==scope.platform)errors.push('Current catalog platform differs from frozen scope');
 const currentById=new Map(current.services.map(row=>[row.id,row]));
 const scopeById=new Map(scope.services.map(row=>[row.id,row]));
 if(scopeById.size!==scope.services.length)errors.push('Duplicate catalog IDs in frozen scope');
 if(currentById.size!==current.services.length)errors.push('Duplicate IDs in current catalog');
 for(const row of current.services)if(!scopeById.has(row.id))errors.push('Catalog addition requires explicit scope review: '+row.id);
 for(const id of Object.keys(reviews.services??{}))if(!scopeById.has(id))errors.push('Unknown service review: '+id);
 const evidence=value=>typeof value==='string'&&value.trim().length>0;
 for(const row of scope.services){
  const observed=currentById.get(row.id),review=reviews.services?.[row.id];
  const open=[];
  if(!observed)open.push('catalog-entry-missing');
  else if(JSON.stringify(row)!==JSON.stringify(observed)&&review?.reviewedWiring!==wiringDigest(observed))open.push('catalog-wiring-changed-review-required');
  if(!review||!dispositions.includes(review.disposition)||!evidence(review.rationale))open.push('disposition-review');
  const requirements=remainingRequirements(review?.remainingWork,reviews.serviceProgress?.[row.id]?.remainingWork);
  if(requirements.invalid)open.push('invalid-remaining-requirements');
  if(requirements.items.length)open.push('explicit-remaining-requirements');
  const variants=review?.variants??[];
  if(review?.disposition==='alias'){
   if(review.aliasOf===row.id||!scopeById.has(review.aliasOf))open.push('valid-canonical-service');
  }else if(review?.disposition==='retired'){
   if(!evidence(review.source)||!evidence(review.blockedExportEvidence))open.push('retirement-source-and-export-block');
  }else if(review?.disposition==='not-deployable'){
   if(!evidence(review.source))open.push('nondeployment-source');
  }else if(review&&['workflow','runtime-api'].includes(review.disposition)){
   if(!variants.length)open.push('explicit-variant-list');
   if(!evidence(review.variantCoverage))open.push('variant-coverage-review');
   if(new Set(variants.map(v=>v.id)).size!==variants.length)open.push('duplicate-variant-id');
   for(const variant of variants){
    if(!evidence(variant.id))open.push('variant-id');
    for(const gate of LOCAL_GATES)if(!evidence(variant.evidence?.[gate]))open.push((variant.id||'?')+':'+gate);
   }
  }
  items.push({id:row.id,name:row.name,category:row.category,disposition:review?.disposition??'unreviewed',
   ...(review?.aliasOf?{aliasOf:review.aliasOf}:{}),currentWiring:observed?wiringDigest(observed):null,variants:variants.length,open,state:open.length?'open':'locally-verified',
   liveDeployment:'not-run-or-not-recorded'});
 }
 // An alias closes only when its canonical service closes. Reject cycles rather than counting them twice.
 const byId=new Map(items.map(item=>[item.id,item]));
 function canonicalClosed(item,seen=new Set()){
  if(item.open.length)return false;
  if(item.disposition!=='alias')return true;
  if(seen.has(item.id))return false;
  seen.add(item.id);const target=byId.get(item.aliasOf);
  // A shared product name does not qualify interfaces absent from its canonical form.
  // Use current offered IDs, not the historical scope or review coverage prose.
  const offered=currentById.get(item.id),canonical=currentById.get(item.aliasOf);
  if(!offered||!canonical)return false;
  if(['terraform','native','ansible'].some(kind=>(offered[kind]??[]).some(id=>!(canonical[kind]??[]).includes(id))))return false;
  return !!target&&canonicalClosed(target,seen);
 }
 for(const item of items)if(item.disposition==='alias'&&!canonicalClosed(item)){
  item.open.push('canonical-service-open-or-alias-cycle-or-uncovered-interface');item.state='open';
 }
 const integration=INTEGRATIONS.map(id=>{
  const requirements=remainingRequirements(reviews.integrationProgress?.[id]?.remainingWork),open=[];
  if(!evidence(reviews.integrations?.[id]))open.push('integration-evidence');
  if(requirements.invalid)open.push('invalid-remaining-requirements');
  if(requirements.items.length)open.push('explicit-remaining-requirements');
  const progress=reviews.integrationProgress?.[id];
  // Partial records remain visible without promoting them to accepted whole-gate evidence.
  const partialProgress=progress&&typeof progress==='object'&&!Array.isArray(progress)?{
   source:`integrationProgress.${id}`,
   state:typeof progress.state==='string'?progress.state:null,
   evidence:evidence(progress.evidence)?progress.evidence:null,
   ...(evidence(progress.qualifiedScope)?{qualifiedScope:progress.qualifiedScope}:{}),
   references:Object.entries(progress).flatMap(([key,value])=>value&&typeof value==='object'&&!Array.isArray(value)&&(evidence(value.evidence)||evidence(value.proof))?[{
    key,...(evidence(value.evidence)?{evidence:value.evidence}:{}),...(evidence(value.proof)?{proof:value.proof}:{}),
    ...(typeof value.broaderGateClosed==='boolean'?{broaderGateClosed:value.broaderGateClosed}:{}),
   }]:[]),
   remainingWork:requirements.items,
   grantsWholeGateClosure:false,
  }:undefined;
  return {id,state:open.length?'open':'locally-verified',evidence:reviews.integrations?.[id]??null,open,...(partialProgress?{partialProgress}:{})};
 });
 const counts={catalogEntries:items.length,reviewed:items.filter(i=>i.disposition!=='unreviewed').length,locallyVerified:items.filter(i=>i.state==='locally-verified').length,open:items.filter(i=>i.state==='open').length,integrationOpen:integration.filter(i=>i.state==='open').length};
 return {platform:scope.platform,meaning:'Explicit review evidence, not a live deployment or authorization claim. Wiring and passing unrelated tests cannot close service or variant gates.',softwareComplete:!errors.length&&!counts.open&&!counts.integrationOpen,liveDeployment:'not-run-or-not-recorded',counts,scopeErrors:errors,services:items,integration};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const scopePath=resolve(ROOT,'docs/platform-delivery-scope.json'),reviewPath=resolve(ROOT,'docs/platform-delivery-reviews.json');
 const current=['aws','azure'].map(platform=>snapshot(platform,addServicesFor(platform)));
 if(process.argv.includes('--capture')){
  if(existsSync(scopePath))throw Error('Scope already exists; review changes explicitly rather than overwriting it.');
  writeFileSync(scopePath,JSON.stringify({schemaVersion:1,platforms:current},null,2)+'\n');
 }
 if(!existsSync(scopePath))throw Error('Capture initial scope with --capture first.');
 const scope=readJson(scopePath),reviews=existsSync(reviewPath)?readJson(reviewPath):{};
 const reports=scope.platforms.map(platform=>deliveryStatus(platform,current.find(p=>p.platform===platform.platform)??{platform:platform.platform,services:[]},reviews[platform.platform]));
 writeFileSync(resolve(ROOT,'docs/platform-delivery-status.json'),JSON.stringify({schemaVersion:1,platforms:reports},null,2)+'\n');
 for(const report of reports)console.log(JSON.stringify({platform:report.platform,softwareComplete:report.softwareComplete,...report.counts,scopeErrors:report.scopeErrors.length}));
 if(process.argv.includes('--check')&&reports.some(report=>!report.softwareComplete))process.exitCode=1;
}
