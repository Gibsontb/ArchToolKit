/** Generated CodeArtifact mock plans only: no grants, tokens or package transfers. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CODEARTIFACT_SERVICE as blueprint} from '../src/cloud/aws-codeartifact-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'codeartifact-plan-')),account='123456789012',key='arn:aws:kms:us-east-1:'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',domainArn='arn:aws:codeartifact:us-east-1:'+account+':domain/migration-packages',repoArn='arn:aws:codeartifact:us-east-1:'+account+':repository/migration-packages/approved-pilot';
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',domain:'migration-packages',repository:'approved-pilot',account,key,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(work,name),body);
const provider=(alias,darn,rarn)=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_codeartifact_domain" { defaults = { arn = "${darn}", owner = "${account}" } }
 mock_resource "aws_codeartifact_repository" { defaults = { arn = "${rarn}", administrator_account = "${account}" } }
}`;
const keyValues={arn:key,key_manager:'CUSTOMER',key_state:'Enabled',key_spec:'SYMMETRIC_DEFAULT',key_usage:'ENCRYPT_DECRYPT'};
const attrs=obj=>Object.entries(obj).map(([k,v])=>k+' = '+JSON.stringify(v)).join(', ');
writeFileSync(join(work,'artifact.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_kms_key" { defaults = { ${attrs(keyValues)} } }
}
${provider('artifacts',domainArn,repoArn)}
${provider('foreign_domain',domainArn.replace(account,'000000000000'),repoArn)}
${provider('foreign_repository',domainArn,repoArn.replace(account,'000000000000'))}
run "empty_customer_key_staging" {
 command = plan
 assert {
  condition = aws_codeartifact_domain.configured.encryption_key == "${key}" && aws_codeartifact_repository.configured.domain == "migration-packages" && aws_codeartifact_repository.configured.domain_owner == "${account}" && length(aws_codeartifact_repository.configured.upstream) == 0 && length(aws_codeartifact_repository.configured.external_connections) == 0
  error_message = "Retain customer encryption and empty/no-upstream scope."
 }
}
run "wrong_owner" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_codeartifact_domain.configured]
}
${[['wrong_key','arn','other'],['disabled_key','key_state','Disabled'],['managed_key','key_manager','AWS'],['asymmetric_key','key_spec','RSA_2048'],['signing_key','key_usage','SIGN_VERIFY']].map(([name,field,value])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_kms_key.existing
  values = { ${attrs({...keyValues,[field]:value})} }
 }
 expect_failures = [aws_codeartifact_domain.configured]
}`).join('\n')}
${['domain','repository'].map(kind=>`run "foreign_${kind}" {
 command = plan
 providers = { aws = aws, aws.artifacts = aws.foreign_${kind} }
 expect_failures = [aws_codeartifact_${kind}.configured]
}`).join('\n')}
`);
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+work,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(work,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(work,command[0]+'.log'));
}
console.log('Nine generated CodeArtifact scope/key/account mock plans passed. '+work);
