/** Exact generated entitlement reader; SDK models/Stubber only, no requests to AWS. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{AWS_MARKETPLACE_ENTITLEMENT_SERVICE as b}from'../src/cloud/aws-marketplace-entitlement-service.ts';import{marketplaceEntitlementFixture}from'../src/testing/aws-marketplace-entitlement.ts';const out=mkdtempSync(join(WORK_TMP,'marketplace-entitlement-sdk-')),built=b.build(marketplaceEntitlementFixture());assert.deepEqual(built.findings,[]);for(const[n,t]of Object.entries(built.files))writeFileSync(join(out,n),t);writeFileSync(join(out,'test.py'),String.raw`import contextlib,copy,datetime,hashlib,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE']);network_calls=0
def blocked(*a,**k):
 global network_calls
 network_calls+=1;raise AssertionError('Network blocked')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
from botocore.validate import validate_parameters
root=Path(__file__).parent;program=runpy.run_path(str(root/'READ-ENTITLEMENTS.py'));c=json.loads((root/'ENTITLEMENT-CONTEXT.json').read_text());results=[];request=program['validate'](c)
def row(value,dimension='capacity',day=1):return {'ProductCode':c['productCode'],'CustomerAWSAccountId':c['customerAccount'],'CustomerIdentifier':'SYNTHETIC_OPAQUE_NOT_RETAINED','Dimension':dimension,'Value':value,'ExpirationDate':datetime.datetime(2027,1,day,tzinfo=datetime.timezone.utc)}
class Session:
 def __init__(self,mode='safe'):self.mode=mode;self.calls=[];self.stubbers=[]
 def client(self,service,**kwargs):
  assert kwargs['region_name']=='us-east-1' and kwargs['config'].use_fips_endpoint is False and kwargs['config'].ignore_configured_endpoint_urls is True and kwargs['config'].retries['total_max_attempts']==1
  expected='https://sts.us-east-1.amazonaws.com' if service=='sts' else 'https://entitlement.marketplace.us-east-1.amazonaws.com';assert kwargs['endpoint_url']==expected
  api=boto3.Session(aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE').client(service,**kwargs);stub=Stubber(api)
  if service=='sts':stub.add_response('get_caller_identity',{'Account':'999999999999' if self.mode=='caller' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Synthetic','UserId':'SYNTHETIC'}, {})
  else:
   assert api.meta.service_model.metadata['signingName']=='aws-marketplace';validate_parameters(request,api.meta.service_model.operation_model('GetEntitlements').input_shape)
   if self.mode in ('product','customer','legacy'):
    bad=row({'IntegerValue':0});bad['ProductCode']='other' if self.mode=='product' else c['productCode'];bad['CustomerAWSAccountId']='000000000000' if self.mode=='customer' else c['customerAccount']
    if self.mode=='legacy':del bad['CustomerAWSAccountId']
    stub.add_response('get_entitlements',{'Entitlements':[bad]},request)
   elif self.mode=='token':
    stub.add_response('get_entitlements',{'Entitlements':[],'NextToken':'repeat'},request);stub.add_response('get_entitlements',{'Entitlements':[],'NextToken':'repeat'},{**request,'NextToken':'repeat'})
   else:
    stub.add_response('get_entitlements',{'Entitlements':[],'NextToken':'page-two'},request)
    stub.add_response('get_entitlements',{'Entitlements':[row({'IntegerValue':0}),row({'BooleanValue':False})],'NextToken':'page-three'},{**request,'NextToken':'page-two'})
    stub.add_response('get_entitlements',{'Entitlements':[row({'DoubleValue':0.0},day=2),row({'StringValue':'0'},day=3)]},{**request,'NextToken':'page-three'})
  stub.activate();self.calls.append(service);self.stubbers.append(stub);return api
s=Session();reply=program['read_reviewed'](c,owner_execute=True,session_factory=lambda **_:s);rows=reply['entitlements'];assert reply['complete'] and reply['pages']==3 and len(rows)==4;assert [r['Value'] for r in rows]==[{'IntegerValue':0},{'BooleanValue':False},{'DoubleValue':0.0},{'StringValue':'0'}];assert rows[0]['ExpirationDate']!=rows[2]['ExpirationDate'];assert all(r['Dimension']=='capacity' for r in rows);assert 'SYNTHETIC_OPAQUE_NOT_RETAINED' not in str(reply);assert reply['legalRightsVerified'] is False and reply['pricesInferred'] is False
for stub in s.stubbers:stub.assert_no_pending_responses()
results.append({'allPagesIncludingEmpty':True,'orderedRepeatedDimensionsAndExpirations':True,'typedZeroFalseValuesPreserved':True,'legacyOpaqueIdentifierNotRetained':True,'modelConformance':True})
for mode in ('caller','product','customer','legacy','token'):
 s=Session(mode)
 try:program['read_reviewed'](c,owner_execute=True,session_factory=lambda **_:s);raise AssertionError('Expected hold')
 except ValueError:pass
 results.append({'negative':mode,'noSuccessfulPartialSet':True})
for label,change in [('changedSource',{'customerAccount':'999999999999'}),('fipsRequired',{'fipsRequired':True}),('noSeller',{'sellerRegistered':False})]:
 calls=[]
 try:program['read_reviewed']({**c,**change},owner_execute=True,session_factory=lambda **_:calls.append('bad'));raise AssertionError('Expected local hold')
 except ValueError:pass
 assert not calls;results.append({'negative':label,'beforeClients':True})
old=os.environ.get('AWS_USE_FIPS_ENDPOINT');os.environ['AWS_USE_FIPS_ENDPOINT']='true';calls=[]
try:
 try:program['read_reviewed'](c,owner_execute=True,session_factory=lambda **_:calls.append('bad'));raise AssertionError('Expected host-policy hold')
 except ValueError:pass
 assert not calls
finally:
 if old is None:os.environ.pop('AWS_USE_FIPS_ENDPOINT',None)
 else:os.environ['AWS_USE_FIPS_ENDPOINT']=old
results.append({'hostFipsPolicyHeldBeforeClients':True})
oldargs=sys.argv;sys.argv=['READ-ENTITLEMENTS.py','--config',str(root/'ENTITLEMENT-CONTEXT.json')];output=io.StringIO()
try:
 with contextlib.redirect_stdout(output):
  try:runpy.run_path(str(root/'READ-ENTITLEMENTS.py'),run_name='__main__')
  except SystemExit as e:assert e.code==0
finally:sys.argv=oldargs
assert json.loads(output.getvalue())['executionRequested'] is False and c['customerAccount'] not in output.getvalue();assert network_calls==0
results.append({'offlinePreparationNoDataOutput':True});(root/'report.json').write_text(json.dumps({'status':'PASS','botocore':botocore.__version__,'sourceProgramSha256':hashlib.sha256((root/'READ-ENTITLEMENTS.py').read_bytes()).hexdigest(),'results':results,'networkCalls':network_calls,'awsCalls':0},indent=2))
`);const p=spawnSync(process.env.ATK_TEST_PYTHON??'python3',[join(out,'test.py')],{encoding:'utf8',timeout:30000,env:{...process.env,AWS_SDK_SITE:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:4*1024*1024,windowsHide:true});writeFileSync(join(out,'test.log'),(p.stdout??'')+(p.stderr??''));assert.equal(p.status,0,p.stderr||p.stdout);console.log(out);
