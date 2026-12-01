/** Generated scoped analysis mock plans; no enrollment, preferences or workload changes in AWS. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COMPUTEOPTIMIZER_SERVICE as blueprint} from '../src/cloud/aws-computeoptimizer-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'computeoptimizer-plan-')),account='123456789012',instance='i-0123456789abcdef0',arn='arn:aws:ec2:us-east-1:'+account+':instance/'+instance;
for(const history of ['baseline','enhanced']){
 const directory=join(work,history);mkdirSync(directory);const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account,instance,history,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(directory,name),body);
 writeFileSync(join(directory,'analysis.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_instance" { defaults = { arn = "${arn}", instance_state = "running", tags = {} } }
}
mock_provider "aws" {
 alias = "analysis"
 override_during = plan
}
run "scoped_history" {
 command = plan
 assert {
  condition = aws_computeoptimizer_recommendation_preferences.configured.resource_type == "Ec2Instance" && aws_computeoptimizer_recommendation_preferences.configured.scope[0].name == "ResourceArn" && aws_computeoptimizer_recommendation_preferences.configured.scope[0].value == "${arn}" && aws_computeoptimizer_recommendation_preferences.configured.enhanced_infrastructure_metrics == "${history==='enhanced'?'Active':'Inactive'}" && aws_computeoptimizer_recommendation_preferences.configured.look_back_period == "${history==='enhanced'?'DAYS_93':'DAYS_14'}"
  error_message = "Require exact instance and selected baseline/enhanced history."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_computeoptimizer_recommendation_preferences.configured]
}
${[['foreign_instance','arn',JSON.stringify(arn.replace(account,'000000000000'))],['auto_scaling','tags','{ "aws:autoscaling:groupName" = "managed" }'],['terminated','instance_state','"terminated"'],['stopped','instance_state','"stopped"'],['untagged','tags','null']].map(([name,field,value])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_instance.existing
  values = { arn = ${field==='arn'?value:JSON.stringify(arn)}, instance_state = ${field==='instance_state'?value:'"running"'}, tags = ${field==='tags'?value:'{}'} }
 }
 ${['stopped','untagged'].includes(name)?'':'expect_failures = [aws_computeoptimizer_recommendation_preferences.configured]'}
}`).join('\n')}
`);
}
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const history of ['baseline','enhanced'])for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const directory=join(work,history),env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write(history+'\n'+(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
}
console.log('Fourteen generated Compute Optimizer history/owner/standalone mock plans passed. '+work);
