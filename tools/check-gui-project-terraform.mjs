/** Validate only actual downloaded project TF roots, with cached AWS provider and no registry/backend/cloud access. */
import {spawnSync} from 'node:child_process';import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,existsSync,statSync} from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';import {WORK_TMP,WORK_CACHE} from './work.mjs';
const archivePath=path.resolve(process.argv[2]||'.work/tmp/aws-real-journey-JK0mCo/project.zip'),tf=path.resolve('.work/tmp/terraform-cli/terraform.exe');
const cache=path.join(WORK_CACHE,'tf-plugin-cache'),provider=path.join(cache,'registry.terraform.io/hashicorp/aws/6.74.0/windows_amd64/terraform-provider-aws_v6.74.0_x5.exe');
assert.ok(existsSync(tf),'Cached Terraform missing; no download attempted');assert.ok(existsSync(provider),'Cached AWS6.74.0 missing; no download attempted');
const work=mkdtempSync(path.join(WORK_TMP,'gui-terraform-validate-')),extract=path.join(work,'actual-archive');mkdirSync(extract);
const bytes=readFileSync(archivePath),zip=openZip(bytes),entries=zip.entries.filter(e=>e.name.endsWith('.tf')||e.name.endsWith('/.terraform.lock.hcl'));
assert.ok(entries.length>0&&entries.length<=2000);let total=0;const files=[];
for(const entry of entries){
 const name=entry.name,parts=name.split('/');assert.ok(!/[\\:\x00]/.test(name)&&!name.startsWith('/')&&parts.every(p=>p&&p!=='.'&&p!=='..'&&/^[A-Za-z0-9._-]+$/.test(p)),'Unsafe archive path '+name);
 assert.ok(entry.uncompressedSize<=8*1024*1024,'TF entry exceeds bound');total+=entry.uncompressedSize;assert.ok(total<=32*1024*1024,'TF source exceeds total bound');
 const destination=path.resolve(extract,...parts);assert.ok(destination.startsWith(extract+path.sep));mkdirSync(path.dirname(destination),{recursive:true});const text=await zip.text(name);writeFileSync(destination,text);files.push({archivePath:name,sha256:createHash('sha256').update(text).digest('hex')});
}
const rootNames=[...new Set(entries.filter(e=>e.name.endsWith('/versions.tf')).map(e=>path.posix.dirname(e.name)))].sort();assert.ok(rootNames.length>0&&rootNames.length<=12);
assert.ok(rootNames.some(n=>/\/terraform\/aws$/.test(n)),'Actual landing-zone root missing');assert.ok(rootNames.some(n=>/\/apps\/aws\/[^/]+$/.test(n)),'Actual application root missing');
const cliConfig=path.join(work,'offline.tfrc'),emptyCredentials=path.join(work,'empty-aws-config');writeFileSync(emptyCredentials,'');
writeFileSync(cliConfig,`disable_checkpoint = true\nprovider_installation {\n filesystem_mirror {\n  path = ${JSON.stringify(cache.replaceAll('\\','/'))}\n  include = ["registry.terraform.io/hashicorp/aws"]\n }\n}\n`);
const env={...process.env};for(const key of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(key))delete env[key];
Object.assign(env,{TF_IN_AUTOMATION:'1',CHECKPOINT_DISABLE:'1',TF_CLI_CONFIG_FILE:cliConfig,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE_NO_REAL_KEY',AWS_SECRET_ACCESS_KEY:'synthetic-offline-no-real-secret',AWS_SESSION_TOKEN:'synthetic-offline-no-real-token',AWS_SHARED_CREDENTIALS_FILE:emptyCredentials,AWS_CONFIG_FILE:emptyCredentials,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});
const run=(dir,args)=>{const p=spawnSync(tf,[...(dir?[`-chdir=${dir}`]:[]),...args],{env,encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024});return{status:p.status,signal:p.signal,error:p.error?.message,stdout:p.stdout||'',stderr:p.stderr||''};};
const version=run(undefined,['version','-json']);assert.equal(version.status,0,version.stderr);const terraform=JSON.parse(version.stdout);assert.equal(terraform.terraform_version,'1.17.2');
const results=[];
for(const rootName of rootNames){const dir=path.resolve(extract,...rootName.split('/'));assert.ok(dir.startsWith(extract+path.sep));const init=run(dir,['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color',`-plugin-dir=${cache}`]);writeFileSync(path.join(dir,'offline-init.log'),init.stdout+'\n'+init.stderr);let validation;
 if(init.status===0){validation=run(dir,['validate','-json']);writeFileSync(path.join(dir,'offline-validate.json'),validation.stdout);writeFileSync(path.join(dir,'offline-validate.stderr.log'),validation.stderr);}
 const parsed=validation?.stdout?JSON.parse(validation.stdout):undefined;const result={root:rootName,initExit:init.status,validateExit:validation?.status,valid:parsed?.valid??false,errorCount:parsed?.error_count,warningCount:parsed?.warning_count,diagnostics:parsed?.diagnostics??[],initFailure:init.status!==0?(init.stdout+'\n'+init.stderr):undefined};results.push(result);console.log(JSON.stringify({root:rootName,initExit:result.initExit,validateExit:result.validateExit,valid:result.valid,errorCount:result.errorCount,warningCount:result.warningCount}));
}
const report={actualArchive:archivePath,archiveSha256:createHash('sha256').update(bytes).digest('hex'),terraformVersion:terraform.terraform_version,cachedProvider:{version:'6.74.0',path:provider,bytes:statSync(provider).size},extractedTfFiles:files,results,commandsOnly:['version','init -backend=false -get=false','validate'],planOrApplyRun:false,backendInitialized:false,registryDownloadsAllowed:false,realCredentialsUsed:false,liveAwsOperations:false,proxyDeny:'127.0.0.1:9'};
writeFileSync(path.join(work,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(work);if(results.some(r=>!r.valid))process.exitCode=1;
