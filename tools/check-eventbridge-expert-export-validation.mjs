/** Validate exact newly downloaded EventBridge expert ZIPs; native templates use cfn-lint, raw Terraform uses cached provider. */
import{readFile,mkdir,writeFile}from'node:fs/promises';import{spawnSync}from'node:child_process';import{resolve,join}from'node:path';import assert from'node:assert/strict';import{asRootModule}from'../src/terraform/layout.ts';
import{WORK_TMP,WORK_CACHE}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{eventbridgeProcedure}from'../src/cloud/aws-eventbridge-expert.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';
const source=resolve(process.argv[2]),report=JSON.parse(await readFile(join(source,'report.json'),'utf8')),cache=join(WORK_CACHE,'tf-plugin-cache'),tf=join(WORK_TMP,'terraform-cli/terraform.exe'),empty=join(source,'empty-config'),config=join(source,'offline.tfrc');await writeFile(empty,'');await writeFile(config,'disable_checkpoint = true\n');
const env={...process.env};for(const key of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(key))delete env[key];Object.assign(env,{CHECKPOINT_DISABLE:'1',TF_IN_AUTOMATION:'1',TF_CLI_CONFIG_FILE:config,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE',AWS_SECRET_ACCESS_KEY:'SYNTHETIC_OFFLINE',AWS_SESSION_TOKEN:'SYNTHETIC_OFFLINE',AWS_CONFIG_FILE:empty,AWS_SHARED_CREDENTIALS_FILE:empty,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});
for(const row of report.results){
 const zip=openZip(new Uint8Array(await readFile(row.file))),dir=join(source,row.id);await mkdir(dir,{recursive:true});
 if(row.engine==='terraform'){
  const type=row.resource.slice(4);assert.equal(await zip.text('RESOURCE-REVIEW.md'),eventbridgeProcedure(type));
  const b=resourceBlueprint(type,'res'),expected=b.build({...defaultValues(b),...row.values,'r.region':'us-east-1','p.region':'us-east-1'},'this');assert.deepEqual(expected.findings,[]);
  const actual=await zip.text('main.tf'),resource=asRootModule(expected).files['main.tf'];
  assert.equal(actual,resource,'Actual GUI resource must match current source with its visible region');row.sourceResourceExact=true;row.sourceProcedureExact=true;
  const expectedRoot=asRootModule(expected);for(const[name,text]of Object.entries(expectedRoot.files).filter(([n])=>n.endsWith('.tf')))assert.equal(await zip.text(name),text,'Current split Terraform source '+name);
  let reusable=false;try{const old=JSON.parse(await readFile(join(dir,'validate.json'),'utf8'));reusable=old.valid===true&&old.error_count===0;for(const name of zip.names.filter(n=>n.endsWith('.tf')))if(await readFile(join(dir,name),'utf8')!==await zip.text(name))reusable=false;}catch{}
  if(reusable){row.providerValidation={version:'6.74.0',valid:true,diagnostics:[],reusedExactRoot:true};continue;}
  for(const name of zip.names.filter(n=>n.endsWith('.tf')))await writeFile(join(dir,name),await zip.text(name));
  const run=args=>spawnSync(tf,['-chdir='+dir,...args],{env,encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024,windowsHide:true});const init=run(['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color','-plugin-dir='+cache]);await writeFile(join(dir,'init.log'),(init.stdout??'')+(init.stderr??''));assert.equal(init.status,0,init.stderr||init.stdout);const checked=run(['validate','-json']);await writeFile(join(dir,'validate.json'),checked.stdout);const validation=JSON.parse(checked.stdout);assert.equal(validation.valid,true,JSON.stringify(validation));row.providerValidation={version:'6.74.0',valid:true,diagnostics:validation.diagnostics};
 }else{
  const type=row.resource.slice(4),b=awsCloudFormationBuild(type);await b.load();const expected=b.build(row.values,'this');assert.deepEqual(expected.findings,[]);for(const[name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text);row.allSourceFilesExact=true;
  await writeFile(join(dir,'template.json'),await zip.text('template.json'));const checked=spawnSync(process.env.ATK_TEST_PYTHON??'python3',['-c','from cfnlint.runner import main;main()','--template',join(dir,'template.json'),'--format','json'],{env:{...env,PYTHONPATH:resolve(WORK_TMP,'cfn-lint-check')},encoding:'utf8',timeout:30000});await writeFile(join(dir,'lint.json'),checked.stdout||'[]');assert.equal(checked.status,0,checked.stderr||checked.stdout);row.nativeLint={version:'1.61.0',diagnostics:JSON.parse(checked.stdout||'[]')};
 }
}
report.registryDownloads=false;report.planOrApply=false;await writeFile(join(source,'report.json'),JSON.stringify(report,null,2));console.log('PASS exact EventBridge expert ZIP validation '+source);



