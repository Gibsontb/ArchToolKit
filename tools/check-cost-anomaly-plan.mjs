/** Actual provider mock plans; no billing reads, recipient contacts, notifications or AWS writes. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COST_ANOMALY_SERVICE as blueprint} from '../src/cloud/aws-cost-anomaly-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'cost-anomaly-plan-')),account='123456789012',name='migration-cost-alerts',monitor='arn:aws:ce::'+account+':anomalymonitor/abcdef12-1234-4ea0-84cc-918a97d736ef',topic='arn:aws:sns:us-east-1:'+account+':approved-cost-alerts',arn='arn:aws:ce::'+account+':anomalysubscription/12345678-abcd-4bcd-8bcd-123456789abc';
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const frequency of ['DAILY','WEEKLY','IMMEDIATE'])for(const mode of ['absolute','percentage','and','or']){
 const directory=join(work,frequency+'-'+mode);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account,name,monitor,frequency,mode,emails:'billing-owner@example.com,platform-owner@example.com',topic,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 for(const[file,body]of Object.entries(result.files))if(file.endsWith('.tf'))writeFileSync(join(directory,file),body);
 const threshold=mode==='and'||mode==='or'?`length(aws_ce_anomaly_subscription.configured.threshold_expression[0].${mode}) == 2 && toset([for child in aws_ce_anomaly_subscription.configured.threshold_expression[0].${mode} : child.dimension[0].key]) == toset(["ANOMALY_TOTAL_IMPACT_ABSOLUTE", "ANOMALY_TOTAL_IMPACT_PERCENTAGE"])`:`aws_ce_anomaly_subscription.configured.threshold_expression[0].dimension[0].key == "ANOMALY_TOTAL_IMPACT_${mode==='absolute'?'ABSOLUTE':'PERCENTAGE'}" && toset(aws_ce_anomaly_subscription.configured.threshold_expression[0].dimension[0].values) == toset(["${mode==='absolute'?100:40}"])`;
 writeFileSync(join(directory,'anomaly.tftest.hcl'),`mock_provider "aws" {
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_sns_topic" { defaults = { arn = "${topic}" } }
}
${[['billing',arn],['foreign',arn.replace(account,'000000000000')]].map(([alias,resourceArn])=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_ce_anomaly_subscription" { defaults = { arn = "${resourceArn}" } }
}`).join('\n')}
run "exact_alert" {
 command = plan
 assert {
  condition = aws_ce_anomaly_subscription.configured.frequency == "${frequency}" && aws_ce_anomaly_subscription.configured.monitor_arn_list == tolist(["${monitor}"]) && length(aws_ce_anomaly_subscription.configured.subscriber) == ${frequency==='IMMEDIATE'?1:2} && toset([for s in aws_ce_anomaly_subscription.configured.subscriber : s.type]) == toset(["${frequency==='IMMEDIATE'?'SNS':'EMAIL'}"]) && ${threshold}
  error_message = "Require exact existing monitor, channel, recipients and threshold logic."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_ce_anomaly_subscription.configured]
}
run "foreign_subscription" {
 command = plan
 providers = { aws = aws, aws.billing = aws.foreign }
 expect_failures = [aws_ce_anomaly_subscription.configured]
}
${frequency==='IMMEDIATE'?`run "foreign_topic" {
 command = plan
 override_data {
  target = data.aws_sns_topic.existing
  values = { arn = "${topic.replace(account,'000000000000')}" }
 }
 expect_failures = [aws_ce_anomaly_subscription.configured]
}`:''}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
  const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
 }
}
console.log('40 delivery/threshold/caller/subscription/topic mock plans passed. '+work);
