/** Actual provider mock plans; no quota/support requests, capacity reservations or instance launches. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_QUOTA_SERVICE as blueprint} from '../src/cloud/aws-quota-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'quota-plan-')),account='123456789012';
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const profile of ['ondemand','spot']){
 const directory=join(work,region+'-'+profile);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,account,profile,desired:'256',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 for(const[file,body]of Object.entries(result.files))if(file.endsWith('.tf'))writeFileSync(join(directory,file),body);
 const config=JSON.parse(result.files['QUOTA-CONFIG.json']),arn='arn:aws:servicequotas:'+region+':'+account+':ec2/'+config.code;
 writeFileSync(join(directory,'quota.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
}
mock_provider "aws" {
 alias = "quotas"
 override_during = plan
 mock_data "aws_servicequotas_service_quota" { defaults = { value = 32, adjustable = true, global_quota = false, arn = "${arn}" } }
 mock_resource "aws_servicequotas_service_quota" { defaults = { request_id = "pending-request", request_status = "PENDING" } }
}
run "pending_target_not_applied_quota" {
 command = plan
 assert {
  condition = aws_servicequotas_service_quota.configured.quota_code == "${config.code}" && aws_servicequotas_service_quota.configured.value == 256 && aws_servicequotas_service_quota.configured.request_status == "PENDING" && data.aws_servicequotas_service_quota.current.value == 32
  error_message = "A pending Terraform target is distinct from the independent actual quota."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_servicequotas_service_quota.configured]
}
${[['nonadjustable','adjustable','false',true],['global','global_quota','true',true],['decrease','value','512',true],['foreign_quota','arn',JSON.stringify(arn.replace(account,'000000000000')),true],['default_arn','arn',JSON.stringify(arn.replace(account,'')),false],['already_applied','value','256',false]].map(([label,key,value,fail])=>`run "${label}" {
 command = plan
 override_data {
  target = data.aws_servicequotas_service_quota.current
  values = { value = ${key==='value'?value:32}, adjustable = ${key==='adjustable'?value:true}, global_quota = ${key==='global_quota'?value:false}, arn = ${key==='arn'?value:JSON.stringify(arn)} }
 }
 ${fail?'expect_failures = [aws_servicequotas_service_quota.configured]':''}
}`).join('\n')}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
  const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
 }
}
console.log('64 quota/owner/regional/default/pending/applied mock plans passed. '+work);
