import {metadataAuthorizationPythonFixture} from './metadata-authorization-fixtures.mjs';
/** Focused real SDK model/Stubber qualification. Synthetic metadata, no AWS/network calls. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{controlCatalogProgram}from'../src/cloud/aws-controlcatalog-files.ts';
const work=mkdtempSync(join(WORK_TMP,'controlcatalog-sdk-'));writeFileSync(join(work,'READ-CATALOG.py'),controlCatalogProgram);
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
${metadataAuthorizationPythonFixture("control-catalog")}
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-CATALOG.py'));account='123456789012';base={'region':'us-east-1','account':account,'operation':'CONTROLS','pages':2,'approved':True,'authorization':synthetic_authorization()};count=0
control='arn:aws:controlcatalog:::control/abc123';alias='arn:aws:controltower:us-east-1::control/AWS-GR_TEST';domain='arn:aws:controlcatalog:::domain/domain1';objective='arn:aws:controlcatalog:::objective/objective1';common='arn:aws:controlcatalog:::common-control/common1';now=datetime.datetime(2026,12,3,tzinfo=datetime.timezone.utc)
def deny(*a,**kw):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1})
sts=s.client('sts',config=cfg);api=s.client('controlcatalog',config=cfg);assert api.meta.endpoint_url=='https://controlcatalog.us-east-1.amazonaws.com'
class Session:
 def client(self,name,**kw):
  assert name in ('sts','controlcatalog');assert kw['region_name']=='us-east-1';assert kw['endpoint_url']=='https://'+name+'.us-east-1.amazonaws.com';c=kw['config'];assert c.signature_version=='v4' and c.ignore_configured_endpoint_urls is True and c.retries['total_max_attempts']==1 and c.connect_timeout==3 and c.read_timeout==10 and c.use_fips_endpoint is False and c.use_dualstack_endpoint is False
  return sts if name=='sts' else api
row={'Arn':control,'Name':'Invented control','Description':'Synthetic test metadata only'}
get=dict(row,Behavior='PREVENTIVE',RegionConfiguration={'Scope':'GLOBAL'})
dom={'Arn':domain,'Name':'Invented domain','Description':'Synthetic domain','CreateTime':now,'LastUpdateTime':now}
obj={'Arn':objective,'Name':'Invented objective','Description':'Synthetic objective','Domain':{'Arn':domain,'Name':'Invented domain'},'CreateTime':now,'LastUpdateTime':now}
com={'Arn':common,'Name':'Invented common control','Description':'Synthetic common control','Domain':{'Arn':domain,'Name':'Invented domain'},'Objective':{'Arn':objective,'Name':'Invented objective'},'CreateTime':now,'LastUpdateTime':now}
framework={'ControlArn':control,'MappingType':'FRAMEWORK','Mapping':{'Framework':{'Name':'SYNTHETIC FRAMEWORK','Item':'TEST-1'}}}
common_map={'ControlArn':control,'MappingType':'COMMON_CONTROL','Mapping':{'CommonControl':{'CommonControlArn':common}}}
relation_enum=api.meta.service_model.shape_for('RelatedControlMappingDetails').members['RelationType'].enum
related={'ControlArn':control,'MappingType':'RELATED_CONTROL','Mapping':{'RelatedControl':{'ControlArn':'arn:aws:controlcatalog:::control/def456','RelationType':relation_enum[0]}}}
def config(op,**kw):
 c=dict(base,operation=op)
 if op=='GET':del c['pages']
 c.update(kw);return c
def run(label,c,calls,want=1,fail=False,owner=account):
 global count
 count+=1;a=Stubber(sts);b=Stubber(api);a.add_response('get_caller_identity',{'Account':owner,'Arn':'arn:aws:sts::'+owner+':assumed-role/Test/Session','UserId':'TEST:Session'},{})
 for method,response,params in calls:
  if response=='DENIED':b.add_client_error(method,service_error_code='AccessDeniedException',expected_params=params)
  else:b.add_response(method,response,params)
 a.activate();b.activate()
 try:
  try:result=m['collect'](c,True,Session)
  except (ValueError,botocore.exceptions.ClientError):assert fail,label
  else:
   assert not fail,label;assert result['recordCount']==want,label;assert result['controlsEnabled'] is False and result['workloadAssessed'] is False and result['authorizationGranted'] is False
   (root/(label+'.json')).write_bytes(m['encoded'](result))
   return result
  finally:a.assert_no_pending_responses();b.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate()
run('controls',config('CONTROLS'),[('list_controls',{'Controls':[row]},{'MaxResults':100})])
run('get-global',config('GET',control=control),[('get_control',get,{'ControlArn':control})])
regional=dict(get,Aliases=[alias],RegionConfiguration={'Scope':'REGIONAL','DeployableRegions':['us-east-1','us-west-2']})
r=run('get-regional-alias',config('GET',control=alias),[('get_control',regional,{'ControlArn':alias})]);assert r['records'][0]['RegionConfiguration']['DeployableRegions']==['us-east-1','us-west-2']
run('domains',config('DOMAINS'),[('list_domains',{'Domains':[dom]},{'MaxResults':100})])
run('objectives-filter',config('OBJECTIVES',domain=domain),[('list_objectives',{'Objectives':[obj]},{'MaxResults':100,'ObjectiveFilter':{'Domains':[{'Arn':domain}]}})])
run('common-filter',config('COMMON',objective=objective),[('list_common_controls',{'CommonControls':[com]},{'MaxResults':100,'CommonControlFilter':{'Objectives':[{'Arn':objective}]}})])
run('mappings-all',config('MAPPINGS',mapping='ALL'),[('list_control_mappings',{'ControlMappings':[framework,common_map,related,copy.deepcopy(framework)]},{'MaxResults':100})],want=3)
for typ,item in [('FRAMEWORK',framework),('COMMON_CONTROL',common_map),('RELATED_CONTROL',related)]:
 run('mapping-'+typ.lower(),config('MAPPINGS',mapping=typ,control=control,common=common),[('list_control_mappings',{'ControlMappings':[item]},{'MaxResults':100,'Filter':{'ControlArns':[control],'CommonControlArns':[common],'MappingTypes':[typ]}})])
r=run('partial',config('CONTROLS',pages=1),[('list_controls',{'Controls':[row],'NextToken':'later'},{'MaxResults':100})]);assert not r['catalogComplete'] and r['resumeToken']=='later'
r=run('resume-final',config('CONTROLS',startToken='later'),[('list_controls',{'Controls':[row]},{'MaxResults':100,'NextToken':'later'})]);assert not r['startedFromBeginning'] and r['pageTraversalComplete'] and not r['catalogComplete']
r=run('duplicate-across-pages',config('CONTROLS'),[('list_controls',{'Controls':[row],'NextToken':'next'},{'MaxResults':100}),('list_controls',{'Controls':[copy.deepcopy(row)]},{'MaxResults':100,'NextToken':'next'})]);assert r['catalogComplete'] and r['recordCount']==1
run('resource-conflict',config('CONTROLS'),[('list_controls',{'Controls':[row,dict(row,Name='Conflicting name')]},{'MaxResults':100})],fail=True)
run('token-repeat',config('CONTROLS'),[('list_controls',{'Controls':[row],'NextToken':'same'},{'MaxResults':100}),('list_controls',{'Controls':[row],'NextToken':'same'},{'MaxResults':100,'NextToken':'same'})],fail=True)
run('unconfirmed-alias',config('GET',control=alias),[('get_control',get,{'ControlArn':alias})],fail=True)
run('denied',config('CONTROLS'),[('list_controls','DENIED',{'MaxResults':100})],fail=True)
run('wrong-owner',config('CONTROLS'),[],fail=True,owner='999999999999')
for bad in [dict(base,approved=False),dict(base,pages=True),dict(base,pages=51),dict(base,region='us-gov-west-1'),dict(base,account=123456789012),dict(base,unknown=True),dict(base,startToken=[]),dict(base,operation='ENABLE'),config('GET',control='arn:aws:controltower:us-gov-west-1::control/ABC')]:
 count+=1
 try:m['collect'](bad,True,lambda:(_ for _ in ()).throw(AssertionError('Session before config rejection')))
 except ValueError:pass
 else:raise AssertionError('Invalid config accepted')
for raw in [b'{"operation":"CONTROLS","operation":"GET"}',b'{"pages":NaN}',b' '*65537]:
 count+=1
 try:m['load'](raw)
 except ValueError:pass
 else:raise AssertionError('Invalid JSON accepted')
count+=1
try:m['collect'](base,False,lambda:(_ for _ in ()).throw(AssertionError('Session before approval')))
except ValueError:pass
else:raise AssertionError('Explicit approval missing')
print(json.dumps({'cases':count,'sdk':botocore.__version__,'operations':6,'network':False,'controlsEnabled':False,'metadata':'synthetic only'}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.ok(!r.error,'Could not start the configured Python runtime: '+(r.error?.message??''));assert.equal(r.status,0,'Control Catalog SDK checks failed: '+work);console.log('Saved synthetic catalog evidence '+work);
