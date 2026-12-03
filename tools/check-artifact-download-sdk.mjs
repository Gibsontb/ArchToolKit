/** Actual Artifact request shapes plus synthetic PDF transport/receipt guards; no network. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{artifactDownloadProgram}from'../src/cloud/aws-artifact-download-files.ts';import{artifactReportReader}from'../src/cloud/aws-artifact-files.ts';
const work=mkdtempSync(join(WORK_TMP,'artifact-download-sdk-'));writeFileSync(join(work,'RETRIEVE-REPORT.py'),artifactDownloadProgram);writeFileSync(join(work,'READ-REPORTS.py'),artifactReportReader);
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys,urllib.parse
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
from botocore.config import Config
root=Path(__file__).parent;m=runpy.run_path(str(root/'RETRIEVE-REPORT.py'));count=0
c={'region':'us-east-1','account':'123456789012','report':'report-1234567890AbCdEf','version':3,'documentRegion':'us-east-1','maxMiB':1,'approved':True}
pdf=b'%PDF-1.4\nInvented terms or report, not a compliance document\n'
query={'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':'TEST/20261202/us-east-1/s3/aws4_request','X-Amz-Signature':'0'*64}
url='https://invented.s3.us-east-1.amazonaws.com/document?'+urllib.parse.urlencode(query)
def deny(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',ignore_configured_endpoint_urls=True)
sts=s.client('sts',config=cfg);api=s.client('artifact',config=cfg)
class Session:
 def client(self,name,**kw):
  assert kw['region_name']=='us-east-1' and kw['endpoint_url']=='https://'+name+'.us-east-1.amazonaws.com'
  assert kw['config'].ignore_configured_endpoint_urls is True and kw['config'].retries['total_max_attempts']==1
  return sts if name=='sts' else api
def fake_fetch(value,region,limit):
 assert value==url and region=='us-east-1' and limit==1048576
 return pdf
metadata={'reportDetails':{'id':c['report'],'version':3,'name':'Invented report','state':'PUBLISHED','uploadState':'COMPLETE','termArn':'arn:aws:artifact:us-east-1::term/term-1234567890AbCdEf'}}
terms=root/'terms'
for action in ['TERMS','REPORT']:
 count+=1;a=Stubber(sts);b=Stubber(api);a.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Test/Session','UserId':'TEST'},{});b.add_response('get_report_metadata',metadata,{'reportId':c['report'],'reportVersion':3})
 if action=='TERMS':b.add_response('get_term_for_report',{'documentPresignedUrl':url,'termToken':'SYNTHETIC_TOKEN'},{'reportId':c['report'],'reportVersion':3})
 else:b.add_response('get_report',{'documentPresignedUrl':url},{'reportId':c['report'],'reportVersion':3,'termToken':'SYNTHETIC_TOKEN'})
 a.activate();b.activate()
 try:
  result=m['retrieve'](c,action,True,c['account'],terms if action=='TERMS' else root/'report',terms if action=='REPORT' else None,m['digest'](pdf) if action=='REPORT' else None,Session,fake_fetch)
  a.assert_no_pending_responses();b.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate()
 assert 'documentPresignedUrl' not in m['encoded'](result).decode()
 if action=='REPORT':assert result['reportSha256']==m['digest'](pdf) and result['agreementChanged'] is False and (root/'report/REPORT.pdf').read_bytes()==pdf
receipt=json.loads((terms/'TERMS-RECEIPT.json').read_text())
for scenario in ['changed-term-reference','unpublished','access-denied','unsafe-service-url']:
 count+=1;a=Stubber(sts);b=Stubber(api);a.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Test/Session','UserId':'TEST'},{});current=copy.deepcopy(metadata)
 if scenario=='changed-term-reference':current['reportDetails']['termArn']='arn:aws:artifact:us-east-1::term/changed'
 if scenario=='unpublished':current['reportDetails']['state']='UNPUBLISHED'
 b.add_response('get_report_metadata',current,{'reportId':c['report'],'reportVersion':3})
 if scenario=='access-denied':b.add_client_error('get_term_for_report',service_error_code='AccessDeniedException',expected_params={'reportId':c['report'],'reportVersion':3})
 if scenario=='unsafe-service-url':b.add_response('get_term_for_report',{'documentPresignedUrl':'https://example.invalid/secret','termToken':'SYNTHETIC_TOKEN'},{'reportId':c['report'],'reportVersion':3})
 a.activate();b.activate()
 try:
  try:m['retrieve'](c,'REPORT' if scenario=='changed-term-reference' else 'TERMS',True,c['account'],root/('blocked-'+scenario),terms,m['digest'](pdf),Session,lambda *args:(_ for _ in ()).throw(AssertionError('Unexpected document HTTP call')))
  except (ValueError,botocore.exceptions.ClientError):pass
  else:raise AssertionError('Blocked document case accepted')
  a.assert_no_pending_responses();b.assert_no_pending_responses();assert not (root/('blocked-'+scenario)).exists()
 finally:a.deactivate();b.deactivate()
for scenario in ['approval','confirmation','missing-terms','wrong-hash','config-drift','expired','changed-bytes','wrong-version-type']:
 count+=1;config=copy.deepcopy(c);saved=copy.deepcopy(receipt);approved=True;confirmation=c['account'];hash_value=m['digest'](pdf);directory=terms
 if scenario=='approval':approved=False
 if scenario=='confirmation':confirmation='999999999999'
 if scenario=='missing-terms':directory=None
 if scenario=='wrong-hash':hash_value='0'*64
 if scenario=='config-drift':config['maxMiB']=2
 if scenario=='expired':saved['capturedAt']=(datetime.datetime.now(datetime.timezone.utc)-datetime.timedelta(hours=2)).isoformat()
 if scenario=='changed-bytes':(terms/'TERMS.bin').write_bytes(pdf+b' changed')
 if scenario=='wrong-version-type':saved['version']=True
 (terms/'TERMS-RECEIPT.json').write_text(json.dumps(saved))
 try:m['retrieve'](config,'REPORT',approved,confirmation,root/('bad-'+scenario),directory,hash_value,lambda:(_ for _ in ()).throw(AssertionError('Session before guard')),fake_fetch)
 except ValueError:pass
 else:raise AssertionError('Bad pre-session case accepted: '+scenario)
 assert not (root/('bad-'+scenario)).exists();(terms/'TERMS.bin').write_bytes(pdf);(terms/'TERMS-RECEIPT.json').write_text(json.dumps(receipt))
for bad in [url.replace('https:','http:'),url.replace('invented.s3.us-east-1.amazonaws.com','127.0.0.1'),url.replace('s3.us-east-1.amazonaws.com','s3.us-west-2.amazonaws.com'),url.replace('us-east-1%2Fs3','us-west-2%2Fs3'),url+'&X-Amz-Signature='+'1'*64,url+'#fragment',url.replace('https://','https://user:pass@'),url.replace('document?','document?X-Amz-Algorithm=OTHER&'),url.replace('https://','https://example.com@')]:
 count+=1
 try:m['approved_url'](bad,'us-east-1')
 except ValueError:pass
 else:raise AssertionError('Unsafe URL accepted')
# Real fetch function with a bounded synthetic HTTP response, no sockets.
original=m['urllib'].request.build_opener
class Response:
 status=200
 def __init__(self,body,headers=None):self.body=body;self.headers=headers or {}
 def __enter__(self):return self
 def __exit__(self,*args):pass
 def read1(self,size):part=self.body[:size];self.body=self.body[size:];return part
class Opener:
 def __init__(self,response):self.response=response
 def open(self,request,timeout):assert timeout==10;return self.response
for body,headers,limit,ok in [(pdf,{},1048576,True),(b'not PDF',{},1048576,False),(pdf,{'Content-Length':'9999999'},100,False),(pdf,{},5,False)]:
 count+=1;m['urllib'].request.build_opener=lambda *args:Opener(Response(body,headers))
 try:
  try:result=m['fetch_pdf'](url,'us-east-1',limit)
  except ValueError:assert not ok
  else:assert ok and result==pdf
 finally:m['urllib'].request.build_opener=original
try:m['NoRedirect']().redirect_request(None,None,None,None,None,None)
except ValueError:count+=1
else:raise AssertionError('Redirect allowed')
saved_argv=sys.argv;sys.argv=['RETRIEVE-REPORT.py','--fetch-terms','--confirm-terms-sha256','0'*64,'--confirm-account',c['account'],'--output',str(root/'unused')]
try:
 try:m['main']()
 except ValueError:count+=1
 else:raise AssertionError('Inactive report-confirmation arguments accepted during terms capture')
finally:sys.argv=saved_argv
print(json.dumps({'cases':count,'sdk':botocore.__version__,'network':False,'documents':'synthetic PDF only','agreementChanges':False}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.equal(r.status,0,'Artifact document model checks failed: '+work);console.log('Saved synthetic document evidence '+work);
