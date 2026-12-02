/** Actual generated regional inference-policy mock plans; no model invocation or AWS credentials. */
import {AWS_BEDROCK_SERVICE as b} from '../src/cloud/aws-bedrock-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
import {hcl} from '../src/terraform/blueprints/migration/common.ts';
const cases=[];let plans=0;
for(const region of ['us-east-1','us-gov-west-1'])for(const mode of ['SYNC','STREAM'])for(const guardrail of [false,true])for(const existing of region==='us-east-1'?[false,true]:[false]){
 const partition=region.startsWith('us-gov')?'aws-us-gov':'aws',account='123456789012',role='arn:'+partition+':iam::'+account+':role/team/Application',model='amazon.nova-micro-v1:0',arn='arn:'+partition+':bedrock:'+region+'::foundation-model/'+model,project='arn:aws:bedrock:'+region+':'+account+':project/'+(existing?'proj_approved':'default');
 const values={...defaultValues(b),aws_region:region,name:'approved-inference',role,model,mode,endpoint_mode:'FIPS',...(existing?{project}:{}),...(guardrail?{guardrail:'arn:'+partition+':bedrock:'+region+':'+account+':guardrail/abc123',guardrail_version:'1'}:{})};
 const result=b.build(values);if(result.findings.length)throw Error(JSON.stringify(result.findings));
 const metadata={model_arn:arn,input_modalities:['TEXT'],output_modalities:['TEXT'],inference_types_supported:['ON_DEMAND'],response_streaming_supported:true};
 const expected=[{Effect:'Allow',Action:mode==='STREAM'&&partition==='aws'?['bedrock:InvokeModel','bedrock:InvokeModelWithResponseStream']:[mode==='STREAM'?'bedrock:InvokeModelWithResponseStream':'bedrock:InvokeModel'],Resource:arn},...(partition==='aws'?[{Effect:'Allow',Action:mode==='STREAM'?['bedrock:InvokeModel','bedrock:InvokeModelWithResponseStream','bedrock:GetProject']:['bedrock:InvokeModel','bedrock:GetProject'],Resource:project}]:[]),...(guardrail?[{Effect:'Allow',Action:['bedrock:GetGuardrail','bedrock:ApplyGuardrail'],Resource:values.guardrail}]:[])];
 let tests='mock_provider "aws" {\noverride_during = plan\nmock_data "aws_caller_identity" { defaults = { account_id = "'+account+'" } }\nmock_data "aws_iam_role" { defaults = { arn = "'+role+'" } }\nmock_data "aws_bedrock_foundation_model" { defaults = '+hcl(metadata)+' }\n}\nrun "exact_policy" {\ncommand = plan\nassert {\ncondition = jsonencode(jsondecode(aws_iam_role_policy.inference.policy)) == jsonencode('+hcl({Version:'2012-10-17',Statement:expected})+')\nerror_message = "Model/project/guardrail resources and mode-specific actions must remain exact."\n}\n}\n';plans++;
 if(!guardrail&&!existing)for(const [id,target,override]of [['account','data.aws_caller_identity.current',{account_id:'000000000000'}],['role_path','data.aws_iam_role.selected',{arn:role.replace('/team/','/other/')}],['model_region','data.aws_bedrock_foundation_model.selected',{...metadata,model_arn:arn.replace(region,'us-west-2')}],['input','data.aws_bedrock_foundation_model.selected',{...metadata,input_modalities:['IMAGE']}],['output','data.aws_bedrock_foundation_model.selected',{...metadata,output_modalities:['IMAGE']}],['on_demand','data.aws_bedrock_foundation_model.selected',{...metadata,inference_types_supported:['PROVISIONED']}],...(mode==='STREAM'?[['stream','data.aws_bedrock_foundation_model.selected',{...metadata,response_streaming_supported:false}]]:[])]){
  tests+='run "reject_'+id+'" {\ncommand = plan\noverride_data {\ntarget = '+target+'\nvalues = '+hcl(override)+'\n}\nexpect_failures = [aws_iam_role_policy.inference]\n}\n';plans++;
 }
 cases.push({id:region.replaceAll('-','_')+'_'+mode+'_'+guardrail+'_'+existing,files:result.files,tests});
}
console.log(plans+' mocked plans passed: '+runMockServicePlans('bedrock',cases));
