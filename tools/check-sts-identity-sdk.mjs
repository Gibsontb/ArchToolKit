/** Focused actual botocore STS model checks; all identity/credentials synthetic and sockets disabled. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{stsIdentityProgram}from'../src/cloud/aws-sts-identity-files.ts';
const work=mkdtempSync(join(WORK_TMP,'sts-identity-sdk-'));writeFileSync(join(work,'CHECK-IDENTITY.py'),stsIdentityProgram);writeFileSync(join(work,'test.py'),String.raw`import json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'CHECK-IDENTITY.py'));calls=0;passed=[]
def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
base={'region':'us-east-1','account':'123456789012','principal':'arn:aws:sts::123456789012:assumed-role/ReviewedRole/ExactSession','approved':True}
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',aws_session_token='SYNTHETIC_TOKEN',region_name='us-east-1')
os.environ['AWS_ENDPOINT_URL_STS']='https://untrusted.invalid';os.environ['AWS_STS_REGIONAL_ENDPOINTS']='legacy'
def config(c):
 p=root/'config.json';p.write_text(json.dumps(c));return p
for region in m['REGIONS']:
 c={**base,'region':region};client=m['make_client'](c,lambda:s);assert client.meta.endpoint_url=='https://sts.'+region+'.amazonaws.com';assert client.meta.region_name==region;assert client.meta.config.signature_version=='v4';assert client.meta.config.retries['total_max_attempts']==1
 with Stubber(client) as stub:
  stub.add_response('get_caller_identity',{'Account':c['account'],'Arn':c['principal'],'UserId':'SYNTHETIC_USERID'},{});r=m['inspect_identity'](c,client);calls+=1;stub.assert_no_pending_responses()
 assert set(r)=={'account','principal','region','observedAt','identityOnly','authorizationProven'} and r['identityOnly'] is True and r['authorizationProven'] is False;assert 'TOKEN' not in json.dumps(r) and 'USERID' not in json.dumps(r);passed.append(region)
for case,response in [('foreign-account',{'Account':'999999999999','Arn':base['principal']}),('different-session',{'Account':base['account'],'Arn':base['principal']+'Changed'}),('wrong-role',{'Account':base['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/OtherRole/ExactSession'}),('malformed-arn',{'Account':base['account'],'Arn':'arn:aws:iam::123456789012:root'})]:
 client=m['make_client'](base,lambda:s)
 with Stubber(client) as stub:
  stub.add_response('get_caller_identity',{**response,'UserId':'SYNTHETIC_USERID'},{});
  try:m['run'](config(base),root/(case+'.json'),lambda:Proxy(client));raise AssertionError('Mismatch accepted')
  except ValueError:pass
  calls+=1;stub.assert_no_pending_responses()
 assert not (root/(case+'.json')).exists();passed.append(case)
` .replace("for case,response in",`class Proxy:
 def __init__(self,client):self.client_value=client
 def get_credentials(self):return s.get_credentials()
 def client(self,*a,**k):return self.client_value
for case,response in`)+String.raw`
client=m['make_client'](base,lambda:s)
with Stubber(client) as stub:
 stub.add_response('get_caller_identity',{'Account':base['account'],'Arn':base['principal'],'UserId':'SYNTHETIC_USERID'},{})
 result=m['run'](config(base),root/'success.json',lambda:Proxy(client));calls+=1;stub.assert_no_pending_responses()
assert json.loads((root/'success.json').read_text())==result
class NoSessionAllowed:
 def __init__(self):raise AssertionError('Existing output reached credentials')
try:m['run'](config(base),root/'success.json',NoSessionAllowed);raise AssertionError('Existing report overwritten')
except ValueError:pass
assert json.loads((root/'success.json').read_text())==result;passed.append('sanitized-exclusive-success-report')
client=m['make_client'](base,lambda:s)
with Stubber(client) as stub:
 stub.add_client_error('get_caller_identity',service_error_code='AccessDenied',service_message='SYNTHETIC_SENSITIVE_ERROR',http_status_code=403,expected_params={})
 try:m['run'](config(base),root/'denied.json',lambda:Proxy(client));raise AssertionError('Denied accepted')
 except botocore.exceptions.ClientError:pass
 calls+=1;stub.assert_no_pending_responses()
assert not(root/'denied.json').exists();passed.append('denied')
class NoSession:
 def get_credentials(self):return boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL').get_credentials()
 def client(self,*a,**k):raise AssertionError('Client created without temporary session token')
try:m['make_client'](base,NoSession);raise AssertionError('Long-lived accepted')
except ValueError:pass
passed.append('missing-session-token')
for override in [{'approved':False},{'approved':'true'},{'region':'us-gov-west-1'},{'account':123456789012},{'principal':base['principal']+'*'},{'extra':'no'},{'principal':'arn:aws:iam::123456789012:user/Name'}]:
 class NoSessionAllowed:
  def __init__(self):raise AssertionError('Invalid config reached credentials')
 try:m['run'](config({**base,**override}),root/'invalid.json',NoSessionAllowed);raise AssertionError('Invalid accepted')
 except ValueError:pass
 assert not(root/'invalid.json').exists()
passed.append('seven-invalid-configs-before-session')
p=root/'duplicate.json';p.write_text(json.dumps(base)[:-1]+',"approved":true}')
try:m['load_config'](p);raise AssertionError('Duplicate accepted')
except ValueError:pass
passed.append('duplicate-json')
report={'sdk':'botocore','version':botocore.__version__,'actualStubbedCalls':calls,'cases':passed,'networkDisabled':True,'deploymentPerformed':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(r.stdout??'');process.stderr.write(r.stderr??'');console.log('Saved STS SDK evidence '+join(work,'report.json'));process.exitCode=r.status??1;
