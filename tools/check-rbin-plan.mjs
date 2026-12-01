/** Generated native rule mock plans. No AWS deletion, retention or locks are created. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_RBIN_SERVICE as blueprint} from '../src/cloud/aws-rbin-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'rbin-plan-')),account='123456789012',profiles=[];
for(const type of ['EBS_SNAPSHOT','EC2_IMAGE'])for(const scope of ['tag','region_locked']){
 const profile=type+'-'+scope;profiles.push(profile);const directory=join(work,profile);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-recovery',account,resource_type:type,scope,tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(directory,name),body);
 const arn='arn:aws:rbin:us-east-1:'+account+':rule/Abc123Def45';
 writeFileSync(join(directory,'retention.tftest.hcl'),`mock_provider "aws" {
  override_during = plan
  mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 }
 mock_provider "aws" {
  alias = "retention"
  override_during = plan
  mock_resource "aws_rbin_rule" { defaults = { arn = "${arn}" } }
 }
 mock_provider "aws" {
  alias = "foreign"
  override_during = plan
  mock_resource "aws_rbin_rule" { defaults = { arn = "${arn.replace(account,'000000000000')}" } }
 }
 run "approved_retention_scope" {
  command = plan
  assert {
   condition = aws_rbin_rule.configured.resource_type == "${type}" && aws_rbin_rule.configured.retention_period[0].retention_period_value == 30 && aws_rbin_rule.configured.tags["Name"] == "migration-recovery" && ${scope==='tag'?'length(aws_rbin_rule.configured.resource_tags) == 1 && one(aws_rbin_rule.configured.resource_tags).resource_tag_key == "MigrationWave" && one(aws_rbin_rule.configured.resource_tags).resource_tag_value == "pilot-1" && length(aws_rbin_rule.configured.lock_configuration) == 0':'length(aws_rbin_rule.configured.resource_tags) == 0 && aws_rbin_rule.configured.lock_configuration[0].unlock_delay[0].unlock_delay_value == 14'}
   error_message = "Use the selected resource type, scope, lock and retention."
  }
 }
 run "foreign_caller" {
  command = plan
  override_data {
   target = data.aws_caller_identity.current
   values = { account_id = "000000000000" }
  }
  expect_failures = [aws_rbin_rule.configured]
 }
 run "foreign_returned_rule" {
  command = plan
  providers = { aws = aws, aws.retention = aws.foreign }
  expect_failures = [aws_rbin_rule.configured]
 }
 `);
}
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const profile of profiles)for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const directory=join(work,profile),env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write(profile+'\n'+(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
}
console.log('Twelve generated Recycle Bin scope/type/account mock plans passed. '+work);
