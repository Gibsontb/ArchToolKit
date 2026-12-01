/** Execute generated Auto Scaling HCL with Terraform mock providers, never AWS. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_AUTOSCALING_SERVICE as blueprint} from '../src/cloud/aws-autoscaling-service.ts';
import {hcl} from '../src/terraform/blueprints/migration/common.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'autoscaling-mock-plan-')),account='123456789012',subnet='subnet-0123456789abcdef0',second='subnet-0123456789abcdef1',vpc='vpc-0123456789abcdef0',template='lt-0123456789abcdef0',target='arn:aws:elasticloadbalancing:us-east-1:'+account+':targetgroup/app/0123456789abcdef';
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'application',template,version:7,subnets:subnet+','+second,health:'ELB',targets:target});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const[name,body]of Object.entries(result.files))if(name.endsWith('.tf'))writeFileSync(join(work,name),body);
const defaults={aws_caller_identity:{account_id:account},aws_launch_template:{id:template},aws_subnet:{vpc_id:vpc,ipv6_native:false},aws_lb_target_group:{target_type:'instance',vpc_id:vpc}};
const mock='mock_provider "aws" {\n'+Object.entries(defaults).map(([name,values])=>'mock_data "'+name+'" { defaults = '+hcl(values)+' }').join('\n')+'\n}\n';
const bad=[['different_vpc','data.aws_subnet.selected['+JSON.stringify(second)+']',{vpc_id:'vpc-11111111111111111',ipv6_native:false}],['ipv6_only','data.aws_subnet.selected['+JSON.stringify(subnet)+']',{vpc_id:vpc,ipv6_native:true}],['ip_target','data.aws_lb_target_group.selected['+JSON.stringify(target)+']',{target_type:'ip',vpc_id:vpc}],['other_target_vpc','data.aws_lb_target_group.selected['+JSON.stringify(target)+']',{target_type:'instance',vpc_id:'vpc-11111111111111111'}],['other_account','data.aws_caller_identity.current',{account_id:'000000000000'}]];
const assertions=[['aws_autoscaling_group.configured.launch_template[0].version == "7"','Numeric launch template version must remain pinned.'],['aws_autoscaling_group.configured.min_size == 2 && aws_autoscaling_group.configured.desired_capacity == 2 && aws_autoscaling_group.configured.max_size == 4','Capacity bounds changed.'],['aws_autoscaling_group.configured.health_check_type == "ELB"','ELB health was lost.'],['aws_autoscaling_group.configured.instance_refresh[0].preferences[0].auto_rollback == true && aws_autoscaling_group.configured.instance_refresh[0].preferences[0].skip_matching == true','Refresh settings changed.'],['aws_autoscaling_group.configured.instance_refresh[0].preferences[0].max_healthy_percentage - aws_autoscaling_group.configured.instance_refresh[0].preferences[0].min_healthy_percentage <= 100','AWS refresh healthy bounds differ by more than 100.'],['aws_autoscaling_policy.cpu.target_tracking_configuration[0].predefined_metric_specification[0].predefined_metric_type == "ASGAverageCPUUtilization" && aws_autoscaling_policy.cpu.target_tracking_configuration[0].target_value == 60','CPU tracking changed.']];
writeFileSync(join(work,'placement.tftest.hcl'),mock+'\nrun "valid" {\n command = plan\n'+assertions.map(([condition,message])=>'assert {\n condition = '+condition+'\n error_message = '+JSON.stringify(message)+'\n}').join('\n')+'\n}\n'+bad.map(([name,target,values])=>'run "'+name+'" {\ncommand = plan\noverride_data {\ntarget = '+target+'\nvalues = '+hcl(values)+'\n}\nexpect_failures = [aws_autoscaling_group.configured]\n}\n').join('\n'));
const cache=join(WORK_CACHE,'autoscaling-mock-provider-cache');mkdirSync(cache,{recursive:true});
const env=terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),terraform=process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe');
for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
 const check=spawnSync(terraform,['-chdir='+work,...command],{env,encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
 writeFileSync(join(work,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));
 if(command[0]==='test')process.stdout.write((check.stdout||'')+(check.stderr||''));
 if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(work,command[0]+'.log'));
}
console.log('Six Auto Scaling mock-provider plan cases passed; no AWS plan/apply. '+work);
