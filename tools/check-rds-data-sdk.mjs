/** Source-exact generated Data API client, botocore models/Stubber only; no network or SQL execution. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{RDS_DATA_PROGRAM}from'../src/cloud/aws-rds-data-files.ts';const out=mkdtempSync(join(WORK_TMP,'rds-data-sdk-'));writeFileSync(join(out,'DATA-API.py'),RDS_DATA_PROGRAM);writeFileSync(join(out,'test.py'),String.raw`import contextlib,hashlib,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
network_calls=0
def blocked(*a,**k):
 global network_calls
 network_calls+=1;raise AssertionError('Network blocked')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
from botocore.validate import validate_parameters
root=Path(__file__).parent;program=runpy.run_path(str(root/'DATA-API.py'));results=[]
from botocore.config import Config
model_endpoints=[]
for region in ('us-east-1','us-west-2'):
 for service in ('sts','rds','secretsmanager','rds-data'):
  modeled=boto3.Session(aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE').client(service,region_name=region,config=Config(use_fips_endpoint=True))
  expected='https://'+service+'-fips.'+region+'.amazonaws.com';assert modeled.meta.endpoint_url==expected;model_endpoints.append({'region':region,'service':service,'modeledFipsEndpoint':expected})
def fixture(region,engine,version):
 payload={'database':'syntheticdb','sql':'SELECT :synthetic','parameters':[{'name':'synthetic','value':{'stringValue':'SYNTHETIC_PRIVATE_DATA'}}],'continueAfterTimeout':False};raw=json.dumps(payload).encode();file=root/(region+'.json');file.write_bytes(raw)
 c={'v':1,'region':region,'account':'123456789012','clusterArn':'arn:aws:rds:'+region+':123456789012:cluster:synthetic','secretArn':'arn:aws:secretsmanager:'+region+':123456789012:secret:synthetic-AbCd12','engine':engine,'engineVersion':version,'requestSha256':hashlib.sha256(raw).hexdigest(),'classification':'UNCLASSIFIED','receivingBoundary':'SYNTHETIC owner boundary','decisionReference':'SYNTHETIC decision','cryptoReference':'SYNTHETIC applicability','independentlyVerified':False,'authorizationGranted':False};return c,file
class Session:
 def __init__(self,c,mode='safe'):self.c=c;self.mode=mode;self.clients={};self.calls=[]
 def client(self,service,**kwargs):
  assert kwargs['region_name']==self.c['region'] and kwargs['endpoint_url']=='https://'+service+'-fips.'+self.c['region']+'.amazonaws.com'
  cfg=kwargs['config'];assert cfg.use_fips_endpoint is True and cfg.signature_version=='v4' and cfg.retries['total_max_attempts']==1 and cfg.ignore_configured_endpoint_urls is True
  client=boto3.Session(aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE',region_name=self.c['region']).client(service,**kwargs);stub=Stubber(client)
  if service=='sts':stub.add_response('get_caller_identity',{'Account':'999999999999' if self.mode=='caller' else self.c['account'],'Arn':'arn:aws:iam::123456789012:role/Synthetic','UserId':'SYNTHETIC'}, {})
  if service=='rds':stub.add_response('describe_db_clusters',{'DBClusters':[{'DBClusterArn':self.c['clusterArn'],'Engine':'postgres' if self.mode=='ordinary' else self.c['engine'],'EngineVersion':self.c['engineVersion'],'Status':'available','HttpEndpointEnabled':self.mode!='disabled'}]}, {'DBClusterIdentifier':self.c['clusterArn']})
  if service=='secretsmanager':stub.add_response('describe_secret',{'ARN':self.c['secretArn'],'Name':'synthetic'},{'SecretId':self.c['secretArn']})
  if service=='rds-data':
   expected=program['prepare'](self.c,current_file);validate_parameters(expected,client.meta.service_model.operation_model('ExecuteStatement').input_shape)
   stub.add_response('execute_statement',{'columnMetadata':[{'name':'duplicate','typeName':'text'},{'name':'duplicate','typeName':'text'}],'records':[[{'stringValue':'first'},{'stringValue':'second'}]],'numberOfRecordsUpdated':0},expected)
  stub.activate();self.clients[service]=(client,stub);self.calls.append(service);return client
for region,engine,version in [('us-east-1','aurora-postgresql','16.4'),('us-west-2','aurora-mysql','8.0.mysql_aurora.3.08.0')]:
 c,current_file=fixture(region,engine,version);s=Session(c);reply=program['execute_reviewed'](c,current_file,owner_execute=True,session_factory=lambda **_:s);assert reply['records']==[[{'stringValue':'first'},{'stringValue':'second'}]] and [x['name'] for x in reply['columnMetadata']]==['duplicate','duplicate'];assert s.calls==['sts','rds','secretsmanager','rds-data']
 for _,stub in s.clients.values():stub.assert_no_pending_responses()
 results.append({'region':region,'engine':engine,'modelConformance':True,'stubbedOperations':s.calls,'orderedDuplicateColumnResultsPreserved':True})
c,current_file=fixture('us-east-1','aurora-postgresql','16.4')
for mode in ('caller','ordinary','disabled'):
 s=Session(c,mode)
 try:program['execute_reviewed'](c,current_file,owner_execute=True,session_factory=lambda **_:s);raise AssertionError('Expected hold')
 except program['RequestError']:pass
 assert 'rds-data' not in s.calls;results.append({'negative':mode,'noStatementCall':True})
for label,raw in [('duplicate',b'{"sql":"x","sql":"SYNTHETIC_PRIVATE_DATA"}'),('arrayParameter',json.dumps({'database':'syntheticdb','sql':'SELECT :synthetic','parameters':[{'name':'synthetic','value':{'arrayValue':{'stringValues':['x']}}}],'continueAfterTimeout':False}).encode())]:
 current_file.write_bytes(raw);bad={**c,'requestSha256':hashlib.sha256(raw).hexdigest()};called=[]
 try:program['execute_reviewed'](bad,current_file,owner_execute=True,session_factory=lambda **_:called.append('unexpected'));raise AssertionError('Expected local hold')
 except Exception as e:assert 'SYNTHETIC_PRIVATE_DATA' not in str(e)
 assert not called;results.append({'negative':label,'beforeCredentials':True})
c,current_file=fixture('us-east-1','aurora-postgresql','16.4');configfile=root/'context.json';configfile.write_text(json.dumps(c));old=sys.argv;sys.argv=['DATA-API.py','--config',str(configfile),'--request',str(current_file)];output=io.StringIO()
try:
 with contextlib.redirect_stdout(output):
  try:runpy.run_path(str(root/'DATA-API.py'),run_name='__main__')
  except SystemExit as e:assert e.code==0
finally:sys.argv=old
assert 'SYNTHETIC_PRIVATE_DATA' not in output.getvalue() and 'SELECT' not in output.getvalue();assert json.loads(output.getvalue())['executionRequested'] is False
results.append({'offlinePreparation':True,'noPayloadOutput':True});assert network_calls==0
(root/'report.json').write_text(json.dumps({'status':'PASS','botocore':botocore.__version__,'results':results,'modeledFipsEndpoints':model_endpoints,'sourceProgramSha256':hashlib.sha256((root/'DATA-API.py').read_bytes()).hexdigest(),'networkCalls':network_calls,'awsCalls':0,'sqlExecuted':False},indent=2))
`);const p=spawnSync(process.env.ATK_TEST_PYTHON??'python3',[join(out,'test.py')],{encoding:'utf8',timeout:30000,env:{...process.env,AWS_SDK_SITE:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:4*1024*1024,windowsHide:true});writeFileSync(join(out,'test.log'),(p.stdout??'')+(p.stderr??''));assert.equal(p.status,0,p.stderr||p.stdout);console.log(out);
