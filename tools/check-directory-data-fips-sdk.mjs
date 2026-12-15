import {metadataAuthorizationPythonFixture} from './metadata-authorization-fixtures.mjs';
/** Published FIPS endpoint-profile delta; synthetic metadata, no network or directory changes. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{directoryDataProgram}from'../src/cloud/aws-directory-data-files.ts';
const work=mkdtempSync(join(WORK_TMP,'directory-data-fips-sdk-'));writeFileSync(join(work,'READ-DIRECTORY.py'),directoryDataProgram);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
${metadataAuthorizationPythonFixture("directory-data")}
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-DIRECTORY.py'));account='123456789012';directory='d-0123456789';realm='corp.example';cases=0;calls=0
def blocked(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=blocked;socket.socket.connect=blocked;socket.getaddrinfo=blocked;socket.socket.connect_ex=blocked
user={'Enabled':True,'SAMAccountName':'InventedUser','SID':'S-1-5-21-100-200-300-1001'}
group={'GroupScope':'Global','GroupType':'Security','SAMAccountName':'InventedGroup','SID':'S-1-5-21-100-200-300-1002'}
member={'MemberType':'USER','SAMAccountName':'InventedUser','SID':user['SID']}
operations={'USERS':('list_users','Users',user),'GROUPS':('list_groups','Groups',group),'MEMBERS':('list_group_members','Members',member),'GROUPS_FOR_MEMBER':('list_groups_for_member','Groups',group)}
def config(region,op='USERS',profile='FIPS_ENDPOINTS'):
 c={'region':region,'account':account,'directory':directory,'operation':op,'pages':2,'approved':True,'authorization':synthetic_authorization(region)}
 if profile is not None:c['endpointProfile']=profile
 if op in ('MEMBERS','GROUPS_FOR_MEMBER'):c['principal']='InventedGroup' if op=='MEMBERS' else 'InventedUser'
 return c
def run(c,scenario='valid'):
 global cases,calls
 cases+=1;region=c['region'];profile=c.get('endpointProfile','STANDARD');suffix='-fips' if profile=='FIPS_ENDPOINTS' else ''
 session=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region)
 clients={name:session.client(name,region_name=region,endpoint_url='https://'+name+suffix+'.'+region+'.amazonaws.com',config=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1})) for name in ('sts','ds','ds-data')}
 for name,client in clients.items():assert client.meta.endpoint_url=='https://'+name+suffix+'.'+region+'.amazonaws.com'
 a=Stubber(clients['sts']);b=Stubber(clients['ds']);d=Stubber(clients['ds-data']);created=[]
 owner='999999999999' if scenario=='owner' else account
 part='aws-us-gov' if scenario=='partition' else 'aws'
 a.add_response('get_caller_identity',{'Account':owner,'Arn':'arn:'+part+':sts::'+owner+':assumed-role/Test/Session','UserId':'TEST'},{});calls+=1
 owner_stop=scenario in ('owner','partition');eligibility_stop=scenario in ('wrong-type','wrong-primary','shared-owner','hybrid');data_stop=owner_stop or eligibility_stop or scenario=='disabled'
 eligibility={'DirectoryId':directory,'Name':realm,'Type':'ADConnector' if scenario=='wrong-type' else 'MicrosoftAD','Stage':'Active','Edition':'Standard','RegionsInfo':{'PrimaryRegion':'us-west-2' if scenario=='wrong-primary' else region,'AdditionalRegions':[]}}
 if scenario=='shared-owner':eligibility['OwnerDirectoryDescription']={'AccountId':'999999999999','DirectoryId':directory}
 if scenario=='hybrid':eligibility['HybridSettings']={'SelfManagedDnsIpAddrs':['192.0.2.10']}
 if not owner_stop:b.add_response('describe_directories',{'DirectoryDescriptions':[eligibility]},{'DirectoryIds':[directory]});calls+=1
 if not owner_stop and not eligibility_stop:b.add_response('describe_directory_data_access',{'DataAccessStatus':'Disabled' if scenario=='disabled' else 'Enabled'},{'DirectoryId':directory});calls+=1
 method,key,item=operations[c['operation']];params={'DirectoryId':directory,'MaxResults':100,'Realm':realm}
 if c['operation'] in ('MEMBERS','GROUPS_FOR_MEMBER'):params.update(SAMAccountName=c['principal'],MemberRealm=realm)
 if not data_stop:
  response={'DirectoryId':directory,'Realm':'foreign.example' if scenario=='foreign-realm' else realm,key:[copy.deepcopy(item)]}
  if c['operation'] in ('MEMBERS','GROUPS_FOR_MEMBER'):response['MemberRealm']=realm
  if scenario=='denied':d.add_client_error(method,service_error_code='AccessDeniedException',expected_params=params)
  else:d.add_response(method,response,params)
  calls+=1
 class Session:
  def client(self,name,**kw):
   created.append(name);assert name in clients and kw['region_name']==region and kw['endpoint_url']=='https://'+name+suffix+'.'+region+'.amazonaws.com'
   cfg=kw['config'];assert cfg.signature_version=='v4' and cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls is True and cfg.retries['total_max_attempts']==1 and cfg.connect_timeout==3 and cfg.read_timeout==10
   return clients[name]
 with a,b,d:
  try:result=m['collect'](c,True,Session)
  except (ValueError,botocore.exceptions.ClientError):assert scenario!='valid',scenario
  else:
   assert scenario=='valid';assert result['endpointProfile']==profile and result['operatorCryptoValidationProven'] is False and result['directoryChanged'] is False and result['identityMigrated'] is False
   assert result['serviceEndpoints']=={name:'https://'+name+suffix+'.'+region+'.amazonaws.com' for name in clients}
   assert result['recordCount']==1 and result['complete'] is True
  a.assert_no_pending_responses();b.assert_no_pending_responses();d.assert_no_pending_responses()
  assert created==(['sts'] if owner_stop else ['sts','ds'] if data_stop else ['sts','ds','ds-data']),'Data client before identity/eligibility checks'
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
 for op in operations:run(config(region,op))
run(config('us-east-1',profile=None))
for scenario in ('owner','partition','wrong-type','wrong-primary','shared-owner','hybrid','disabled','foreign-realm','denied'):run(config('us-east-1'),scenario)
for change in ({'endpointProfile':True},{'endpointProfile':''},{'endpointProfile':'AUTO'},{'endpointProfile':'https://override.invalid'},{'endpointProfile':{}},{'region':'us-gov-west-1'},{'region':'cn-north-1'},{'endpointUrl':'https://override.invalid'},{'approved':False}):
 cases+=1;c=config('us-east-1');c.update(change)
 try:m['collect'](c,True,lambda:(_ for _ in()).throw(AssertionError('Client before validation')))
 except ValueError:pass
 else:raise AssertionError('Bad profile/config accepted')
report={'cases':cases,'actualModeledCalls':calls,'sdk':botocore.__version__,'fipsRegions':['us-east-1','us-east-2','us-west-1','us-west-2'],'operationsPerFipsRegion':4,'clientsPerProfile':['sts','ds','ds-data'],'legacyStandardBaseline':1,'endpointFallback':False,'network':False,'directoryWrites':False,'sdkFipsFlag':False,'operatorCryptoValidationProven':False,'metadata':'synthetic only'}
(root/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid',AWS_USE_FIPS_ENDPOINT:'true',AWS_USE_DUALSTACK_ENDPOINT:'true'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.ok(!r.error,'Cannot start reviewed Python: '+r.error?.message);assert.equal(r.status,0,'Directory FIPS delta failed: '+work);console.log('Saved synthetic FIPS directory evidence '+work);
