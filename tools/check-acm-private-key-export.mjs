/** Cached offline provider validation of the exact focused GUI download. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{join,resolve}from'node:path';import assert from'node:assert/strict';
import{openZip}from'../src/core/zip.ts';import{WORK_TMP,WORK_CACHE}from'./work.mjs';
const dir=resolve(process.argv[2]),report=JSON.parse(await readFile(join(dir,'report.json'),'utf8')),zip=openZip(new Uint8Array(await readFile(report.file))),root=join(dir,'terraform');await mkdir(root,{recursive:true});
for(const n of zip.names.filter(n=>/^[A-Za-z0-9_-]+\.tf$/.test(n)))await writeFile(join(root,n),await zip.text(n));
assert.match(await zip.text('versions.tf'),/required_version = ">= 1.11.0"/);
const empty=join(dir,'empty-config'),config=join(dir,'offline.tfrc');await writeFile(empty,'');await writeFile(config,'disable_checkpoint = true\n');
const env={...process.env};for(const key of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(key))delete env[key];
Object.assign(env,{CHECKPOINT_DISABLE:'1',TF_IN_AUTOMATION:'1',TF_CLI_CONFIG_FILE:config,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE',AWS_SECRET_ACCESS_KEY:'SYNTHETIC_OFFLINE',AWS_SESSION_TOKEN:'SYNTHETIC_OFFLINE',AWS_CONFIG_FILE:empty,AWS_SHARED_CREDENTIALS_FILE:empty,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});
const run=args=>spawnSync(join(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+root,...args],{env,encoding:'utf8',timeout:90000,windowsHide:true});
const init=run(['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color','-plugin-dir='+join(WORK_CACHE,'tf-plugin-cache')]);await writeFile(join(dir,'init.log'),(init.stdout??'')+(init.stderr??''));assert.equal(init.status,0,init.stderr||init.stdout);
const checked=run(['validate','-json']);await writeFile(join(dir,'validate.json'),checked.stdout);const validation=JSON.parse(checked.stdout);assert.equal(validation.valid,true,JSON.stringify(validation));
report.providerValidation={version:'6.74.0',valid:true,diagnostics:validation.diagnostics,liveOperations:false};report.archiveTerraformMinimum='1.11.0';await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('Actual ACM GUI archive validates with cached AWS6.74.0.');
