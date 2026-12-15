import {metadataAuthorizationPythonFixture} from './metadata-authorization-fixtures.mjs';
/** Focused real SDK models/Stubber: synthetic AD metadata only, sockets/DNS blocked. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{directoryDataProgram}from'../src/cloud/aws-directory-data-files.ts';
const work=mkdtempSync(join(WORK_TMP,'directory-data-sdk-'));writeFileSync(join(work,'READ-DIRECTORY.py'),directoryDataProgram);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
${metadataAuthorizationPythonFixture("directory-data")}
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ-DIRECTORY.py'));count=0;account='123456789012';directory='d-0123456789';realm='corp.example';base={'region':'us-east-1','account':account,'directory':directory,'operation':'USERS','pages':2,'approved':True,'authorization':synthetic_authorization()}
def deny(*a,**kw):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');clients={}
def actual(name,region):
 key=(name,region)
 if key not in clients:clients[key]=s.client(name,region_name=region,endpoint_url='https://'+name+'.'+region+'.amazonaws.com',config=Config(region_name=region,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':1}))
 return clients[key]
user={'Enabled':True,'SAMAccountName':'InventedUser','SID':'S-1-5-21-100-200-300-1001','GivenName':'Invented'}
group={'GroupScope':'Global','GroupType':'Security','SAMAccountName':'InventedGroup','SID':'S-1-5-21-100-200-300-1002'}
member={'MemberType':'USER','SAMAccountName':'InventedUser','SID':user['SID']}
methods={'USERS':('list_users','Users',user),'GROUPS':('list_groups','Groups',group),'MEMBERS':('list_group_members','Members',member),'GROUPS_FOR_MEMBER':('list_groups_for_member','Groups',group)}
for scenario in ['users','groups','members','groups-for-member','west2','single-region','duplicate-pages','partial','conflict','repeated-token','wrong-directory-response','foreign-realm','foreign-member-realm','owner','wrong-type','inactive','shared-owner','additional-region','disabled','enabling','missing-directory','denied']:
 count+=1;c=copy.deepcopy(base);op={'groups':'GROUPS','members':'MEMBERS','groups-for-member':'GROUPS_FOR_MEMBER','foreign-member-realm':'MEMBERS'}.get(scenario,'USERS');c['operation']=op
 if op in ('MEMBERS','GROUPS_FOR_MEMBER'):c['principal']='InventedGroup' if op=='MEMBERS' else 'InventedUser'
 if scenario=='west2':c['region']='us-west-2'
 region=c['region'];sts=actual('sts',region);ds=actual('ds',region);api=actual('ds-data',region);a=Stubber(sts);b=Stubber(ds);d=Stubber(api)
 identity={'Account':'999999999999' if scenario=='owner' else account,'Arn':'arn:aws:sts::'+('999999999999' if scenario=='owner' else account)+':assumed-role/Test/Session','UserId':'TEST'};a.add_response('get_caller_identity',identity,{})
 eligibility={'DirectoryId':directory,'Name':realm,'Type':'MicrosoftAD','Stage':'Active','Edition':'Standard','RegionsInfo':{'PrimaryRegion':region,'AdditionalRegions':[]}}
 if scenario=='single-region':del eligibility['RegionsInfo']
 if scenario=='wrong-type':eligibility['Type']='ADConnector'
 if scenario=='inactive':eligibility['Stage']='Impaired'
 if scenario=='shared-owner':eligibility['OwnerDirectoryDescription']={'AccountId':'999999999999','DirectoryId':directory}
 if scenario=='additional-region':eligibility['RegionsInfo']['PrimaryRegion']='us-west-2'
 stop_directory=scenario in ('wrong-type','inactive','shared-owner','additional-region','missing-directory')
 if scenario!='owner':b.add_response('describe_directories',{'DirectoryDescriptions':[] if scenario=='missing-directory' else [eligibility]},{'DirectoryIds':[directory]})
 if scenario!='owner' and not stop_directory:b.add_response('describe_directory_data_access',{'DataAccessStatus':{'disabled':'Disabled','enabling':'Enabling'}.get(scenario,'Enabled')},{'DirectoryId':directory})
 method,key,item=methods[op];params={'DirectoryId':directory,'MaxResults':100,'Realm':realm}
 if op in ('MEMBERS','GROUPS_FOR_MEMBER'):params.update(SAMAccountName=c['principal'],MemberRealm=realm)
 stop_data=scenario=='owner' or stop_directory or scenario in ('disabled','enabling')
 if not stop_data:
  response={'DirectoryId':directory,'Realm':realm,key:[copy.deepcopy(item)]}
  if op in ('MEMBERS','GROUPS_FOR_MEMBER'):response['MemberRealm']=realm
  if scenario=='wrong-directory-response':response['DirectoryId']='d-9999999999'
  if scenario=='foreign-realm':response['Realm']='other.example'
  if scenario=='foreign-member-realm':response['MemberRealm']='other.example'
  if scenario=='partial':c['pages']=1;response['NextToken']='more'
  if scenario in ('duplicate-pages','repeated-token'):response['NextToken']='next'
  if scenario=='conflict':response[key].append(dict(item,SAMAccountName='ConflictingName'))
  if scenario=='denied':d.add_client_error(method,service_error_code='AccessDeniedException',expected_params=params)
  else:d.add_response(method,response,params)
  if scenario in ('duplicate-pages','repeated-token'):
   second={'DirectoryId':directory,'Realm':realm,key:[copy.deepcopy(item)]}
   if scenario=='repeated-token':second['NextToken']='next'
   d.add_response(method,second,dict(params,NextToken='next'))
 class Session:
  def client(self,name,**kw):
   assert kw['region_name']==region and kw['endpoint_url']=='https://'+name+'.'+region+'.amazonaws.com';cfg=kw['config'];assert cfg.signature_version=='v4' and cfg.ignore_configured_endpoint_urls is True and cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.retries['total_max_attempts']==1 and cfg.connect_timeout==3 and cfg.read_timeout==10
   if stop_data and name=='ds-data':raise AssertionError('Directory data client created before eligibility/access checks')
   if scenario=='owner' and name=='ds':raise AssertionError('DS client created before owner validation')
   return actual(name,region)
 a.activate();b.activate();d.activate();failure=scenario in ('conflict','repeated-token','wrong-directory-response','foreign-realm','foreign-member-realm','owner','wrong-type','inactive','shared-owner','additional-region','disabled','enabling','missing-directory','denied')
 try:
  try:result=m['collect'](c,True,Session)
  except (ValueError,botocore.exceptions.ClientError):assert failure,scenario
  else:
   assert not failure,scenario;assert result['recordCount']==1;assert result['complete']==(scenario!='partial');assert result['directoryChanged'] is False and result['identityMigrated'] is False;assert result['realm']==realm
   (root/(scenario+'.json')).write_bytes(m['encoded'](result))
  a.assert_no_pending_responses();b.assert_no_pending_responses();d.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate();d.deactivate()
for bad in [dict(base,approved=False),dict(base,pages=True),dict(base,pages=51),dict(base,account=123456789012),dict(base,directory='d-INVALID'),dict(base,region='us-gov-west-1'),dict(base,operation='CREATE_USER'),dict(base,operation='MEMBERS',principal='bad@other.example'),dict(base,unknown=True)]:
 count+=1
 try:m['collect'](bad,True,lambda:(_ for _ in ()).throw(AssertionError('Session before validation')))
 except ValueError:pass
 else:raise AssertionError('Invalid config accepted')
count+=1
try:m['collect'](base,False,lambda:(_ for _ in ()).throw(AssertionError('Session before explicit approval')))
except ValueError:pass
else:raise AssertionError('Approval not required')
for raw in [b'{"operation":"USERS","operation":"GROUPS"}',b'{"pages":NaN}',b' '*65537]:
 count+=1
 try:m['load'](raw)
 except ValueError:pass
 else:raise AssertionError('Invalid JSON accepted')
print(json.dumps({'cases':count,'sdk':botocore.__version__,'operations':4,'network':False,'directoryWrites':False,'principals':'synthetic only'}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');assert.ok(!r.error,'Cannot start configured Python runtime: '+(r.error?.message??''));assert.equal(r.status,0,'Directory data SDK checks failed: '+work);console.log('Saved synthetic directory evidence '+work);
