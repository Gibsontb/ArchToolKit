import {metadataAuthorizationPythonFixture} from './metadata-authorization-fixtures.mjs';
/** US1 published commercial FIPS profile delta, not a rerun of the prior commercial/GovCloud matrices. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{controlCatalogProgram}from'../src/cloud/aws-controlcatalog-files.ts';
const work=mkdtempSync(join(WORK_TMP,'controlcatalog-fips-sdk-'));writeFileSync(join(work,'READ-CATALOG.py'),controlCatalogProgram);
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
${metadataAuthorizationPythonFixture("control-catalog")}
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-CATALOG.py'));account='123456789012';cases=0;calls=0;now=datetime.datetime(2026,12,5,tzinfo=datetime.timezone.utc)
def blocked(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=blocked;socket.socket.connect=blocked;socket.getaddrinfo=blocked;socket.socket.connect_ex=blocked
def fixture(op='CONTROLS',region='us-east-1',profile='FIPS_ENDPOINTS'):
 part=m['partition'](region);prefix='arn:'+part+':controlcatalog:::';control=prefix+'control/abc123';domain=prefix+'domain/domain1';objective=prefix+'objective/objective1';common=prefix+'common-control/common1'
 c={'region':region,'account':account,'operation':op,'approved':True,'authorization':synthetic_authorization(region)}
 if profile is not None:c['endpointProfile']=profile
 if op!='GET':c['pages']=2
 row={'Arn':control,'Name':'Synthetic control','Description':'Synthetic only'}
 if op=='CONTROLS':response={'Controls':[row]}
 elif op=='GET':c['control']=control;response=dict(row,Behavior='PREVENTIVE',RegionConfiguration={'Scope':'GLOBAL'})
 elif op=='MAPPINGS':c.update(control=control,common=common,mapping='COMMON_CONTROL');response={'ControlMappings':[{'ControlArn':control,'MappingType':'COMMON_CONTROL','Mapping':{'CommonControl':{'CommonControlArn':common}}}]}
 elif op=='DOMAINS':response={'Domains':[{'Arn':domain,'Name':'Synthetic domain','Description':'Synthetic only','CreateTime':now,'LastUpdateTime':now}]}
 elif op=='OBJECTIVES':c['domain']=domain;response={'Objectives':[{'Arn':objective,'Name':'Synthetic objective','Description':'Synthetic only','Domain':{'Arn':domain,'Name':'Synthetic domain'},'CreateTime':now,'LastUpdateTime':now}]}
 else:c['objective']=objective;response={'CommonControls':[{'Arn':common,'Name':'Synthetic common','Description':'Synthetic only','Domain':{'Arn':domain,'Name':'Synthetic domain'},'Objective':{'Arn':objective,'Name':'Synthetic objective'},'CreateTime':now,'LastUpdateTime':now}]}
 return c,response
def run(c,response,scenario='valid'):
 global cases,calls
 cases+=1;region=c['region'];part=m['partition'](region);profile=c.get('endpointProfile','STANDARD');suffix='-fips' if part=='aws' and profile=='FIPS_ENDPOINTS' else ''
 session=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region)
 clients={name:session.client(name,region_name=region,endpoint_url='https://'+name+suffix+'.'+region+'.amazonaws.com',config=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1})) for name in ('sts','controlcatalog')}
 for name,client in clients.items():assert client.meta.endpoint_url=='https://'+name+suffix+'.'+region+'.amazonaws.com'
 a=Stubber(clients['sts']);b=Stubber(clients['controlcatalog']);created=[];callerpart='aws-us-gov' if scenario=='caller-partition' else part
 a.add_response('get_caller_identity',{'Account':account,'Arn':'arn:'+callerpart+':sts::'+account+':assumed-role/Test/Session','UserId':'TEST'},{});calls+=1
 if scenario!='caller-partition':
  method,_=m['OPS'][c['operation']]
  if scenario=='denied':b.add_client_error(method,service_error_code='AccessDeniedException',expected_params=m['params'](c))
  else:b.add_response(method,response,m['params'](c))
  calls+=1
 class Session:
  def client(self,name,**kw):
   created.append(name);assert kw['region_name']==region and kw['endpoint_url']=='https://'+name+suffix+'.'+region+'.amazonaws.com'
   cfg=kw['config'];assert cfg.signature_version=='v4' and cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls is True and cfg.retries['total_max_attempts']==1 and cfg.connect_timeout==3 and cfg.read_timeout==10
   return clients[name]
 with a,b:
  try:result=m['collect'](c,True,Session)
  except (ValueError,botocore.exceptions.ClientError):assert scenario!='valid'
  else:
   assert scenario=='valid';assert result['partition']==part and result['apiEndpoint']=='https://controlcatalog'+suffix+'.'+region+'.amazonaws.com' and result['operatorCryptoValidationProven'] is False and result['controlsEnabled'] is False and result['authorizationGranted'] is False
   expected='AWS_PUBLISHED_GOVCLOUD_FIPS_SERVICE_ENDPOINT' if part=='aws-us-gov' else 'AWS_PUBLISHED_COMMERCIAL_FIPS_SERVER_ENDPOINTS' if profile=='FIPS_ENDPOINTS' else 'COMMERCIAL_STANDARD'
   assert result['serviceEndpointProfile']==expected
  a.assert_no_pending_responses();b.assert_no_pending_responses();assert created==(['sts'] if scenario=='caller-partition' else ['sts','controlcatalog'])
for operation in ('CONTROLS','GET','MAPPINGS','DOMAINS','OBJECTIVES','COMMON'):run(*fixture(operation))
run(*fixture(region='us-gov-west-1',profile=None));run(*fixture(profile=None))
c,r=fixture();run(c,r,'caller-partition');run(c,r,'denied');foreign=copy.deepcopy(r);foreign['Controls'][0]['Arn']='arn:aws-us-gov:controlcatalog:::control/abc123';run(c,foreign,'foreign-response')
for edit in ({'endpointProfile':True},{'endpointProfile':''},{'endpointProfile':'AUTO'},{'endpointProfile':{}},{'region':'us-east-2'},{'region':'us-gov-west-1'},{'region':'us-gov-west-1','endpointProfile':'STANDARD'},{'endpointUrl':'https://override.invalid'}):
 cases+=1;c,_=fixture();c.update(edit)
 try:m['collect'](c,True,lambda:(_ for _ in()).throw(AssertionError('Session before validation')))
 except ValueError:pass
 else:raise AssertionError('Invalid commercial profile/config accepted')
cases+=1;c,_=fixture()
try:m['collect'](c,False,lambda:(_ for _ in()).throw(AssertionError('Session before retention approval')))
except ValueError:pass
else:raise AssertionError('Explicit retention approval not required')
report={'cases':cases,'actualModeledCalls':calls,'sdk':botocore.__version__,'commercialFipsRegion':'us-east-1','fipsOperations':6,'standardLegacyBaseline':1,'govPublishedEndpointBaseline':1,'endpointFallback':False,'sdkFipsFlag':False,'operatorCryptoValidationProven':False,'network':False,'allMetadataSynthetic':True}
(root/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid',AWS_USE_FIPS_ENDPOINT:'true',AWS_USE_DUALSTACK_ENDPOINT:'true'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.ok(!r.error,'Cannot start reviewed Python: '+r.error?.message);assert.equal(r.status,0,'US1 catalog FIPS delta failed: '+work);console.log('Saved synthetic US1 catalog FIPS evidence '+work);
