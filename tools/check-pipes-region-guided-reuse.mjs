/** Exact retained guided bytes only; no GUI, Terraform or SDK replay. */
import{readFile,readdir,mkdtemp,writeFile}from'node:fs/promises';import{join}from'node:path';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{awsServiceDelivery}from'../src/cloud/aws-service-delivery.ts';
import{AWS_PIPES_SERVICE}from'../src/cloud/aws-pipes-service.ts';import{AWS_ARC_REGION_PLAN_SERVICE}from'../src/cloud/aws-arc-region-plan-service.ts';
const out=await mkdtemp(join(WORK_TMP,'pipes-region-guided-reuse-')),hash=t=>createHash('sha256').update(t).digest('hex'),results=[];
for(const[suffix,b,config]of[['UCSF5y',AWS_PIPES_SERVICE,'PIPE-CONFIG.json'],['YpXCRt',AWS_ARC_REGION_PLAN_SERVICE,'REGION-PLAN-CONFIG.json']]){const dir=join(WORK_TMP,'aws-service-forms-'+suffix);for(const name of(await readdir(dir)).filter(n=>n.startsWith(b.id+'-')&&n.endsWith('.zip')).sort()){
 const file=join(dir,name),bytes=await readFile(file),z=openZip(new Uint8Array(bytes)),m=JSON.parse(await z.text('service-deployment.json')),c=JSON.parse(await z.text(config));
 let values={...defaultValues(b),...c,aws_region:c.region??c.primary};if(b===AWS_PIPES_SERVICE)values.queue_key=c.queueKey;else values.approved='true';
 const built=b.build(values,'reviewed');assert.deepEqual(built.findings,[],file);for(const[n,text]of Object.entries(built.files))assert.equal(await z.text(n),text,file+': '+n);
 const current=awsServiceDelivery({service:m.service,account:m.account,region:m.region,engine:m.engine,files:built.files}),old=await z.text('IMPLEMENTATION.md'),strip=t=>t.replace(/## Included setup and procedures\n[\s\S]*?(?=## 1\. Prerequisites)/,'');assert.equal(strip(current),strip(old),file+': implementation nonindex body');
 results.push({originalZip:file,sha256:hash(bytes),builder:b.id,currentFiles:Object.fromEntries(Object.entries(built.files).map(([n,text])=>[n,hash(text)])),builderFilesExact:true,implementationOnlyDelta:'Shared file index permitted; nonindex body exact',newGuiOrSdkRun:false});
}}
await writeFile(join(out,'report.json'),JSON.stringify({results,packages:results.length,guidedMatricesRepeated:false,liveOperations:false},null,2)+'\n');console.log(out);
