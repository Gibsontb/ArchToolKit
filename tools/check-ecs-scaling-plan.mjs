/** Generated ECS CPU scaling mock plans only; no registration, alarms, service role or task changes. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_ECS_SCALING_SERVICE as blueprint} from '../src/cloud/aws-ecs-scaling-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'ecs-scaling-plan-')),account='123456789012',serviceArn='arn:aws:ecs:us-east-1:'+account+':service/existing-cluster/existing-service',targetArn='arn:aws:application-autoscaling:us-east-1:'+account+':scalable-target/0123456789abcdef0123456789abcdef',policyArn='arn:aws:autoscaling:us-east-1:'+account+':scalingPolicy:12345678-abcd-4bcd-8bcd-123456789abc:resource/ecs/service/existing-cluster/existing-service:policyName/migration-cpu',profiles=[];
const mock=(alias,target,policy)=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_resource "aws_appautoscaling_target" { defaults = { arn = "${target}" } }
 mock_resource "aws_appautoscaling_policy" { defaults = { arn = "${policy}" } }
}`;
for(const activation of ['staged','active'])for(const direction of ['out_only','in_out']){
 const profile=activation+'-'+direction;profiles.push(profile);const directory=join(work,profile);mkdirSync(directory);const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-cpu',account,cluster:'existing-cluster',service:'existing-service',activation,direction,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(directory,name),body);
 writeFileSync(join(directory,'scaling.tftest.hcl'),`mock_provider "aws" {}
mock_provider "aws" {
 alias = "metadata"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_ecs_service" { defaults = { arn = "${serviceArn}", desired_count = 2, launch_type = "FARGATE", scheduling_strategy = "REPLICA" } }
}
${mock('scaling',targetArn,policyArn)}
${mock('foreign_target',targetArn.replace(account,'000000000000'),policyArn)}
${mock('foreign_policy',targetArn,policyArn.replace(account,'000000000000'))}
run "approved_scope_and_mode" {
 command = plan
 assert {
  condition = aws_appautoscaling_target.configured.resource_id == "service/existing-cluster/existing-service" && aws_appautoscaling_target.configured.min_capacity == 1 && aws_appautoscaling_target.configured.max_capacity == 4 && aws_appautoscaling_target.configured.suspended_state[0].dynamic_scaling_in_suspended == ${activation==='staged'||direction==='out_only'} && aws_appautoscaling_target.configured.suspended_state[0].dynamic_scaling_out_suspended == ${activation==='staged'} && aws_appautoscaling_target.configured.suspended_state[0].scheduled_scaling_suspended && aws_appautoscaling_policy.configured.target_tracking_scaling_policy_configuration[0].disable_scale_in == ${direction==='out_only'} && aws_appautoscaling_policy.configured.target_tracking_scaling_policy_configuration[0].predefined_metric_specification[0].predefined_metric_type == "ECSServiceAverageCPUUtilization"
  error_message = "Use exact ECS target, bounds, activation, direction and CPU metric."
 }
}
run "foreign_caller" {
 command = plan
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_appautoscaling_target.configured]
}
${[['foreign_service','arn',JSON.stringify(serviceArn.replace(account,'000000000000'))],['ec2_service','launch_type','"EC2"'],['daemon_service','scheduling_strategy','"DAEMON"'],['below_bounds','desired_count','0'],['above_bounds','desired_count','5']].map(([name,field,value])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_ecs_service.existing
  values = { arn = ${field==='arn'?value:JSON.stringify(serviceArn)}, desired_count = ${field==='desired_count'?value:2}, launch_type = ${field==='launch_type'?value:'"FARGATE"'}, scheduling_strategy = ${field==='scheduling_strategy'?value:'"REPLICA"'} }
 }
 expect_failures = [aws_appautoscaling_target.configured]
}`).join('\n')}
${['target','policy'].map(kind=>`run "foreign_${kind}" {
 command = plan
 providers = { aws = aws, aws.metadata = aws.metadata, aws.scaling = aws.foreign_${kind} }
 expect_failures = [aws_appautoscaling_${kind}.configured]
}`).join('\n')}
`);
}
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const profile of profiles)for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const directory=join(work,profile),env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')});const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(command[0]==='test')process.stdout.write(profile+'\n'+(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
}
console.log('Thirty-six generated ECS scaling scope/bounds/mode mock plans passed. '+work);
