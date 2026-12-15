/** Current JobTemplate SDK-model/Stubber and CFN proof; blocked sockets, no device/job operations. */
import {mkdtempSync,writeFileSync} from 'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';
import{WORK_TMP}from'./work.mjs';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{IOT_TEMPLATE_FIXTURE}from'../src/testing/iot-job-template-fixture.ts';
const root=mkdtempSync(join(WORK_TMP,'iot-template-sdk-')),b=awsCloudFormationBuild('AWS::IoT::JobTemplate');await b.load();
for(const region of ['us-east-1','us-west-2']){const r=b.build({...IOT_TEMPLATE_FIXTURE,aws_region:region},'template');if(r.findings.length)throw Error(JSON.stringify(r.findings));for(const[n,t]of Object.entries(r.files))writeFileSync(join(root,region+'-'+n),t);}
writeFileSync(join(root,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE']);sys.path.insert(0,os.environ['CFN_LINT_SITE'])
import boto3,cfnlint.api
from botocore.stub import Stubber
from botocore.validate import validate_parameters
root=Path(__file__).parent
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
count=0;reads=0
for region in ('us-east-1','us-west-2'):
 module=runpy.run_path(str(root/(region+'-INSPECT.py')));base=json.loads((root/(region+'-IOT-JOB-TEMPLATE-SETUP.json')).read_text());r=base['request'];arn='arn:aws:iot:'+region+':'+base['account']+':jobtemplate/'+r['jobTemplateId']
 matches=cfnlint.api.lint((root/(region+'-template.json')).read_text(),regions=[region]);assert not matches,str(matches)
 session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=region)
 sts=session.client('sts',endpoint_url='https://sts.'+region+'.amazonaws.com');iot=session.client('iot',endpoint_url='https://iot.'+region+'.amazonaws.com')
 validate_parameters(r,iot.meta.service_model.operation_model('CreateJobTemplate').input_shape)
 class Session:
  def client(self,name,**kw):
   assert kw['region_name']==region and kw['endpoint_url']=='https://'+name+'.'+region+'.amazonaws.com'
   c=kw['config'];assert c.ignore_configured_endpoint_urls and c.use_fips_endpoint is False and c.use_dualstack_endpoint is False and c.retries['total_max_attempts']==1
   return {'sts':sts,'iot':iot}[name]
 def run(mode,response=None,error=None,caller=None,expect=None):
  global count,reads
  with Stubber(sts) as s,Stubber(iot) as t:
   s.add_response('get_caller_identity',{'Account':caller or base['account'],'Arn':'arn:aws:iam::'+base['account']+':user/synthetic','UserId':'synthetic'},{});reads+=1
   if not caller:
    if error:t.add_client_error('describe_job_template',service_error_code=error,expected_params={'jobTemplateId':r['jobTemplateId']})
    else:t.add_response('describe_job_template',response,{'jobTemplateId':r['jobTemplateId']})
    reads+=1
   try:result=module['inspect'](base,mode,Session())
   except (ValueError,Exception) as e:
    if not expect:raise
   else:
    assert not expect
    assert result['readOnly'] and result['deviceOperationPerformed'] is False
    assert 'document' not in result
   s.assert_no_pending_responses();t.assert_no_pending_responses();count+=1
 run('preflight',error='ResourceNotFoundException')
 status={**r,'jobTemplateArn':arn,'createdAt':1700000000}
 run('status',status)
 run('preflight',status,expect=True)
 run('status',{**status,'jobTemplateArn':arn+'wrong'},expect=True)
 run('status',{**status,'document':'{}'},expect=True)
 run('status',{**status,'maintenanceWindows':[]},expect=True)
 run('status',error='ResourceNotFoundException',expect=True)
 run('preflight',error='AccessDeniedException',expect=True)
 run('status',caller='999999999999',expect=True)
 class NoClient:
  def client(self,*a,**k):raise AssertionError('Invalid configuration loaded credentials/client')
 patches=[('region','us-gov-west-1'),('account','123'),('authorization','')]
 for key,value in patches:
  c=copy.deepcopy(base);c[key]=value
  try:module['inspect'](c,'preflight',NoClient())
  except ValueError:count+=1
  else:raise AssertionError(key)
 for key,value in [('targets',[]),('documentSource','https://example.invalid/a'),('jobTemplateId','bad/id'),('description','bad\u200b'),('document','{"a":1,"a":2}'),('document','{"a":NaN}'),('document','{"x":"'+('é'*20000)+'"}'),('jobExecutionsRolloutConfig',{'maximumPerMinute':True}),('jobExecutionsRetryConfig',{'criteriaList':[{'failureType':'ALL','numberOfRetries':11}]}),('abortConfig',{'criteriaList':[{'failureType':'ALL','action':'CANCEL','thresholdPercentage':10,'minNumberOfExecutedThings':101}]}),('timeoutConfig',{'inProgressTimeoutInMinutes':0})]:
  c=copy.deepcopy(base);c['request'][key]=value
  try:module['inspect'](c,'preflight',NoClient())
  except ValueError:count+=1
  else:raise AssertionError(key)
 try:module['inspect'](base,'create',NoClient())
 except ValueError:count+=1
 else:raise AssertionError('Unknown mode')
 try:module['parse']('{"v":1,"v":2}')
 except ValueError:count+=1
 else:raise AssertionError('Duplicate config key')
report={'sdk':boto3.__version__,'scenarios':count,'modeledReadCalls':reads,'regions':['us-east-1','us-west-2'],'createJobTemplateInputModelValid':True,'cfnLintFindings':0,'networkDisabled':True,'deviceOrJobOperations':0,'scope':'Inline reusable template only; all rates/artifacts/devices and live deployment unverified'}
(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(root,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),CFN_LINT_SITE:resolve('.work/tmp/cfn-lint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(result.status!==0)throw Error(result.stdout+'\n'+result.stderr);console.log(result.stdout.trim());console.log(root);
