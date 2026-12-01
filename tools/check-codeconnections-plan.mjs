/** Modern CodeConnections generated mock plans only; no connection or provider authorization. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CODECONNECTIONS_SERVICE as blueprint} from '../src/cloud/aws-codeconnections-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'codeconnections-plan-')),account='123456789012',arn='arn:aws:codeconnections:us-east-1:'+account+':connection/12345678-abcd-4bcd-8bcd-123456789abc';
const mock=(alias,a,owner)=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_codeconnections_connection" { defaults = { arn = "${a}", owner_account_id = "${owner}", connection_status = "PENDING" } }
}`;
for(const provider of ['GitHub','GitLab','Bitbucket']){
 const directory=join(work,provider);mkdirSync(directory);const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-source',account,provider,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(directory,name),body);
 writeFileSync(join(directory,'connection.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
}
${mock('source',arn,account)}
${mock('foreign_arn',arn.replace(account,'000000000000'),account)}
${mock('foreign_owner',arn,'000000000000')}
run "pending_hosted_provider" {
 command = plan
 assert {
  condition = aws_codeconnections_connection.configured.provider_type == "${provider}" && aws_codeconnections_connection.configured.name == "migration-source" && aws_codeconnections_connection.configured.host_arn == null && aws_codeconnections_connection.configured.connection_status == "PENDING"
  error_message = "Require selected hosted provider without an enterprise host or completed handshake claim."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_codeconnections_connection.configured]
}
${['arn','owner'].map(kind=>`run "foreign_${kind}" {
 command = plan
 providers = { aws = aws, aws.source = aws.foreign_${kind} }
 expect_failures = [aws_codeconnections_connection.configured]
}`).join('\n')}
`);
}
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const provider of ['GitHub','GitLab','Bitbucket'])for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const directory=join(work,provider),env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write(provider+'\n'+(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
}
console.log('Twelve generated CodeConnections provider/owner mock plans passed. '+work);
