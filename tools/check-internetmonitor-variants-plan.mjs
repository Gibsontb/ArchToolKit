/** Real mocked plans for traffic caps, positive fractional thresholds and existing attachment guards. */
import {AWS_INTERNETMONITOR_SERVICE as b} from '../src/cloud/aws-internetmonitor-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {hcl} from '../src/terraform/blueprints/migration/common.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cases=[];let plans=0;
const profiles=[{percentage:1,cities:1,availability:0.125,performance:0.125},{percentage:37,cities:500000,availability:99.5,performance:0.25},{percentage:100,cities:500,availability:95,performance:95},{percentage:100,cities:500000,availability:100,performance:100}];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const[index,profile]of profiles.entries()){
 const account='123456789012',ids=Array.from({length:index%2?10:1},(_,i)=>'vpc-'+String(i+1).padStart(17,'0'));
 const result=b.build({...defaultValues(b),aws_region:region,account,name:'approved-internet',vpcs:ids.join(','),approved:true,...profile});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 const vpc={owner_id:account,state:'available'},gateway={owner_id:account,attachments:[{vpc_id:ids[0],state:'available'}]};
 let tests='mock_provider "aws" {}\nmock_provider "aws" {\nalias = "internet"\noverride_during = plan\nmock_data "aws_caller_identity" { defaults = { account_id = "'+account+'" } }\nmock_data "aws_vpc" { defaults = '+hcl(vpc)+' }\nmock_data "aws_internet_gateway" { defaults = '+hcl(gateway)+' }\n}\nrun "exact_coverage_and_thresholds" {\ncommand = plan\nassert {\ncondition = aws_internetmonitor_monitor.configured.status == "ACTIVE" && length(aws_internetmonitor_monitor.configured.resources) == '+ids.length+' && aws_internetmonitor_monitor.configured.traffic_percentage_to_monitor == '+profile.percentage+' && aws_internetmonitor_monitor.configured.max_city_networks_to_monitor == '+profile.cities+' && aws_internetmonitor_monitor.configured.health_events_config[0].availability_score_threshold == '+profile.availability+' && aws_internetmonitor_monitor.configured.health_events_config[0].performance_score_threshold == '+profile.performance+'\nerror_message = "Keep source count/integer coverage caps and exact decimal/zero overall health thresholds."\n}\n}\n';plans++;
 if(index===0)for(const[id,target,values]of [['owner','data.aws_caller_identity.current',{account_id:'000000000000'}],['vpc_owner','data.aws_vpc.selected_0',{...vpc,owner_id:'000000000000'}],['vpc_state','data.aws_vpc.selected_0',{...vpc,state:'pending'}],['gateway_owner','data.aws_internet_gateway.existing',{...gateway,owner_id:'000000000000'}],['gateway_detaching','data.aws_internet_gateway.existing',{...gateway,attachments:[{vpc_id:ids[0],state:'detaching'}]}],['gateway_other_vpc','data.aws_internet_gateway.existing',{...gateway,attachments:[{vpc_id:'vpc-abcdef12',state:'available'}]}],['gateway_detached','data.aws_internet_gateway.existing',{...gateway,attachments:[]}]]){
  tests+='run "reject_'+id+'" {\ncommand = plan\noverride_data {\ntarget = '+target+'\nvalues = '+hcl(values)+'\n}\nexpect_failures = [aws_internetmonitor_monitor.configured]\n}\n';plans++;
 }
 cases.push({id:region.replaceAll('-','_')+'_'+index,files:result.files,tests});
}
console.log(plans+' mocked plans passed: '+runMockServicePlans('internetmonitor-variants',cases));
