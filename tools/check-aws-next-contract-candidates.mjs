/** Read-only finite offered surface inventory, no provider/SDK calls or review mutations. */
import{readFileSync,writeFileSync,mkdtempSync}from'node:fs';import{join}from'node:path';import{createHash}from'node:crypto';
import{addServicesFor}from'../src/cloud/add-service-catalog.ts';import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';import{WORK_TMP}from'./work.mjs';
const ids=['amazon-cloudwatch-network-monitor','amazon-cognito-identity','amazon-eventbridge-pipes','amazon-eventbridge-scheduler','arc-region-switch','aws-account-management','aws-arc-zonal-shift'];
const sources={
 'amazon-cloudwatch-network-monitor':['src/cloud/aws-networkmonitor-service.ts','src/cloud/aws-networkmonitor-files.ts'],
 'amazon-cognito-identity':['src/cloud/aws-cognito-identity-service.ts','src/cloud/aws-cognito-identity-files.ts'],
 'amazon-eventbridge-pipes':['src/cloud/aws-pipes-service.ts','src/cloud/aws-pipes-files.ts'],
 'amazon-eventbridge-scheduler':['src/cloud/aws-scheduler-service.ts','src/cloud/aws-scheduler-files.ts'],
 'arc-region-switch':['src/cloud/aws-arc-region-plan-service.ts','src/cloud/aws-arc-region-plan-files.ts'],
 'aws-account-management':['src/cloud/aws-account-region-service.ts'],
 'aws-arc-zonal-shift':['src/cloud/aws-arc-zonal-service.ts','src/cloud/aws-arc-zonal-files.ts']};
const reviews=JSON.parse(readFileSync('docs/platform-delivery-reviews.json','utf8')).aws.services,catalog=addServicesFor('aws'),hash=t=>createHash('sha256').update(t).digest('hex');
const rows=ids.map(id=>{const row=catalog.find(r=>r.id===id),review=reviews[id];if(!row)throw Error(id);return{id,terraform:row.terraform.map(b=>b.id),native:row.native,ansible:row.ansible.map(b=>b.id),guidedVariants:review?.variants??[],sourceHashes:Object.fromEntries(sources[id].map(file=>{try{return[file,hash(readFileSync(file))]}catch{return[file,'PATH_REQUIRES_RECONCILIATION']}})),raw:row.terraform.filter(b=>b.id.startsWith('res_')).map(b=>{const type=b.id.slice(4),raw=resourceBlueprint(type,'res');return{type,inputCount:raw.inputs.length,inputsHash:hash(JSON.stringify(raw.inputs)),choices:raw.inputs.filter(i=>i.id.startsWith('r.')&&i.options?.length).map(i=>({id:i.id,control:i.control,default:i.default,values:i.options.map(v=>v.value)}))}})};});
const out=mkdtempSync(join(WORK_TMP,'aws-next-contract-candidates-'));writeFileSync(join(out,'inventory.json'),JSON.stringify({date:'2026-12-15',meaning:'Candidate inventory only, not closure or new validation. Source hashes must be reconciled with exact old guided ZIP bytes before reuse.',services:rows},null,2));console.log(out);

