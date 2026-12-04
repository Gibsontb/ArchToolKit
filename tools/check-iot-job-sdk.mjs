/** Actual SDK models and offline CFN lint, dummy credentials, blocked sockets. */
import {mkdtempSync,readFileSync,writeFileSync} from 'node:fs';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {WORK_TMP} from './work.mjs';import {awsCloudFormationBuild} from '../src/cloud/aws-cloudformation-builds.ts';
const fixture=Function('return ('+readFileSync('src/cloud/aws-iot-job-service.test.ts','utf8').match(/export const IOT_JOB_SETUP_FIXTURE=(\{[^\n]+\});/)[1]+')')();
const root=mkdtempSync(join(WORK_TMP,'iot-job-sdk-')),b=awsCloudFormationBuild('AWS::IoT::Job');await b.load();const result=b.build(fixture,'pilot');if(result.findings.length)throw Error(JSON.stringify(result.findings));for(const[n,t]of Object.entries(result.files))writeFileSync(join(root,n),t);
writeFileSync(join(root,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE']);sys.path.insert(0,os.environ['CFN_LINT_SITE'])
import boto3,cfnlint.api
from botocore.stub import Stubber
from botocore.validate import validate_parameters
root=Path(__file__).parent
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
module=runpy.run_path(str(root/'INSPECT.py'));base=json.loads((root/'IOT-JOB-SETUP.json').read_text());count=0
matches=cfnlint.api.lint((root/'template.json').read_text(),regions=['us-east-1']);assert not matches,str(matches)
session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=base['region'])
sts=session.client('sts',endpoint_url='https://sts.us-east-1.amazonaws.com');iot=session.client('iot',endpoint_url='https://iot.us-east-1.amazonaws.com')
validate_parameters(base['request'],iot.meta.service_model.operation_model('CreateJob').input_shape)
class Session:
 def client(self,name,**kw):
  assert kw['region_name']=='us-east-1';assert kw['endpoint_url']=='https://'+name+'.us-east-1.amazonaws.com';assert kw['config'].use_fips_endpoint is False and kw['config'].use_dualstack_endpoint is False;assert kw['config'].ignore_configured_endpoint_urls is True;assert kw['config'].connect_timeout==5 and kw['config'].read_timeout==10;assert kw['config'].retries=={'total_max_attempts':1}
  return sts if name=='sts' else iot
def case(mode,kind):
 global count
 count+=1;s=Stubber(sts);i=Stubber(iot)
 s.add_response('get_caller_identity',{'Account':'999999999999' if kind=='caller' else base['account'],'Arn':'arn:aws:iam::123456789012:user/Synthetic','UserId':'synthetic'},{} )
 if kind!='caller':
  i.add_response('describe_thing',{'thingName':'SyntheticThing','thingArn':base['request']['targets'][0] if kind!='thing' else base['request']['targets'][0]+'wrong'},{'thingName':'SyntheticThing'})
 if kind not in ('caller','thing'):
  if kind in ('absent','denied'):i.add_client_error('describe_job',service_error_code='ResourceNotFoundException' if kind=='absent' else 'AccessDeniedException',expected_params={'jobId':base['request']['jobId']})
  else:
   r=base['request'];job={k:copy.deepcopy(r[k]) for k in ('jobId','targets','targetSelection','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig')};job.update(jobArn='arn:aws:iot:us-east-1:123456789012:job/'+r['jobId'],status='IN_PROGRESS')
   if kind=='drift':job['timeoutConfig']['inProgressTimeoutInMinutes']=11
   i.add_response('describe_job',{'job':job},{'jobId':r['jobId']})
   if mode=='status' and kind!='drift':
    item={'thingArn':r['targets'][0],'jobExecutionSummary':{'status':'SUCCEEDED','executionNumber':1}}
    p={'executionSummaries':[item]}
    if kind in ('repeat','duplicate'):p['nextToken']='next'
    i.add_response('list_job_executions_for_job',p,{'jobId':r['jobId'],'maxResults':250})
    if kind in ('repeat','duplicate'):i.add_response('list_job_executions_for_job',{'executionSummaries':[] if kind=='repeat' else [item],'nextToken':'next'}, {'jobId':r['jobId'],'maxResults':250,'nextToken':'next'})
 with s,i:
  if (mode,kind) in (('preflight','absent'),('status','ok')):
   result=module['inspect'](copy.deepcopy(base),mode,Session());assert result['readOnly'];
   if mode=='status':assert result['executionCounts']=={'SUCCEEDED':1}
  else:
   try:module['inspect'](copy.deepcopy(base),mode,Session())
   except Exception:pass
   else:raise AssertionError((mode,kind))
  s.assert_no_pending_responses();i.assert_no_pending_responses()
for mode,kind in [('preflight','absent'),('preflight','ok'),('preflight','denied'),('preflight','caller'),('preflight','thing'),('status','ok'),('status','absent'),('status','drift'),('status','repeat'),('status','duplicate')]:case(mode,kind)
class NoSession:
 def client(self,*a,**k):raise AssertionError('Client created before validation')
for key,value in [('account','123'),('region','us-gov-west-1'),('version',True)]:
 count+=1;c=copy.deepcopy(base);c[key]=value
 try:module['inspect'](c,'preflight',NoSession())
 except ValueError:pass
 else:raise AssertionError(key)
for key,value in [('targetSelection','CONTINUOUS'),('targets',base['request']['targets']*2),('document','[]'),('document','{"a":1,"a":2}'),('document','{"a":NaN}'),('document','{"a":Infinity}'),('document','{"a":1e999}'),('timeoutConfig',{'inProgressTimeoutInMinutes':True}),('jobExecutionsRetryConfig',{'criteriaList':[{'failureType':'ALL','numberOfRetries':11}]})]:
 count+=1;c=copy.deepcopy(base);c['request'][key]=value
 try:module['inspect'](c,'preflight',NoSession())
 except ValueError:pass
 else:raise AssertionError(key)
oversized=root/'oversized-config.json';oversized.write_bytes(b' '*262145)
try:module['read_config'](oversized)
except ValueError:count+=1
else:raise AssertionError('Unbounded config read')
report={'sdk':boto3.__version__,'scenarios':count,'createJobModelValid':True,'cfnLintFindings':len(matches),'networkDisabled':True,'liveOperations':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const run=spawnSync(process.env.PYTHON||'python',[join(root,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),CFN_LINT_SITE:resolve('.work/tmp/cfn-lint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(run.status!==0)throw Error(run.stdout+'\n'+run.stderr);console.log(run.stdout.trim());console.log(root);
