import {readFile,writeFile,mkdtemp} from 'node:fs/promises';import {createHash} from 'node:crypto';import path from 'node:path';import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';import {awsCloudFormationBuild} from '../src/cloud/aws-cloudformation-builds.ts';import {awsServiceDelivery} from '../src/cloud/aws-service-delivery.ts';import {WORK_TMP} from './work.mjs';
const out=await mkdtemp(path.join(WORK_TMP,'rds-secret-guide-delta-')),results=[];
for(const [dir,field]of [['rds-secret-browser-QxIdln','MasterUserPassword'],['rds-secret-browser-Wtk4sR','TdeCredentialPassword']]){
 const zip=openZip(new Uint8Array(await readFile(path.join(WORK_TMP,dir,'cloudformation.zip')))),old=await zip.text('template.json'),template=JSON.parse(old),properties=template.Resources.Service.Properties;
 const values=Object.fromEntries(Object.entries(properties).map(([key,value])=>[key,typeof value==='object'?JSON.stringify(value):value]));
 const b=awsCloudFormationBuild('AWS::RDS::DBInstance');await b.load?.();const current=b.build(values,'reviewed');assert.deepEqual(current.findings,[]);assert.equal(current.files['template.json'],old);assert.ok(current.files['SECRET-PARAMETERS.md'].includes('Do not put secret values in CLI arguments'));assert.ok(current.files['SECRET-PARAMETERS.md'].includes('NoEcho masks parameter display; it is not encryption'));
 const manifest=JSON.parse(await zip.text('service-deployment.json')),guide=awsServiceDelivery({service:manifest.service,region:manifest.region,account:manifest.account??'',engine:'cloudformation',files:current.files});
 assert.ok(guide.includes('[SECRET-PARAMETERS.md](SECRET-PARAMETERS.md)'));
 const normalize=text=>text.replace(/## Included setup and procedures\n[\s\S]*?(?=## 1\. Prerequisites)/,'');
 assert.equal(normalize(guide),normalize(await zip.text('IMPLEMENTATION.md')));
 if(field==='TdeCredentialPassword')assert.equal(await zip.text('SECRET-PARAMETERS.md'),current.files['SECRET-PARAMETERS.md']);
 results.push({original:dir,field,templateSha256:createHash('sha256').update(old).digest('hex'),templateUnchanged:true,guideIndexOnlyDelta:true,secretGuide:field==='MasterUserPassword'?'new documentation; historical ZIP not relabeled current-exact':'actual current GUI guide source-exact'});
}
await writeFile(path.join(out,'report.json'),JSON.stringify({results,cloudCalls:0,newGuiRuns:0,newProviderRuns:0},null,2)+'\n');console.log(JSON.stringify({out,results:results.length}));
