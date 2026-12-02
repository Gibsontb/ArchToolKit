/** All published regional endpoints/platforms and group-name bounds, metadata-only mock plans. */
import {AWS_PROFILER_SERVICE as b,profilerRegions} from '../src/cloud/aws-profiler-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {hcl} from '../src/terraform/blueprints/migration/common.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cases=[];let plans=0;
for(const region of profilerRegions)for(const platform of ['Default','AWSLambda']){
 const account='123456789012',name=platform==='Default'?'A':'_'+'n'.repeat(254),arn='arn:aws:codeguru-profiler:'+region+':'+account+':profilingGroup/'+name;
 const result=b.build({...defaultValues(b),aws_region:region,account,name,platform,approved:true});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 let tests='mock_provider "aws" {}\nmock_provider "aws" {\nalias = "profiler"\noverride_during = plan\nmock_data "aws_caller_identity" { defaults = { account_id = "'+account+'" } }\nmock_resource "aws_codeguruprofiler_profiling_group" { defaults = { arn = '+JSON.stringify(arn)+' } }\n}\nrun "disabled_exact_scope" {\ncommand = plan\nassert {\ncondition = !aws_codeguruprofiler_profiling_group.configured.agent_orchestration_config[0].profiling_enabled && aws_codeguruprofiler_profiling_group.configured.compute_platform == '+JSON.stringify(platform)+' && aws_codeguruprofiler_profiling_group.configured.name == '+JSON.stringify(name)+' && output.profiling_group_arn == '+JSON.stringify(arn)+'\nerror_message = "Keep exact selected owner/platform/group with explicit disabled orchestration."\n}\n}\n';plans++;
 tests+='run "foreign_caller" {\ncommand = plan\noverride_data {\ntarget = data.aws_caller_identity.current\nvalues = { account_id = "000000000000" }\n}\nexpect_failures = [aws_codeguruprofiler_profiling_group.configured]\n}\n';plans++;
 tests+='run "foreign_group" {\ncommand = plan\noverride_resource {\ntarget = aws_codeguruprofiler_profiling_group.configured\noverride_during = plan\nvalues = '+hcl({arn:arn.replace(account,'000000000000')})+'\n}\nexpect_failures = [aws_codeguruprofiler_profiling_group.configured]\n}\n';plans++;
 cases.push({id:region.replaceAll('-','_')+'_'+platform,files:result.files,tests});
}
console.log(plans+' mocked plans passed: '+runMockServicePlans('profiler-variants',cases));
