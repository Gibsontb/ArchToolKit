import {metadataAuthorizationPythonFixture} from './metadata-authorization-fixtures.mjs';
/** Delta qualification: GovCloud partition/endpoints, with one unchanged commercial baseline. No network calls. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{controlCatalogProgram}from'../src/cloud/aws-controlcatalog-files.ts';
const work=mkdtempSync(join(WORK_TMP,'controlcatalog-gov-sdk-'));writeFileSync(join(work,'READ-CATALOG.py'),controlCatalogProgram);
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
${metadataAuthorizationPythonFixture("control-catalog")}
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-CATALOG.py'));account='123456789012';cases=0;calls=0
def deny(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny;socket.socket.connect_ex=deny
now=datetime.datetime(2026,12,5,tzinfo=datetime.timezone.utc)
def setup(region):
 s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region)
 cfg=Config(region_name=region,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1})
 return s.client('sts',config=cfg),s.client('controlcatalog',config=cfg)
def fixture(region,operation,mapping='ALL',alias=False):
 part=m['partition'](region);prefix='arn:'+part+':controlcatalog:::';control=prefix+'control/abc123';domain=prefix+'domain/domain1';objective=prefix+'objective/objective1';common=prefix+'common-control/common1'
 c={'region':region,'account':account,'operation':operation,'approved':True,'authorization':synthetic_authorization(region)}
 if operation!='GET':c['pages']=2
 row={'Arn':control,'Name':'Synthetic control','Description':'Synthetic metadata only'}
 if operation=='CONTROLS':response={'Controls':[row]}
 elif operation=='GET':
  c['control']=control;response=dict(row,Behavior='PREVENTIVE',RegionConfiguration={'Scope':'GLOBAL'})
  if alias:c['control']='arn:'+part+':controltower:'+region+'::control/REGIONAL';response['Aliases']=[c['control']]
 elif operation=='DOMAINS':response={'Domains':[{'Arn':domain,'Name':'Synthetic domain','Description':'Synthetic only','CreateTime':now,'LastUpdateTime':now}]}
 elif operation=='OBJECTIVES':c['domain']=domain;response={'Objectives':[{'Arn':objective,'Name':'Synthetic objective','Description':'Synthetic only','Domain':{'Arn':domain,'Name':'Synthetic domain'},'CreateTime':now,'LastUpdateTime':now}]}
 elif operation=='COMMON':c['objective']=objective;response={'CommonControls':[{'Arn':common,'Name':'Synthetic common','Description':'Synthetic only','Domain':{'Arn':domain,'Name':'Synthetic domain'},'Objective':{'Arn':objective,'Name':'Synthetic objective'},'CreateTime':now,'LastUpdateTime':now}]}
 else:
  c.update(control=control,common=common,mapping=mapping)
  if mapping=='COMMON_CONTROL':detail={'CommonControl':{'CommonControlArn':common}}
  elif mapping=='RELATED_CONTROL':detail={'RelatedControl':{'ControlArn':prefix+'control/def456','RelationType':'COMPLEMENTARY'}}
  else:detail={'Framework':{'Name':'SYNTHETIC','Item':'TEST-1'}}
  response={'ControlMappings':[{'ControlArn':control,'MappingType':'FRAMEWORK' if mapping=='ALL' else mapping,'Mapping':detail}]}
 return c,response
def run(c,responses,fail=False,owner=None,ownerpart=None,api_error=False):
 global cases,calls
 cases+=1;region=c['region'];part=m['partition'](region);sts,api=setup(region);a=Stubber(sts);b=Stubber(api)
 principalpart=ownerpart or part;expectedowner=owner or account
 a.add_response('get_caller_identity',{'Account':expectedowner,'Arn':'arn:'+principalpart+':sts::'+expectedowner+':assumed-role/Test/Session','UserId':'TEST:Session'},{});calls+=1
 method,key=m['OPS'][c['operation']];base=m['params'](c)
 if owner is None and ownerpart is None:
  token=c.get('startToken')
  for response in responses:
   request=dict(base)
   if token:request['NextToken']=token
   if api_error:b.add_client_error(method,service_error_code='AccessDeniedException',expected_params=request)
   else:b.add_response(method,response,request)
   calls+=1;token=response.get('NextToken')
 clients=[]
 class Session:
  def client(self,name,**kw):
   clients.append(name)
   assert name in ('sts','controlcatalog');assert kw['region_name']==region;assert kw['endpoint_url']=='https://'+name+'.'+region+'.amazonaws.com'
   cfg=kw['config'];assert cfg.signature_version=='v4' and cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls is True and cfg.retries['total_max_attempts']==1 and cfg.connect_timeout==3 and cfg.read_timeout==10
   return sts if name=='sts' else api
 with a,b:
  try:result=m['collect'](c,True,Session)
  except Exception:
   if not fail:raise
  else:
   assert not fail,'Unexpected success';assert result['partition']==part and result['region']==region and result['operatorCryptoValidationProven'] is False and result['controlsEnabled'] is False and result['authorizationGranted'] is False
   assert result['apiEndpoint']=='https://controlcatalog.'+region+'.amazonaws.com'
   assert result['serviceEndpointProfile']==('AWS_PUBLISHED_GOVCLOUD_FIPS_SERVICE_ENDPOINT' if part=='aws-us-gov' else 'COMMERCIAL_STANDARD')
  a.assert_no_pending_responses();b.assert_no_pending_responses()
  assert clients==(['sts'] if owner is not None or ownerpart is not None else ['sts','controlcatalog']),'Catalog client created before exact caller validation'
for region in ('us-gov-east-1','us-gov-west-1'):
 for op in ('CONTROLS','GET','MAPPINGS','DOMAINS','OBJECTIVES','COMMON'):
  c,r=fixture(region,op,alias=op=='GET')
  if op=='CONTROLS':first=copy.deepcopy(r);first['NextToken']='next-page';second={'Controls':[dict(r['Controls'][0],Arn='arn:aws-us-gov:controlcatalog:::control/def456')]};run(c,[first,second])
  else:run(c,[r])
 for kind in ('COMMON_CONTROL','RELATED_CONTROL'):
  c,r=fixture(region,'MAPPINGS',mapping=kind)
  if kind=='RELATED_CONTROL':
   _,api=setup(region);r['ControlMappings'][0]['Mapping']['RelatedControl']['RelationType']=api.meta.service_model.shape_for('RelatedControlMappingDetails').members['RelationType'].enum[0]
  run(c,[r])
 c,r=fixture(region,'CONTROLS');run(c,[],True,owner='999999999999');run(c,[],True,ownerpart='aws');foreign=copy.deepcopy(r);foreign['Controls'][0]['Arn']='arn:aws:controlcatalog:::control/abc123';run(c,[foreign],True);run(c,[r],True,api_error=True)
c,r=fixture('us-gov-east-1','COMMON');r['CommonControls'][0]['Domain']['Arn']='arn:aws:controlcatalog:::domain/domain1';run(c,[r],True)
c,r=fixture('us-gov-east-1','GET',alias=True);r['Aliases']=['arn:aws:controltower:us-east-1::control/REGIONAL'];run(c,[r],True)
c,r=fixture('us-east-1','CONTROLS');run(c,[r])
for edit in ({'region':'cn-north-1'},{'region':'us-gov-east-2'},{'approved':False},{'account':123456789012},{'operation':'GET','control':'arn:aws:controlcatalog:::control/abc123'},{'operation':'GET','control':'arn:aws-us-gov:controltower:us-east-1::control/ABC'},{'operation':'OBJECTIVES','domain':'arn:aws:controlcatalog:::domain/domain1'},{'operation':'COMMON','objective':'arn:aws:controlcatalog:::objective/objective1'},{'operation':'MAPPINGS','mapping':'COMMON_CONTROL','common':'arn:aws:controlcatalog:::common-control/common1'}):
 cases+=1;c,_=fixture('us-gov-east-1','CONTROLS');c.update(edit)
 try:m['collect'](c,True,lambda:(_ for _ in()).throw(AssertionError('Client created before config rejection')))
 except ValueError:pass
 else:raise AssertionError('Bad config accepted')
report={'cases':cases,'actualModeledCalls':calls,'sdk':botocore.__version__,'govRegions':['us-gov-east-1','us-gov-west-1'],'govOperations':6,'commercialBaseline':1,'partitionRejections':True,'nestedForeignMetadataRejected':True,'pinnedPublishedServiceEndpoints':True,'sdkFipsFlag':False,'operatorCryptoValidationProven':False,'noNetwork':True,'allMetadataSynthetic':True}
(root/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');assert.ok(!result.error,'Cannot start reviewed Python runtime: '+result.error?.message);assert.equal(result.status,0,'GovCloud catalog delta checks failed: '+work);console.log('Saved synthetic GovCloud catalog evidence '+work);
