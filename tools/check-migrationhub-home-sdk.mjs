import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
import {migrationHubHomeProgram} from '../src/cloud/aws-migrationhub-home-files.ts';
const out=mkdtempSync(join(WORK_TMP,'migrationhub-home-sdk-'));writeFileSync(join(out,'READ.py'),migrationHubHomeProgram);
writeFileSync(join(out,'test.py'),String.raw`import json,os,runpy,socket,sys
from datetime import date,datetime,timezone
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ.py'));passed=[]
def deny(*a,**k):raise AssertionError('Network/client creation forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
base={'region':'us-east-1','expectedHomeRegion':'us-east-1','account':'123456789012','existingCustomerDeclared':True,'ownerScopeReviewed':True,'authorizationGranted':False,'independentlyVerified':False,'executeBefore':'2027-03-31'}
config=root/'config.json';config.write_text(json.dumps(base))
assert m['run'](str(config),session_factory=deny)=={'mode':'offline-prepared','request':{}};passed.append('offline-default-no-clients')
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',aws_session_token='SYNTHETIC',region_name='us-east-1');os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
def identity(st,account):st.add_response('get_caller_identity',{'Account':account,'Arn':'arn:aws:sts::123456789012:assumed-role/Role/Session','UserId':'SYNTHETIC'},{})
for region in m['REGIONS']:
 c={**base,'region':region,'expectedHomeRegion':region};api=m['make_clients'](c,lambda:s)
 for name,client in api.items():assert client.meta.endpoint_url=='https://'+name+'.'+region+'.amazonaws.com' and client.meta.config.retries['total_max_attempts']==1
 assert api['migrationhub-config'].meta.service_model.signing_name=='mgh'
 with Stubber(api['sts']) as st,Stubber(api['migrationhub-config']) as service:
  identity(st,c['account']);service.add_response('get_home_region',{'HomeRegion':region},{})
  result=m['inspect'](c,api);assert result['homeRegion']==region and result['endpointRegion']==region and result['authorizationGranted'] is False and result['underlyingDiscoveryDataExported'] is False
  st.assert_no_pending_responses();service.assert_no_pending_responses()
 passed.append('modeled-empty-request-'+region)
for scenario in ['foreign-account','wrong-home','missing-home','denied']:
 api=m['make_clients'](base,lambda:s)
 with Stubber(api['sts']) as st,Stubber(api['migrationhub-config']) as service:
  identity(st,'999999999999' if scenario=='foreign-account' else base['account'])
  if scenario=='denied':service.add_client_error('get_home_region',service_error_code='AccessDeniedException',expected_params={})
  elif scenario!='foreign-account':service.add_response('get_home_region',{} if scenario=='missing-home' else {'HomeRegion':'us-west-2'},{})
  try:m['inspect'](base,api);raise AssertionError('Accepted '+scenario)
  except (ValueError,botocore.exceptions.ClientError):pass
  st.assert_no_pending_responses();service.assert_no_pending_responses()
 passed.append(scenario)
api=m['make_clients'](base,lambda:s)
class PreparedSession:
 def client(self,name,**kwargs):return api[name]
with Stubber(api['sts']) as st,Stubber(api['migrationhub-config']) as service:
 identity(st,base['account']);service.add_response('get_home_region',{'HomeRegion':base['region']},{})
 output=root/'actual-writer.json';m['run'](str(config),True,str(output),PreparedSession)
 assert json.loads(output.read_text())['homeRegion']==base['region'] and output.read_bytes().endswith(b'\n')
 try:m['run'](str(config),True,str(output),deny);raise AssertionError('Existing report overwritten')
 except ValueError:pass
 st.assert_no_pending_responses();service.assert_no_pending_responses()
passed.append('actual-run-stubber-writer-valid-json-exclusive-output')
os.environ['AWS_USE_FIPS_ENDPOINT']='TrUe'
try:
 try:m['make_clients'](base,deny);raise AssertionError('FIPS policy overridden')
 except ValueError:pass
 assert m['run'](str(config),session_factory=deny)['mode']=='offline-prepared'
finally:os.environ.pop('AWS_USE_FIPS_ENDPOINT')
passed.append('required-fips-endpoint-blocked-before-clients-offline-retained')
m['execution_allowed'](date(2027,3,30))
for d in [date(2027,3,31),date(2027,4,1)]:
 try:m['execution_allowed'](d);raise AssertionError('Retired execution accepted')
 except ValueError:pass
passed.append('cutoff-day-before-at-after')
class FutureClock:
 @staticmethod
 def now(tz):return datetime(2027,3,31,tzinfo=timezone.utc)
globals_=m['execution_allowed'].__globals__;original=globals_['datetime'];globals_['datetime']=FutureClock
try:
 try:m['run'](str(config),True,str(root/'must-not-exist.json'),deny);raise AssertionError('Retired run accepted')
 except ValueError:pass
 assert not (root/'must-not-exist.json').exists()
 assert m['run'](str(config),session_factory=deny)['mode']=='offline-prepared'
finally:globals_['datetime']=original
passed.append('future-execute-blocked-before-clients-offline-retained')
for change in [{'existingCustomerDeclared':False},{'authorizationGranted':True},{'expectedHomeRegion':'us-west-2'},{'executeBefore':'2099-01-01'}]:
 try:m['validate']({**base,**change});raise AssertionError('Invalid scope accepted')
 except ValueError:pass
passed.append('declaration-and-expiry-cannot-be-bypassed-in-config')
report={'status':'PASS','cases':passed,'realModeledStubber':True,'botocore':botocore.__version__,'networkCalls':0,'liveAcceptance':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(out,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});writeFileSync(join(out,'execution.txt'),result.stdout+result.stderr);console.log(out);console.log(result.stdout);if(result.status!==0)throw Error(result.stderr||'SDK checks failed');
