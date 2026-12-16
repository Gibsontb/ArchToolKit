import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
import {userSubscriptionsProgram} from '../src/cloud/aws-user-subscriptions-files.ts';
const out=mkdtempSync(join(WORK_TMP,'user-subscriptions-sdk-'));
writeFileSync(join(out,'READ.py'),userSubscriptionsProgram);
writeFileSync(join(out,'test.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ.py'));passed=[]
def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
c={'region':'us-east-1','account':'123456789012','instance':'i-0123456789abcdef0','directory':'d-0123456789','ownerScopeReviewed':True,'authorizationGranted':False,'independentlyVerified':False}
config=root/'config.json';config.write_text(json.dumps(c))
assert m['run'](str(config),session_factory=deny)['mode']=='offline-prepared';passed.append('offline-preparation-no-clients')
session=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',aws_session_token='SYNTHETIC',region_name=c['region'])
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
row={'InstanceId':c['instance'],'OwnerAccountId':c['account'],'Status':'ACTIVE','Products':['OFFICE_PROFESSIONAL_PLUS'],'IdentityProvider':{'ActiveDirectoryIdentityProvider':{'DirectoryId':c['directory'],'ActiveDirectoryType':'AWS_MANAGED'}},'StatusMessage':'PRIVATE_MUST_NOT_BE_RETAINED'}
request={'Filters':[{'Attribute':'InstanceId','Operation':'eq','Value':c['instance']}],'MaxResults':100}
def clients():
 api=m['make_clients'](c,lambda:session)
 for name,client in api.items():assert client.meta.endpoint_url=='https://'+name+'.us-east-1.amazonaws.com' and client.meta.config.retries['total_max_attempts']==1
 return api
def identity(st,account=None):st.add_response('get_caller_identity',{'Account':account or c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Role/Session','UserId':'SYNTHETIC'},{})
api=clients()
with Stubber(api['sts']) as st,Stubber(api['license-manager-user-subscriptions']) as service:
 identity(st);service.add_response('list_instances',{'InstanceSummaries':[row],'NextToken':'next'},request);service.add_response('list_instances',{'InstanceSummaries':[row]},{**request,'NextToken':'next'})
 result=m['inspect'](c,api);assert result['pages']==2 and result['observedInstanceCount']==1 and len(result['instances'])==1 and 'PRIVATE_MUST_NOT_BE_RETAINED' not in json.dumps(result)
 st.assert_no_pending_responses();service.assert_no_pending_responses()
passed.append('real-model-two-pages-identical-dedup-minimal-output')
api=clients()
class PreparedSession:
 def client(self,name,**kwargs):return api[name]
with Stubber(api['sts']) as st,Stubber(api['license-manager-user-subscriptions']) as service:
 identity(st);service.add_response('list_instances',{'InstanceSummaries':[row]},request)
 output=root/'actual-writer.json';m['run'](str(config),True,str(output),PreparedSession)
 assert json.loads(output.read_text())['observedInstanceCount']==1 and output.read_bytes().endswith(b'\n')
 try:m['run'](str(config),True,str(output),deny);raise AssertionError('Existing report overwritten')
 except ValueError:pass
 st.assert_no_pending_responses();service.assert_no_pending_responses()
passed.append('actual-run-stubber-writer-valid-json-exclusive-output')
os.environ['AWS_USE_FIPS_ENDPOINT']='TrUe'
try:
 try:m['make_clients'](c,deny);raise AssertionError('FIPS policy overridden')
 except ValueError:pass
 assert m['run'](str(config),session_factory=deny)['mode']=='offline-prepared'
finally:os.environ.pop('AWS_USE_FIPS_ENDPOINT')
passed.append('required-fips-endpoint-blocked-before-clients-offline-retained')
for scenario in ['foreign-caller','foreign-owner','wrong-instance','wrong-directory','missing-directory','self-managed','conflict','repeated-token','denied']:
 api=clients();item=copy.deepcopy(row)
 if scenario=='foreign-owner':item['OwnerAccountId']='999999999999'
 if scenario=='wrong-instance':item['InstanceId']='i-fffffffffffffffff'
 if scenario=='wrong-directory':item['IdentityProvider']['ActiveDirectoryIdentityProvider']['DirectoryId']='d-fffffffff0'
 if scenario=='missing-directory':del item['IdentityProvider']
 if scenario=='self-managed':item['IdentityProvider']['ActiveDirectoryIdentityProvider']['ActiveDirectoryType']='SELF_MANAGED'
 with Stubber(api['sts']) as st,Stubber(api['license-manager-user-subscriptions']) as service:
  identity(st,'999999999999' if scenario=='foreign-caller' else None)
  if scenario=='denied':service.add_client_error('list_instances',service_error_code='AccessDeniedException',expected_params=request)
  elif scenario=='repeated-token':
   service.add_response('list_instances',{'InstanceSummaries':[],'NextToken':'same'},request);service.add_response('list_instances',{'InstanceSummaries':[],'NextToken':'same'},{**request,'NextToken':'same'})
  elif scenario=='conflict':service.add_response('list_instances',{'InstanceSummaries':[item,{**item,'Status':'INACTIVE'}]},request)
  elif scenario!='foreign-caller':service.add_response('list_instances',{'InstanceSummaries':[item]},request)
  try:m['inspect'](c,api);raise AssertionError('Accepted '+scenario)
  except (ValueError,botocore.exceptions.ClientError):pass
  st.assert_no_pending_responses();service.assert_no_pending_responses()
 passed.append(scenario)
class Endless:
 def __init__(self):self.n=0
 def list_instances(self,**kw):self.n+=1;return {'InstanceSummaries':[],'NextToken':str(self.n)}
class STS:
 def get_caller_identity(self):return {'Account':c['account']}
endless=Endless()
try:m['inspect'](c,{'sts':STS(),'license-manager-user-subscriptions':endless});raise AssertionError('Partial success')
except ValueError:assert endless.n==10000
passed.append('page-safety-limit-withholds-all-results')
report={'status':'PASS','cases':passed,'botocore':botocore.__version__,'realModeledStubber':True,'networkCalls':0,'licenseRightsVerified':False,'liveAcceptance':False}
(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(out,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});
writeFileSync(join(out,'execution.txt'),result.stdout+result.stderr);console.log(out);console.log(result.stdout);if(result.status!==0)throw Error(result.stderr||'SDK checks failed');
