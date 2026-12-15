/** Bounded provider checks of actual expert-form exports; no plan, apply, SDK or cloud calls. */
import { resourceBlueprint } from '../src/terraform/schema-blueprints.ts';
import { defaultValues } from '../src/kit/blueprint.ts';
import { FIREHOSE_DESTINATIONS,FIREHOSE_BACKUP_MODES } from '../src/terraform/aws-raw-contracts.ts';
import { mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { resolve,join } from 'node:path';
import assert from 'node:assert/strict';
import { WORK_TMP,WORK_CACHE } from './work.mjs';
const tf=resolve(WORK_TMP,'terraform-cli/terraform.exe'),cache=join(WORK_CACHE,'tf-plugin-cache');
assert.ok(existsSync(tf));assert.ok(existsSync(join(cache,'registry.terraform.io/hashicorp/aws/6.74.0/windows_amd64/terraform-provider-aws_v6.74.0_x5.exe')),'No provider download permitted');
const work=mkdtempSync(join(WORK_TMP,'raw-firehose-fsx-')),empty=join(work,'empty-config'),config=join(work,'offline.tfrc');writeFileSync(empty,'');
writeFileSync(config,`disable_checkpoint = true\nprovider_installation { filesystem_mirror { path = ${JSON.stringify(cache.replaceAll('\\','/'))} include = ["registry.terraform.io/hashicorp/aws"] } }\n`);
const env={...process.env};for(const key of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(key))delete env[key];
Object.assign(env,{CHECKPOINT_DISABLE:'1',TF_IN_AUTOMATION:'1',TF_CLI_CONFIG_FILE:config,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE',AWS_SECRET_ACCESS_KEY:'SYNTHETIC_OFFLINE',AWS_SESSION_TOKEN:'SYNTHETIC_OFFLINE',AWS_CONFIG_FILE:empty,AWS_SHARED_CREDENTIALS_FILE:empty,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});
const cases=[],role='arn:aws:iam::123456789012:role/ReviewedDelivery',bucket='arn:aws:s3:::reviewed-backup';
const firehose=resourceBlueprint('aws_kinesis_firehose_delivery_stream','res');
for(const destination of FIREHOSE_DESTINATIONS){
 const block=destination+'_configuration',values={'r.destination':destination,'r.name':'reviewed-raw-stream',['b.'+block]:true,['r.'+block+'.role_arn']:role};
 if(destination==='extended_s3')values['r.'+block+'.bucket_arn']=bucket;
 else {values['r.'+block+'.s3_configuration.role_arn']=role;values['r.'+block+'.s3_configuration.bucket_arn']=bucket;}
 if(['elasticsearch','opensearch'].includes(destination))values['r.'+block+'.domain_arn']='arn:aws:es:us-east-1:123456789012:domain/reviewed';
 if(destination==='splunk')values['r.'+block+'.hec_token']='var.reviewed_token';
 if(destination==='snowflake')values['r.'+block+'.private_key']='var.reviewed_private_key';
 cases.push({id:'firehose-'+destination,blueprint:firehose,values});
}
const fsx=resourceBlueprint('aws_fsx_windows_file_system','res'),base={'r.subnet_ids':'subnet-00000001','r.throughput_capacity':'32','r.storage_capacity':'32','r.storage_type':'SSD','r.deployment_type':'SINGLE_AZ_2','r.security_group_ids':'sg-00000001'};
cases.push({id:'fsx-managed-ssd',blueprint:fsx,values:{...base,'r.active_directory_id':'d-0123456789'}});
cases.push({id:'fsx-managed-hdd',blueprint:fsx,values:{...base,'r.storage_type':'HDD','r.storage_capacity':'2000','r.active_directory_id':'d-0123456789'}});
cases.push({id:'fsx-managed-iops',blueprint:fsx,values:{...base,'r.active_directory_id':'d-0123456789','b.disk_iops_configuration':true,'r.disk_iops_configuration.mode':'USER_PROVISIONED','r.disk_iops_configuration.iops':'3000'}});
for(const mode of ['password','password_wo','secret']){
 const values={...base,'b.self_managed_active_directory':true,'r.self_managed_active_directory.dns_ips':'10.0.0.10,10.0.0.11','r.self_managed_active_directory.domain_name':'corp.example.com'};
 if(mode==='secret')values['r.self_managed_active_directory.domain_join_service_account_secret']='arn:aws:secretsmanager:us-east-1:123456789012:secret:reviewed-abc123';
 else {values['r.self_managed_active_directory.username']='reviewed-join';values['r.self_managed_active_directory.'+mode]='var.reviewed_password';if(mode==='password_wo')values['r.self_managed_active_directory.password_wo_version']='1';}
 cases.push({id:'fsx-self-'+mode,blueprint:fsx,values});
}
const results=[];
if(process.argv[2]==='--backup-only'){
 const backups=cases.filter(c=>c.id.startsWith('firehose-')).flatMap(c=>{const destination=c.values['r.destination'];return FIREHOSE_BACKUP_MODES[destination].map(mode=>({...c,id:c.id+'-'+mode,values:{...c.values,['r.'+destination+'_configuration.s3_backup_mode']:mode,...(mode==='Enabled'?{['b.'+destination+'_configuration.s3_backup_configuration']:true,['r.'+destination+'_configuration.s3_backup_configuration.role_arn']:role,['r.'+destination+'_configuration.s3_backup_configuration.bucket_arn']:bucket}:{})}}));});
 cases.splice(0,cases.length,...backups);
}
if(process.argv[2]==='--reconcile'){
 const prior=JSON.parse(readFileSync(resolve(process.argv[3]),'utf8'));
 for(const item of cases){const output=item.blueprint.build({...defaultValues(item.blueprint),...item.values},'reviewed_raw');assert.deepEqual(output.findings,[]);const hashes=Object.fromEntries(Object.entries(output.files).map(([name,body])=>[name,createHash('sha256').update(body).digest('hex')]));assert.deepEqual(hashes,prior.results.find(r=>r.id===item.id)?.files,item.id+' accepted bytes changed');}
 writeFileSync(join(work,'reconciliation.json'),JSON.stringify({prior:resolve(process.argv[3]),currentCases:cases.length,allExportBytesIdentical:true,terraformRepeated:false},null,2));console.log(work);process.exit(0);
}
for(const item of cases){
 const dir=join(work,item.id);mkdirSync(dir);const output=item.blueprint.build({...defaultValues(item.blueprint),...item.values},'reviewed_raw');assert.deepEqual(output.findings,[],JSON.stringify(output.findings));
 const hashes={};for(const[name,body]of Object.entries(output.files)){writeFileSync(join(dir,name),body);hashes[name]=createHash('sha256').update(body).digest('hex');}
 const run=args=>spawnSync(tf,['-chdir='+dir,...args],{env,encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024,windowsHide:true});
 const init=run(['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color','-plugin-dir='+cache]);writeFileSync(join(dir,'init.log'),(init.stdout||'')+(init.stderr||''));
 let checked,report;if(init.status===0){checked=run(['validate','-json']);writeFileSync(join(dir,'validate.json'),checked.stdout||'');report=JSON.parse(checked.stdout);}
 results.push({id:item.id,blueprint:item.blueprint.id,values:item.values,files:hashes,initExit:init.status,validateExit:checked?.status,valid:report?.valid??false,diagnostics:report?.diagnostics??[]});
 console.log(JSON.stringify({id:item.id,valid:report?.valid??false,errors:report?.error_count}));
}
writeFileSync(join(work,'report.json'),JSON.stringify({provider:'6.74.0',results,liveOperations:false,planOrApply:false,registryDownloads:false,scope:'Actual schema-derived raw form builder exports. Finite destination baseline and AD/storage/password branches; arbitrary nested combinations and live suitability not established.'},null,2));console.log(work);if(results.some(r=>!r.valid))process.exitCode=1;
