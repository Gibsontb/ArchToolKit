/** Actual generated subordinate CA mock plans only; no keys, CSR or CA billing. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_PRIVATECA_SERVICE as blueprint,PCA_PROFILES} from '../src/cloud/aws-privateca-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'privateca-plan-')),account='123456789012',arn='arn:aws:acm-pca:us-east-1:'+account+':certificate-authority/12345678-abcd-4bcd-8bcd-123456789abc';
const defaults={...defaultValues(blueprint),aws_region:'us-east-1',name:'reviewed-subordinate',account,common_name:'Approved Issuing CA G2',organization:'Approved Organization',approved:'true'};
for(const [profile,pair]of Object.entries(PCA_PROFILES)){
 const directory=join(work,profile);mkdirSync(directory);const result=blueprint.build({...defaults,profile});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(directory,name),body);
 writeFileSync(join(directory,'authority.tftest.hcl'),`mock_provider "aws" {
  override_during = plan
  mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 }
 mock_provider "aws" {
  alias = "authority"
  override_during = plan
  mock_resource "aws_acmpca_certificate_authority" { defaults = { arn = "${arn}" } }
 }
 mock_provider "aws" {
  alias = "foreign"
  override_during = plan
  mock_resource "aws_acmpca_certificate_authority" { defaults = { arn = "${arn.replace(account,'000000000000')}" } }
 }
 run "approved_subordinate_profile" {
  command = plan
  assert {
   condition = aws_acmpca_certificate_authority.configured.type == "SUBORDINATE" && aws_acmpca_certificate_authority.configured.certificate_authority_configuration[0].key_algorithm == "${pair.key}" && aws_acmpca_certificate_authority.configured.certificate_authority_configuration[0].signing_algorithm == "${pair.sign}" && aws_acmpca_certificate_authority.configured.key_storage_security_standard == "FIPS_140_2_LEVEL_3_OR_HIGHER" && aws_acmpca_certificate_authority.configured.permanent_deletion_time_in_days == 30
   error_message = "Use approved subordinate profile and protected key/deletion standard."
  }
 }
 run "foreign_caller" {
  command = plan
  override_data {
   target = data.aws_caller_identity.current
   values = { account_id = "000000000000" }
  }
  expect_failures = [aws_acmpca_certificate_authority.configured]
 }
 run "foreign_returned_authority" {
  command = plan
  providers = { aws = aws, aws.authority = aws.foreign }
  expect_failures = [aws_acmpca_certificate_authority.configured]
 }
 `);
}
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const profile of Object.keys(PCA_PROFILES))for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const directory=join(work,profile),env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write(profile+'\n'+(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
}
console.log('Twelve generated Private CA profile/account mock plans passed. '+work);
