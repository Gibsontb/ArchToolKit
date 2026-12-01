/** Actual AWS provider mock plans, never live apply or traffic/DNS operations. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_SERVICE as b} from '../src/cloud/aws-arc-service.ts';import {terraformEnv} from './terraform-init.mjs';import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-plan-')),account='123456789012',cluster='arn:aws:route53-recovery-control::'+account+':cluster/12345678-abcd-4bcd-8bcd-123456789abc',panel='arn:aws:route53-recovery-control::'+account+':controlpanel/'+'a'.repeat(32),primary=panel+'/routingcontrol/'+'b'.repeat(32),secondary=panel+'/routingcontrol/'+'c'.repeat(32),cache=join(WORK_CACHE,'service-provider-cache');mkdirSync(cache,{recursive:true});
for(const cluster_mode of ['NEW','EXISTING']){
 const dir=join(work,cluster_mode);mkdirSync(dir);const r=b.build({...defaultValues(b),aws_region:'us-west-2',account,name:'payments',cluster_mode,cluster,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));for(const [file,body]of Object.entries(r.files))if(file.endsWith('.tf'))writeFileSync(join(dir,file),body);
 const overrides=`override_resource {\n target = aws_route53recoverycontrolconfig_routing_control.primary\n override_during = plan\n values = { arn = "${primary}" }\n}\noverride_resource {\n target = aws_route53recoverycontrolconfig_routing_control.secondary\n override_during = plan\n values = { arn = "${secondary}" }\n}`;
 writeFileSync(join(dir,'foundation.tftest.hcl'),`mock_provider "aws" {}
mock_provider "aws" {
 alias = "arc"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_resource "aws_route53recoverycontrolconfig_cluster" { defaults = { arn = "${cluster}" } }
 mock_resource "aws_route53recoverycontrolconfig_control_panel" { defaults = { arn = "${panel}" } }
}
run "scoped_foundation" {
 command = plan
 ${overrides}
 assert {
  condition = aws_route53recoverycontrolconfig_control_panel.configured.cluster_arn == "${cluster}" && aws_route53recoverycontrolconfig_routing_control.primary.name == "payments-primary" && aws_route53recoverycontrolconfig_routing_control.secondary.name == "payments-secondary"
  error_message = "Require the exact cluster and distinct intended controls."
 }
 assert {
  condition = aws_route53recoverycontrolconfig_safety_rule.at_most_one.rule_config[0].type == "ATLEAST" && aws_route53recoverycontrolconfig_safety_rule.at_most_one.rule_config[0].threshold == 2 && aws_route53recoverycontrolconfig_safety_rule.at_most_one.rule_config[0].inverted && toset(aws_route53recoverycontrolconfig_safety_rule.at_most_one.asserted_controls) == toset(["${primary}","${secondary}"])
  error_message = "Foundation must prevent both controls ON, while permitting bootstrap all-OFF."
 }
 assert {
  condition = aws_route53_health_check.primary.type == "RECOVERY_CONTROL" && aws_route53_health_check.secondary.type == "RECOVERY_CONTROL" && aws_route53_health_check.primary.routing_control_arn == "${primary}" && aws_route53_health_check.secondary.routing_control_arn == "${secondary}"
  error_message = "Each health check must use its own exact routing control."
 }
}
run "foreign_caller" {
 command = plan
 ${overrides}
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_route53recoverycontrolconfig_control_panel.configured]
}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){const run=spawnSync(process.env.TERRAFORM_PATH??resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+dir,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(dir,command[0]+'.log'),(run.stdout??'')+(run.stderr??''));if(run.error)throw run.error;if(run.status!==0)throw Error('Inspect '+join(dir,command[0]+'.log'));}
}
console.log('Four actual provider mock plans passed across new/existing cluster foundations, including foreign caller refusal. '+work);
