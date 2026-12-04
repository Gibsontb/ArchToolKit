/** Actual read-only SDK contracts, dummy credentials and blocked network. No provider module. */
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {WORK_TMP} from './work.mjs';import {AWS_DISCOVERY_SUMMARY_SERVICE} from '../src/cloud/aws-discovery-summary-service.ts';
const fixture=Function('return ('+readFileSync('src/cloud/aws-discovery-summary-service.test.ts','utf8').match(/export const DISCOVERY_SUMMARY_FIXTURE=(\{[^\n]+\});/)[1]+')')(),out=mkdtempSync(join(WORK_TMP,'discovery-summary-sdk-'));for(const[n,t]of Object.entries(AWS_DISCOVERY_SUMMARY_SERVICE.build(fixture).files))writeFileSync(join(out,n),t);
writeFileSync(join(out,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3
from botocore.stub import Stubber
root=Path(__file__).parent;module=runpy.run_path(str(root/'SUMMARY.py'));base=json.loads((root/'DISCOVERY-CONFIG.json').read_text());count=0
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
def scenario(region,kind):
 global count
 count+=1;c=copy.deepcopy(base);c['region']=region
 session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=region)
 clients={n:session.client(n,endpoint_url='https://'+n+'.'+region+'.amazonaws.com') for n in ('sts','migrationhub-config','discovery')};stubs={n:Stubber(client) for n,client in clients.items()};calls=[]
 class Session:
  def client(self,name,**kw):
   calls.append(name);assert kw['endpoint_url']=='https://'+name+'.'+region+'.amazonaws.com' and kw['region_name']==region
   config=kw['config'];assert config.ignore_configured_endpoint_urls is True and config.use_fips_endpoint is False and config.use_dualstack_endpoint is False and config.retries=={'total_max_attempts':1};assert config.connect_timeout==5 and config.read_timeout==10
   return clients[name]
 stubs['sts'].add_response('get_caller_identity',{'Account':'999999999999' if kind=='caller' else c['account'],'UserId':'synthetic','Arn':'arn:aws:iam::123456789012:user/Synthetic'}, {})
 if kind!='caller':
  if kind=='home-denied':stubs['migrationhub-config'].add_client_error('get_home_region',service_error_code='AccessDeniedException',expected_params={})
  else:stubs['migrationhub-config'].add_response('get_home_region',{} if kind=='home-missing' else {'HomeRegion':'eu-west-1' if kind=='home-wrong' else region},{})
 if kind not in ('caller','home-denied','home-missing','home-wrong'):
  if kind=='summary-denied':stubs['discovery'].add_client_error('get_discovery_summary',service_error_code='AuthorizationErrorException',expected_params={})
  else:
   payload={'servers':534,'applications':61,'serversMappedToApplications':20,'serversMappedtoTags':0,'agentSummary':{k:0 for k in module['SUMMARIES']['agentSummary']},'agentlessCollectorSummary':{k:0 for k in module['SUMMARIES']['agentlessCollectorSummary']},'ResponseMetadata':{'HTTPHeaders':{'secret':'never emit raw response metadata'}}};payload['agentSummary']['totalAgents']=2;payload['agentSummary']['healthyAgents']=1;payload['agentlessCollectorSummary']['totalAgentlessCollectors']=1
   if kind=='negative':payload['servers']=-1
   if kind=='missing':del payload['applications']
   if kind=='large':payload['servers']=9007199254740992
   stubs['discovery'].add_response('get_discovery_summary',payload,{})
 for stub in stubs.values():stub.activate()
 try:
  if kind=='ok':
   result=module['inspect'](c,Session());assert calls==['sts','migrationhub-config','discovery'];assert result['aggregateSummary']['servers']==534 and result['aggregateSummary']['serversMappedtoTags']==0;assert 'healthyAgents' in result['aggregateSummary']['agentSummary'];assert 'meCollectorSummary' not in result['aggregateSummary'];assert 'secret' not in json.dumps(result) and result['completeInventory'] is False
  else:
   try:module['inspect'](c,Session())
   except Exception:pass
   else:raise AssertionError(kind)
   if kind in ('caller','home-denied','home-missing','home-wrong'):assert 'discovery' not in calls
  for stub in stubs.values():stub.assert_no_pending_responses()
 finally:
  for stub in stubs.values():stub.deactivate()
for region in ('us-east-1','us-west-2'):
 for kind in ('ok','caller','home-denied','home-missing','home-wrong','summary-denied','negative','missing','large'):scenario(region,kind)
class NoSession:
 def client(self,*a,**k):raise AssertionError('Client before config validation')
for key,value in [('region','us-east-2'),('account','123'),('authorization','bad\n'),('existingCustomerApproved',False),('version',True)]:
 count+=1;c=copy.deepcopy(base);c[key]=value
 try:module['inspect'](c,NoSession())
 except ValueError:pass
 else:raise AssertionError(key)
for text in ['{"x":1,"x":2}','{"x":NaN}','{"x":1e999}',' '*4097]:
 count+=1;p=root/'invalid-config.json';p.write_text(text)
 try:module['read_config'](p)
 except ValueError:pass
 else:raise AssertionError(text)
report={'sdk':boto3.__version__,'scenarios':count,'regions':['us-east-1','us-west-2'],'networkDisabled':True,'liveOperations':False,'providerModule':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(out,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(result.status!==0)throw Error(result.stdout+'\n'+result.stderr);console.log(result.stdout.trim());console.log(out);
