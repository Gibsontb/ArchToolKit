/** Prove shared dependency locks still validate each distinct resource module. */
import{readFileSync,writeFileSync,mkdtempSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{openZip}from'../src/core/zip.ts';import{zip}from'../src/kit/archive.ts';import{ROOT,WORK_TMP}from'./work.mjs';
const originals=process.argv.slice(2).map(path=>resolve(path));assert.equal(originals.length,3,'Supply three synthetic ECR GUI exports with identical provider requirements.');
const work=mkdtempSync(join(WORK_TMP,'provider-lock-reuse-')),source=await openZip(new Uint8Array(readFileSync(originals[0]))),files={};
for(const name of source.names){assert.match(name,/\.(?:tf|md|json|txt|gitignore)$/,'Only text ECR fixture assets are expected');files[name]=await source.text(name);}
const marker='resource "aws_ecr_repository" "images" {';assert.ok(files['main.tf'].includes(marker));files['main.tf']=files['main.tf'].replace(marker,marker+'\n  deliberately_unsupported_test_attribute = true');
const invalid=join(work,'invalid-resource.zip');writeFileSync(invalid,await zip(files));
const check=spawnSync(process.execPath,[join(ROOT,'tools/validate-service-packages.mjs'),'--terraform',resolve(WORK_TMP,'terraform-cli/terraform.exe'),...originals,invalid],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024,windowsHide:true});
writeFileSync(join(work,'validator.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;
assert.equal(check.status,1,'Only the deliberately invalid resource should fail');const reportPath=/Validation report (.+)/.exec(check.stdout)?.[1]?.trim();assert.ok(reportPath);
const report=JSON.parse(readFileSync(reportPath,'utf8'));assert.equal(report.length,4);assert.ok(report.slice(0,3).every(row=>row.valid===true));assert.equal(report[3].valid,false);assert.ok(report.every(row=>row.validationKind!=='identical-identity-module'));
assert.ok(report.slice(1).every(row=>row.providerLockReusedFrom===report[0].archive));assert.ok(report[3].diagnostics.some(item=>JSON.stringify(item).includes('deliberately_unsupported_test_attribute')));
writeFileSync(join(work,'result.json'),JSON.stringify({cases:4,actualValidations:4,providerLockReuses:3,deliberateSchemaFailureDetected:true,report:reportPath,awsCalls:false},null,2)+'\n');
console.log('Four distinct resource modules validated with three dependency-lock reuses; deliberate schema error correctly rejected. No AWS calls. '+work);
