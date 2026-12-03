/** Actual boto3/botocore model and SDK Stubber checks; dummy identity, network blocked. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{artifactReportReader}from'../src/cloud/aws-artifact-files.ts';
const work=mkdtempSync(join(WORK_TMP,'artifact-sdk-'));writeFileSync(join(work,'READ-REPORTS.py'),artifactReportReader);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-REPORTS.py'));base={'region':'us-east-1','account':'123456789012','operation':'LIST','approved':True,'pages':3}
def deny(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
assert s.client('artifact',config=Config(ignore_configured_endpoint_urls=True)).meta.endpoint_url==m['ENDPOINTS']['artifact']
cfg=Config(region_name='us-east-1',retries={'total_max_attempts':1})
sts=s.client('sts',endpoint_url=m['ENDPOINTS']['sts'],config=cfg);api=s.client('artifact',endpoint_url=m['ENDPOINTS']['artifact'],config=cfg)
report={'id':'report-1234567890AbCdEf','version':3,'name':'Invented report','state':'PUBLISHED','uploadState':'COMPLETE','acceptanceType':'EXPLICIT'}
count=0
for scenario in ['list','pages','partial','same','different-version','conflict','repeated-token','metadata','wrong-report','wrong-version','owner','access-denied']:
 count+=1;c=copy.deepcopy(base);a=Stubber(sts);b=Stubber(api)
 identity={'Account':'999999999999' if scenario=='owner' else c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Test/Session','UserId':'TEST:Session'}
 a.add_response('get_caller_identity',identity,{})
 if scenario in ['metadata','wrong-report','wrong-version']:
  c={'region':'us-east-1','account':c['account'],'operation':'METADATA','approved':True,'report':report['id'],'version':3};row=copy.deepcopy(report)
  if scenario=='wrong-report':row['id']='report-0000000000000000'
  if scenario=='wrong-version':row['version']=4
  b.add_response('get_report_metadata',{'reportDetails':row},{'reportId':c['report'],'reportVersion':3})
 elif scenario=='access-denied':b.add_client_error('list_reports',service_error_code='AccessDeniedException',expected_params={'maxResults':100})
 elif scenario!='owner':
  row=copy.deepcopy(report);first={'reports':[row]}
  if scenario in ['pages','partial','conflict','repeated-token','different-version']:first['nextToken']='token-a'
  if scenario=='same':first['reports']=[row,copy.deepcopy(row)]
  if scenario=='partial':c['pages']=1
  b.add_response('list_reports',first,{'maxResults':100})
  if scenario in ['pages','conflict','repeated-token','different-version']:
   other=copy.deepcopy(row)
   if scenario=='conflict':other['name']='Conflicting title'
   if scenario=='different-version':other['version']=4
   response={'reports':[other]}
   if scenario=='repeated-token':response['nextToken']='token-a'
   b.add_response('list_reports',response,{'maxResults':100,'nextToken':'token-a'})
 class Session:
  def client(self,name,**kw):
   assert kw['region_name']=='us-east-1' and kw['endpoint_url']==m['ENDPOINTS'][name]
   config=kw['config'];assert config.ignore_configured_endpoint_urls is True and config.signature_version=='v4' and config.retries['total_max_attempts']==1 and config.connect_timeout==3 and config.read_timeout==10
   assert config.use_fips_endpoint is False and config.use_dualstack_endpoint is False
   if scenario=='owner' and name=='artifact':raise AssertionError('Artifact client created before account validation')
   return sts if name=='sts' else api
 a.activate();b.activate()
 try:
  try:result=m['collect'](c,True,Session)
  except Exception:
   if scenario not in ['conflict','repeated-token','wrong-report','wrong-version','owner','access-denied']:raise
  else:
   assert scenario not in ['conflict','repeated-token','wrong-report','wrong-version','owner','access-denied'],scenario
   assert result['reportCount']==(2 if scenario=='different-version' else 1)
   assert result['documentDownloaded'] is False and result['agreementChanged'] is False
   assert result['catalogComplete']==(None if scenario=='metadata' else scenario!='partial')
   (root/(scenario+'.json')).write_bytes(m['encoded'](result))
  a.assert_no_pending_responses();b.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate()
for scenario in ['account','inherited-org','empty','duplicate','partial','conflict','missing-id','unknown-state']:
 count+=1;c=dict(base,operation='AGREEMENTS');row={'id':'customer-agreement-1234567890AbCdEf','awsAccountId':c['account'],'name':'Invented agreement','state':'ACTIVE','type':'DEFAULT'}
 if scenario=='inherited-org':row.update(awsAccountId='999999999999',organizationArn='arn:aws:organizations::999999999999:organization/o-invented')
 if scenario=='missing-id':del row['id']
 if scenario=='unknown-state':row['state']='FUTURE_STATE'
 response={'customerAgreements':[] if scenario=='empty' else [row]}
 if scenario in ['duplicate','conflict']:
  other=copy.deepcopy(row)
  if scenario=='conflict':other['name']='Conflicting agreement'
  response['customerAgreements'].append(other)
 if scenario=='partial':c['pages']=1;response['nextToken']='more-records'
 a=Stubber(sts);b=Stubber(api);a.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Test/Session','UserId':'TEST'},{});b.add_response('list_customer_agreements',response,{'maxResults':100});a.activate();b.activate()
 try:
  try:result=m['collect'](c,True,Session)
  except ValueError:assert scenario in ['conflict','missing-id','unknown-state']
  else:
   assert scenario not in ['conflict','missing-id','unknown-state'];assert result['scope']=='artifact-customer-agreement-metadata-v1';assert result['agreementCount']==(0 if scenario=='empty' else 1);assert result['catalogComplete']==(scenario!='partial');assert result['agreementChanged'] is False
   if scenario=='inherited-org':assert result['customerAgreements'][0]['awsAccountId']=='999999999999'
  a.assert_no_pending_responses();b.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate()
for bad in [dict(base,approved=False),dict(base,pages=True),dict(base,pages=21),dict(base,region='us-gov-west-1'),dict(base,account=123456789012),dict(base,unknown=True),dict(base,operation='DOWNLOAD')]:
 count+=1
 try:m['collect'](bad,True,lambda:(_ for _ in ()).throw(AssertionError('Session created before config rejection')))
 except ValueError:pass
 else:raise AssertionError('Invalid config accepted')
for raw in [b'{"region":"us-east-1","region":"us-west-2"}',b'{"pages":NaN}',b' '*65537]:
 count+=1
 try:m['load_config'](raw)
 except ValueError:pass
 else:raise AssertionError('Bad JSON accepted')
try:m['collect'](base,False,lambda:(_ for _ in ()).throw(AssertionError('Session before approval')))
except ValueError:count+=1
else:raise AssertionError('Approval not required')
print(json.dumps({'cases':count,'sdk':botocore.__version__,'network':False,'artifactWrites':False,'documentDownloads':False}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.equal(r.status,0,'Artifact model checks failed: '+work);console.log('Saved synthetic Artifact metadata evidence '+work);
