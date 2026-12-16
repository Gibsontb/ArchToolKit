/** Actual exported STS controller + botocore models; all credentials synthetic, all network blocked. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{AWS_STS_ASSUME_ROLE_SERVICE as blueprint}from'../src/cloud/aws-sts-assume-role-service.ts';
const dir=mkdtempSync(join(WORK_TMP,'sts-assume-role-sdk-')),values={aws_region:'us-east-1',sourcePrincipal:'arn:aws:sts::123456789012:assumed-role/SourceRole/ReviewedSource',targetRole:'arn:aws:iam::210987654321:role/reviewed/TargetRole',sessionName:'ReviewedTarget',duration:'900',mfaSerial:'',externalIdRequired:'false',dataClassification:'CUI',receivingBoundary:'TEST boundary',retentionReference:'TEST retention',reviewRole:'TEST role owner',reviewDate:'2026-12-15',decisionReference:'TEST role-trust/permissions/MFA/transfer decision',reviewed:'true'},built=blueprint.build(values);if(built.findings.length)throw Error('Invalid source fixture');for(const[n,s]of Object.entries(built.files))writeFileSync(join(dir,n),s);
writeFileSync(join(dir,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from datetime import datetime,timezone,timedelta
from pathlib import Path
sys.path.insert(0,sys.argv[1]);import boto3,botocore
from botocore.stub import Stubber

def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
root=Path(__file__).parent;m=runpy.run_path(str(root/'ACQUIRE-ROLE.py'));base=m['load_config'](root/'ASSUME-ROLE-CONFIG.json');s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',aws_session_token='SYNTHETIC',region_name='us-east-1');passed=[];calls=0
source_creds={'AccessKeyId':'ASIATESTONLY000000000','SecretAccessKey':'S'*40,'SessionToken':'SYNTHETIC_SOURCE_TOKEN'}
now=datetime.now(timezone.utc);expiry=now+timedelta(seconds=900)
creds={'AccessKeyId':'ASIATESTTARGET0000000','SecretAccessKey':'T'*40,'SessionToken':'SYNTHETIC_TARGET_TOKEN','Expiration':expiry}
def caller(arn):return {'Account':arn.split(':')[4],'Arn':arn,'UserId':'TEST_ONLY_ID'}
def response(c):return {'Credentials':copy.deepcopy(creds),'AssumedRoleUser':{'Arn':m['expected_target'](c),'AssumedRoleId':'TEST_ONLY_ROLE_ID'}}
def invoke(c,source_response=None,assume_response=None,target_response=None,params=None):
 global calls
 source=m['client_for'](c,s,source_creds);target=m['client_for'](c,s,creds)
 assert source.meta.endpoint_url=='https://sts.'+c['region']+'.amazonaws.com' and source.meta.config.retries['total_max_attempts']==1 and source.meta.config.signature_version=='v4'
 with Stubber(source) as a,Stubber(target) as b:
  a.add_response('get_caller_identity',source_response or caller(c['sourcePrincipal']),{})
  if source_response is None:
   a.add_response('assume_role',assume_response or response(c),params or {'RoleArn':c['targetRole'],'RoleSessionName':c['sessionName'],'DurationSeconds':900})
   if assume_response is None:b.add_response('get_caller_identity',target_response or caller(m['expected_target'](c)),{})
  result=m['acquire'](c,source,lambda _:target,prompt=lambda label:'123456' if 'MFA' in label else 'TEST_EXTERNAL',now=now)
  a.assert_no_pending_responses();b.assert_no_pending_responses();calls+=3;return result
os.environ['AWS_ENDPOINT_URL_STS']='https://untrusted.invalid';os.environ['AWS_STS_REGIONAL_ENDPOINTS']='legacy'
for region in m['REGIONS']:
 c={**base,'region':region};r=invoke(c);assert set(r)=={'Version','AccessKeyId','SecretAccessKey','SessionToken','Expiration'} and r['Version']==1;passed.append('exact-3call-role-path-'+region)
# Prompt modes use actual SDK request shape but no terminal code enters configuration.
old=sys.stdin
class Tty:
 def isatty(self):return True
sys.stdin=Tty()
c={**base,'mfaSerial':'arn:aws:iam::123456789012:mfa/reviewed','externalIdRequired':True};invoke(c,params={'RoleArn':c['targetRole'],'RoleSessionName':c['sessionName'],'DurationSeconds':900,'SerialNumber':c['mfaSerial'],'TokenCode':'123456','ExternalId':'TEST_EXTERNAL'});sys.stdin=old;passed.append('mfa-externalid-model')
for name,kw in [('source-mismatch',{'source_response':caller('arn:aws:sts::999999999999:assumed-role/Other/Session')}),('wrong-assumed-role',{'assume_response':{**response(base),'AssumedRoleUser':{'Arn':'arn:aws:sts::210987654321:assumed-role/Other/ReviewedTarget','AssumedRoleId':'TEST'}}}),('expired',{'assume_response':{**response(base),'Credentials':{**creds,'Expiration':now-timedelta(seconds=1)}}}),('excess-expiry',{'assume_response':{**response(base),'Credentials':{**creds,'Expiration':now+timedelta(hours=2)}}}),('target-mismatch',{'target_response':caller('arn:aws:sts::210987654321:assumed-role/Other/ReviewedTarget')})]:
 try:invoke(base,**kw);raise AssertionError('Unsafe acquisition accepted')
 except ValueError:passed.append(name)
for field,value in [('region','us-gov-west-1'),('duration',43200),('duration',True),('sourcePrincipal','arn:aws:iam::123456789012:root')]:
 try:m['validate']({**base,field:value});raise AssertionError('Unsafe config accepted')
 except ValueError:passed.append('invalid-'+field)
c=copy.deepcopy(base);c['declaration']['dataClassification']='SECRET'
try:m['validate'](c);raise AssertionError('SECRET accepted')
except ValueError:passed.append('classification-before-credentials')
# An unprotected Windows receiving directory must fail before constructing any credential provider.
class NoSession:
 def __init__(self):raise AssertionError('Credential provider reached')
if os.name!='posix':
 try:m['run'](root/'ASSUME-ROLE-CONFIG.json',str(root/'never-output.json'),NoSession);raise AssertionError('Unprotected receiver accepted')
 except ValueError:passed.append('unprotected-Windows-receiver-before-credentials')
 assert not(root/'never-output.json').exists()
# Exercise publication/cleanup control flow with synthetic bytes and OS-method mocks only.
# This is not a claim of native POSIX filesystem qualification.
from unittest.mock import patch
from types import SimpleNamespace
import io
writer=m['write_credentials'];g=writer.__globals__;target=root/'mock-private-output.json';temporary=root/'.sts-mocked'
class Stream(io.StringIO):
 def fileno(self):return 99
 def __exit__(self,*args):self.final=self.getvalue();return False
stream=Stream();events=[]
proxy=SimpleNamespace(fdopen=lambda *a,**k:stream,fchmod=lambda fd,mode:events.append(('mode',mode)),fsync=lambda fd:events.append(('sync',fd)),link=lambda src,dst,**kw:events.append(('link',kw)))
original_os=g['os'];original_temp=g['tempfile'];original_receive=g['receiving_path']
g['os']=proxy;g['tempfile']=SimpleNamespace(mkstemp=lambda **kw:(99,str(temporary)));g['receiving_path']=lambda p:target
try:
 with patch.object(Path,'unlink',lambda self,**kw:events.append(('unlink',self.name))):writer(target,{'Version':1,'synthetic':'TEST_ONLY'})
 assert events==[('mode',384),('sync',99),('link',{'follow_symlinks':False}),('unlink','.sts-mocked')]
 assert json.loads(stream.final)=={'Version':1,'synthetic':'TEST_ONLY'};passed.append('mocked0600-atomic-exclusive-publication-cleanup')
 events.clear();stream=Stream()
 def occupied(*a,**kw):raise FileExistsError('TEST_ONLY')
 proxy.link=occupied
 try:
  with patch.object(Path,'unlink',lambda self,**kw:events.append(('unlink',self.name))):writer(target,{'Version':1})
  raise AssertionError('Existing destination accepted')
 except FileExistsError:pass
 assert events[-1]==('unlink','.sts-mocked');passed.append('mocked-no-overwrite-race-cleans-temp')
finally:g['os']=original_os;g['tempfile']=original_temp;g['receiving_path']=original_receive
report={'status':'PASS','botocore':botocore.__version__,'checks':passed,'successfulStubbedCalls':calls,'realAwsCalls':0,'socketsBlocked':True,'posixFilesystemExecution':False,'filesystemQualification':'SDK/model checks only; separate actual Windows NTFS proof; POSIX filesystem execution unverified','sourceProgramExact':True};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({'status':'PASS','checks':len(passed),'realAwsCalls':0}))
`);
const run=spawnSync(process.env.ATK_TEST_PYTHON??'python',[join(dir,'check.py'),process.env.ATK_TEST_SDK??resolve('.work/tmp/aws-sdk-endpoint-check')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(run.stdout??'');if(run.status!==0){process.stderr.write(run.stderr??'');process.exitCode=1;}console.log(join(dir,'report.json'));
