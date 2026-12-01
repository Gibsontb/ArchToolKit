/** Actual Terraform mock plans; no license creation, discovery, association or grants in AWS. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_LICENSEMANAGER_SERVICE as blueprint} from '../src/cloud/aws-licensemanager-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'licensemanager-plan-')),account='123456789012',name='approved-entitlement';
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const[index,type]of ['vCPU','Instance','Core','Socket'].entries())for(const[mode,limit]of ['soft','hard'].entries()){
 const region=['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1','us-east-1','us-gov-west-1'][index*2+mode],directory=join(work,type+'-'+limit);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,account,name,type,limit,count:'256',min_cores:'8',max_cores:'32',min_sockets:'1',max_sockets:'4',min_vcpus:'4',max_vcpus:'64',affinity:'90',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 for(const[file,body]of Object.entries(result.files))if(file.endsWith('.tf'))writeFileSync(join(directory,file),body);
 const config=JSON.parse(result.files['LICENSE-CONFIG.json']),arn=config.prefix+'a'.repeat(32);
 writeFileSync(join(directory,'license.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_iam_role" { defaults = { arn = "${config.roleArn}" } }
}
${[['licensing',arn,account],['badarn',arn.replace(account,'000000000000'),account],['badowner',arn,'000000000000']].map(([alias,groupArn,owner])=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_licensemanager_license_configuration" { defaults = { arn = "${groupArn}", owner_account_id = "${owner}" } }
}`).join('\n')}
run "manual_entitlement" {
 command = plan
 assert {
  condition = aws_licensemanager_license_configuration.configured.license_counting_type == "${type}" && aws_licensemanager_license_configuration.configured.license_count == 256 && aws_licensemanager_license_configuration.configured.license_count_hard_limit == ${limit==='hard'} && toset(aws_licensemanager_license_configuration.configured.license_rules) == toset(${JSON.stringify(config.rules)})
  error_message = "Require the exact purchased units, limit mode and approved rule set."
 }
}
${[['foreign_caller','data.aws_caller_identity.current','account_id','000000000000'],['foreign_role','data.aws_iam_role.license_manager','arn',config.roleArn.replace(account,'000000000000')]].map(([label,target,key,value])=>`run "${label}" {
 command = plan
 override_data {
  target = ${target}
  values = { ${key} = "${value}" }
 }
 expect_failures = [aws_licensemanager_license_configuration.configured]
}`).join('\n')}
${['badarn','badowner'].map(alias=>`run "${alias}" {
 command = plan
 providers = { aws = aws, aws.licensing = aws.${alias} }
 expect_failures = [aws_licensemanager_license_configuration.configured]
}`).join('\n')}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
  const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
 }
}
console.log('40 entitlement/rules/caller/core-role/ARN/owner mock plans passed. '+work);
