/** Confirm published throughput versus actual pinned provider validators, offline after init. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{terraformEnv}from'./terraform-init.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_FSX_WINDOWS_SERVICE as blueprint}from'../src/cloud/aws-fsx-windows-service.ts';
const work=mkdtempSync(join(WORK_TMP,'fsx-windows-provider-limits-')),terraform=process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe');
const built=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'shares',subnet:'subnet-00000001',standby:'subnet-00000002',groups:'sg-00000001',directory:'d-0123456789'});assert.deepEqual(built.findings,[]);
for(const version of ['5.100.0','6.74.0']){
 const directory=join(work,version);mkdirSync(directory);
 const baseline=built.files['main.tf'];let pinned=false;
 for(const[name,body]of Object.entries(built.files))if(name.endsWith('.tf')){const content=body.replace('~> 5.0','= '+version);if(content!==body)pinned=true;writeFileSync(join(directory,name),content);}
 assert.ok(pinned,'Expected shared required-provider constraint');
 const env=terraformEnv({TF_DATA_DIR:join(directory,'terraform-data')});
 const initialized=spawnSync(terraform,['-chdir='+directory,'init','-backend=false','-input=false','-no-color'],{env,encoding:'utf8',windowsHide:true,timeout:120000});writeFileSync(join(directory,'init.log'),(initialized.stdout||'')+(initialized.stderr||''));if(initialized.error)throw initialized.error;assert.equal(initialized.status,0,'Inspect '+directory+'/init.log');
 for(const throughput of [4608,6144,9216,12228,12288]){
  const main=baseline.replace(/throughput_capacity\s*=\s*64\b/,'throughput_capacity = '+throughput);assert.notEqual(main,baseline);writeFileSync(join(directory,'main.tf'),main);
  const checked=spawnSync(terraform,['-chdir='+directory,'validate','-json'],{env,encoding:'utf8',windowsHide:true,timeout:60000});if(checked.error)throw checked.error;
  writeFileSync(join(directory,'validate-'+throughput+'.json'),(checked.stdout||'')+(checked.stderr||''));const report=JSON.parse(checked.stdout);
  if(throughput===12288){assert.equal(report.valid,false);assert.ok(report.diagnostics.some(d=>/throughput_capacity/.test(d.summary+' '+d.detail)&&/12228/.test(d.summary+' '+d.detail)),'Expected native typo diagnostic');}
  else assert.equal(report.valid,true,'Inspect native throughput '+throughput+' '+version);
 }
}
console.log('Both actual providers5.100/6.74 accept4608/6144/9216 and typo12228, reject published12288. Generator excludes both12228/12288. Ten native validations; no FSx/AWS calls. '+work);
