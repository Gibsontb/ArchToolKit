import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import{WORK_TMP}from'./work.mjs';import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{infraRetentionRawCases,infraRetentionNativeCases}from'./infra-retention-expert-fixtures.mjs';
const out=mkdtempSync(join(WORK_TMP,'infra-retention-expert-source-')),results=[];
for(const [engine,cases]of[['terraform',infraRetentionRawCases],['cloudformation',infraRetentionNativeCases]])for(const item of cases){const b=engine==='terraform'?resourceBlueprint(item.type,'res'):awsCloudFormationBuild(item.type);if(engine==='cloudformation'&&b.load)await b.load();const built=b.build({...defaultValues(b),...item.values},'this');assert.deepEqual(built.findings,[],item.id);assert.ok(built.files['RESOURCE-REVIEW.md']);const dir=join(out,item.id);mkdirSync(dir);for(const[name,text]of Object.entries(built.files))writeFileSync(join(dir,name),text);results.push({...item,engine,directory:dir,files:Object.fromEntries(Object.entries(built.files).map(([name,text])=>[name,createHash('sha256').update(text).digest('hex')]))});}
writeFileSync(join(out,'report.json'),JSON.stringify({results,sourceOnly:true,liveOperations:false},null,2));console.log(out);



