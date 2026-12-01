/** Native generated Resource Explorer mock plans; no index, service role or search. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_RESOURCE_EXPLORER_SERVICE as blueprint} from '../src/cloud/aws-resource-explorer-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'resource-explorer-plan-')),account='123456789012',prefix='arn:aws:resource-explorer-2:us-east-1:'+account+':',uuid='12345678-abcd-4bcd-8bcd-123456789abc',index=prefix+'index/'+uuid,view=prefix+'view/migration-inventory/'+uuid;
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-inventory',account,tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(work,name),body);
const provider=(alias,i,v)=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_resourceexplorer2_index" { defaults = { arn = "${i}" } }
 mock_resource "aws_resourceexplorer2_view" { defaults = { arn = "${v}" } }
}`;
writeFileSync(join(work,'inventory.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
}
${provider('inventory',index,view)}
${provider('foreign_index',index.replace(account,'000000000000'),view)}
${provider('foreign_view',index,view.replace(account,'000000000000'))}
run "local_scoped_nondefault" {
 command = plan
 assert {
  condition = aws_resourceexplorer2_index.configured.type == "LOCAL" && !aws_resourceexplorer2_view.configured.default_view && aws_resourceexplorer2_view.configured.scope == "arn:aws:iam::${account}:root" && aws_resourceexplorer2_view.configured.filters[0].filter_string == "service:ec2 region:us-east-1 tag:MigrationWave=pilot-1" && aws_resourceexplorer2_view.configured.included_property[0].name == "tags"
  error_message = "Require LOCAL index and explicit nondefault tag view."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_resourceexplorer2_index.configured]
}
${['index','view'].map(kind=>`run "foreign_${kind}" {
 command = plan
 providers = { aws = aws, aws.inventory = aws.foreign_${kind} }
 expect_failures = [aws_resourceexplorer2_${kind}.configured]
}`).join('\n')}
`);
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+work,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(work,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(work,command[0]+'.log'));
}
console.log('Four generated Resource Explorer type/filter/account mock plans passed. '+work);
