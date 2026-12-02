/** Actual Terraform plans with mock AWS providers; no AWS calls. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_PROFILER_SERVICE as blueprint} from '../src/cloud/aws-profiler-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'profiler-plan-')),account='123456789012',name='migration-pilot';
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const region of ['us-east-1','us-east-2','us-west-2'])for(const platform of ['Default','AWSLambda']){
 const directory=join(work,region+'-'+platform);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,account,name,platform,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 for(const[file,body]of Object.entries(result.files))if(file.endsWith('.tf'))writeFileSync(join(directory,file),body);
 const arn='arn:aws:codeguru-profiler:'+region+':'+account+':profilingGroup/'+name;
 writeFileSync(join(directory,'profiler.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
}
mock_provider "aws" {
 alias = "profiler"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_resource "aws_codeguruprofiler_profiling_group" { defaults = { arn = "${arn}" } }
}
mock_provider "aws" {
 alias = "foreign"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_resource "aws_codeguruprofiler_profiling_group" { defaults = { arn = "${arn.replace(account,'000000000000')}" } }
}
run "disabled_group" {
 command = plan
 assert {
  condition = aws_codeguruprofiler_profiling_group.configured.agent_orchestration_config[0].profiling_enabled == false && aws_codeguruprofiler_profiling_group.configured.compute_platform == "${platform}" && aws_codeguruprofiler_profiling_group.configured.name == "${name}"
  error_message = "Require a disabled group with exact selected identity and platform."
 }
}
run "foreign_caller" {
 command = plan
 override_data { 
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_codeguruprofiler_profiling_group.configured]
}
run "foreign_group" {
 command = plan
 providers = { aws = aws, aws.profiler = aws.foreign }
 expect_failures = [aws_codeguruprofiler_profiling_group.configured]
}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
  const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
 }
}
console.log('18 generated disabled-group/owner/ARN mock plans passed. '+work);
