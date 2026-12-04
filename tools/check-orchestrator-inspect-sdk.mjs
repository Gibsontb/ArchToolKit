/** Real SDK model calls and bounded failure cases; no network/provider deployment. */
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {WORK_TMP} from './work.mjs';import {AWS_ORCHESTRATOR_INSPECT_SERVICE} from '../src/cloud/aws-orchestrator-inspect-service.ts';
const fixture=Function('return ('+readFileSync('src/cloud/aws-orchestrator-inspect-service.test.ts','utf8').match(/export const ORCHESTRATOR_INSPECT_FIXTURE=(\{[^\n]+\});/)[1]+')')(),out=mkdtempSync(join(WORK_TMP,'orchestrator-inspect-sdk-'));for(const[n,t]of Object.entries(AWS_ORCHESTRATOR_INSPECT_SERVICE.build(fixture).files))writeFileSync(join(out,n),t);
writeFileSync(join(out,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3
from botocore.stub import Stubber
root=Path(__file__).parent;module=runpy.run_path(str(root/'INSPECT.py'));base=json.loads((root/'ORCHESTRATOR-CONFIG.json').read_text());scenarios=0;modeledCalls=0
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
def scenario(region,kind):
 global scenarios,modeledCalls
 scenarios+=1;c=copy.deepcopy(base);c['region']=region;c['workflowArn']=c['workflowArn'].replace('us-east-1',region);session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=region);calls=[];wfreads=0
 clients={n:session.client(n,endpoint_url='https://'+('migrationhub-orchestrator' if n=='migrationhuborchestrator' else n)+'.'+region+'.amazonaws.com') for n in ('sts','migrationhub-config','migrationhuborchestrator')}
 class Proxy:
  def __init__(self,name):self.name=name
  def __getattr__(self,method):
   def invoke(**args):
    global modeledCalls
    nonlocal wfreads
    calls.append(method);modeledCalls+=1;client=clients[self.name];response={}
    if method=='get_caller_identity':response={'Account':'999999999999' if kind=='caller' else c['account'],'UserId':'synthetic','Arn':'arn:aws:iam::123456789012:user/Synthetic'}
    elif method=='get_home_region':response={} if kind=='home-missing' else {'HomeRegion':'eu-west-1' if kind=='home-wrong' else region}
    elif method=='get_workflow':
     wfreads+=1;response={'id':'workflow-synthetic','arn':c['workflowArn'],'templateId':c['templateId'],'status':'PAUSED' if kind=='drift' and wfreads==2 else 'NOT_STARTED','totalSteps':1,'completedSteps':0,'workflowInputs':{'neverEmit':{'stringValue':'synthetic-sensitive-input'}},'workflowBucket':'never-emit-bucket','statusMessage':'never-emit-message','tags':{'never':'emit'}}
     if kind=='workflow':response['arn']=response['arn'].replace(c['account'],'999999999999')
    elif method=='get_template':response={'id':'template-other' if kind=='template' else c['templateId'],'name':'Synthetic template','tools':[{'name':'never-emit','url':'https://never.example/'}]}
    elif method in ('list_workflow_step_groups','list_template_step_groups'):
     key='workflowStepGroupsSummary' if method=='list_workflow_step_groups' else 'templateStepGroupSummary';groups=[{'id':'group-1','name':'Synthetic group','previous':[],'next':[]}]
     if kind=='cycle':groups=[{'id':'group-1','next':['group-2']},{'id':'group-2','next':['group-1']}]
     if kind=='missing':groups[0]['next']=['missing-group']
     if kind=='duplicate':groups*=2
     if kind in ('nodes','reads'):groups=[{'id':'group-'+str(i),'name':'Synthetic group'} for i in range(50 if kind=='nodes' else 35)]
     response={key:groups}
     if kind=='repeat':response={'nextToken':'repeat',key:[]}
    elif method in ('list_workflow_steps','list_template_steps'):
     key='workflowStepsSummary' if method=='list_workflow_steps' else 'templateStepSummaryList';idkey='stepId' if method=='list_workflow_steps' else 'id';items=[{idkey:'step-1','name':'Synthetic approved step','stepActionType':'MANUAL','previous':[],'next':[]}]
     if method=='list_workflow_steps':items[0].update(scriptLocation='s3://never/emit',statusMessage='never-emit-status',status='READY')
     if kind=='nodes':items=[{idkey:'step-'+str(i),'name':'Synthetic step'} for i in range(50)]
     response={key:items}
    else:raise AssertionError(method)
    with Stubber(client) as stub:
     if kind=='denied' and method=='get_workflow':stub.add_client_error(method,service_error_code='AccessDeniedException',expected_params=args)
     else:stub.add_response(method,response,args)
     result=getattr(client,method)(**args);stub.assert_no_pending_responses();return result
   return invoke
 class Session:
  def client(self,name,**kw):
   prefix='migrationhub-orchestrator' if name=='migrationhuborchestrator' else name;assert kw['endpoint_url']=='https://'+prefix+'.'+region+'.amazonaws.com';assert kw['region_name']==region
   conf=kw['config'];assert conf.ignore_configured_endpoint_urls and conf.use_fips_endpoint is False and conf.use_dualstack_endpoint is False and conf.connect_timeout==5 and conf.read_timeout==10 and conf.retries=={'total_max_attempts':1};return Proxy(name)
 if kind=='ok':
  result=module['inspect'](c,Session());serialized=json.dumps(result);assert result['reads']==9 and result['nodes']==4 and len(calls)==9;assert 'Synthetic approved step' in serialized;assert 'never' not in serialized and 'synthetic-sensitive' not in serialized
 else:
  try:module['inspect'](c,Session())
  except Exception:pass
  else:raise AssertionError(kind)
  assert len(calls)<=40
  if kind in ('caller','home-missing','home-wrong'):assert 'get_workflow' not in calls
for region in ('us-east-1','us-west-2'):
 for kind in ('ok','caller','home-missing','home-wrong','workflow','template','denied','drift','repeat','cycle','missing','duplicate','nodes','reads'):scenario(region,kind)
class NoSession:
 def client(self,*a,**k):raise AssertionError('Client before validation')
for key,value in [('region','us-east-2'),('account','123'),('templateId','bad template'),('workflowArn','bad'),('existingCustomerApproved',False)]:
 scenarios+=1;c=copy.deepcopy(base);c[key]=value
 try:module['inspect'](c,NoSession())
 except ValueError:pass
 else:raise AssertionError(key)
report={'sdk':boto3.__version__,'scenarios':scenarios,'modeledCalls':modeledCalls,'regions':['us-east-1','us-west-2'],'networkDisabled':True,'liveOperations':False,'providerModule':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const run=spawnSync(process.env.PYTHON||'python',[join(out,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(run.status!==0)throw Error(run.stdout+'\n'+run.stderr);console.log(run.stdout.trim());console.log(out);
