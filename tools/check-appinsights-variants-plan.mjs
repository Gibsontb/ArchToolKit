/** Region/count/instance-scope actual Terraform mock plans; no guest instrumentation. */
import{AWS_APPINSIGHTS_SERVICE as b}from'../src/cloud/aws-appinsights-service.ts';
import{defaultValues}from'../src/kit/blueprint.ts';
import{hcl}from'../src/terraform/blueprints/migration/common.ts';
import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];let plans=0;
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const count of [1,20]){
 const account='123456789012',partition=region.startsWith('us-gov')?'aws-us-gov':'aws',ids=Array.from({length:count},(_,i)=>'i-'+String(i+1).padStart(17,'0'));
 const result=b.build({...defaultValues(b),aws_region:region,account,group:'reviewed-compute',instances:ids.join(','),tag_key:'MonitoringScope',tag_value:'reviewed-compute',approved:true});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 const instance=id=>({arn:'arn:'+partition+':ec2:'+region+':'+account+':instance/'+id,instance_state:'running',iam_instance_profile:'approved-profile',tags:{MonitoringScope:'reviewed-compute'}});
 const overrides=ids.map((id,i)=>'override_data {\ntarget = data.aws_instance.selected_'+i+'\nvalues = '+hcl(instance(id))+'\n}\n').join('');
 let tests='mock_provider "aws" {}\nmock_provider "aws" {\nalias = "monitoring"\noverride_during = plan\nmock_data "aws_caller_identity" { defaults = { account_id = "'+account+'" } }\n}\nrun "approved_scope" {\ncommand = plan\n'+overrides+'assert {\ncondition = aws_applicationinsights_application.configured.auto_create && !aws_applicationinsights_application.configured.auto_config_enabled && aws_applicationinsights_application.configured.cwe_monitor_enabled && !aws_applicationinsights_application.configured.ops_center_enabled && aws_applicationinsights_application.configured.resource_group_name == "reviewed-compute"\nerror_message = "Keep the approved initial scope without future automatic discovery or OpsCenter."\n}\n}\n';plans++;
 if(count===1)for(const[id,values]of [['foreign_owner',{arn:instance(ids[0]).arn.replace(account,'000000000000')}],['stopped',{instance_state:'stopped'}],['empty_profile',{iam_instance_profile:''}],['null_profile',{iam_instance_profile:null}],['missing_tag',{tags:{}}],['changed_tag',{tags:{MonitoringScope:'other'}}],['asg_member',{tags:{MonitoringScope:'reviewed-compute','aws:autoscaling:groupName':'unreviewed'}}]]){
  tests+='run "reject_'+id+'" {\ncommand = plan\noverride_data {\ntarget = data.aws_instance.selected_0\nvalues = '+hcl({...instance(ids[0]),...values})+'\n}\nexpect_failures = [aws_applicationinsights_application.configured]\n}\n';plans++;
 }
 cases.push({id:region.replaceAll('-','_')+'_'+count,files:result.files,tests});
}
console.log(plans+' mocked plans passed: '+runMockServicePlans('appinsights-variants',cases));
