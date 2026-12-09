/** New bootstrap SDK contracts only; no repetition of existing pilot/cutover suite. */
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';import {join,resolve} from 'node:path';import {spawnSync} from 'node:child_process';import {WORK_TMP} from './work.mjs';import {AWS_MGN_BOOTSTRAP_SERVICE} from '../src/cloud/aws-mgn-bootstrap-service.ts';
const fixture=Function('return ('+readFileSync('src/cloud/aws-mgn-bootstrap-service.test.ts','utf8').match(/export const MGN_BOOTSTRAP_FIXTURE=(\{[^\n]+\});/)[1]+')')(),out=mkdtempSync(join(WORK_TMP,'mgn-bootstrap-sdk-'));for(const[n,t]of Object.entries(AWS_MGN_BOOTSTRAP_SERVICE.build(fixture).files))writeFileSync(join(out,n),t);
writeFileSync(join(out,'check.py'),String.raw`import copy,json,os,runpy,socket,sys,tempfile,hashlib,time
from pathlib import Path
from datetime import datetime,timezone
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3
from botocore.stub import Stubber
root=Path(__file__).parent;module=runpy.run_path(str(root/'BOOTSTRAP.py'));base,sha=module['read_json'](root/'BOOTSTRAP-CONFIG.json');count=0;modeled=0
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
def case(mode,kind):
 global count,modeled
 count+=1;c=copy.deepcopy(base);folder=Path(tempfile.mkdtemp(dir=root));(folder/'BOOTSTRAP-CONFIG.json').write_bytes((root/'BOOTSTRAP-CONFIG.json').read_bytes());calls=[];updates=0
 sid='s-1234567890abcdefg';arn='arn:aws:mgn:us-east-1:123456789012:source-server/'+sid
 desired={'stagingAreaSubnetId':c['staging'],'associateDefaultSecurityGroup':False,'replicationServersSecurityGroupsIDs':c['groups'],'ebsEncryption':'CUSTOM','ebsEncryptionKeyArn':c['kms'],'dataPlaneRouting':'PRIVATE_IP','createPublicIP':False,'internetProtocol':'IPV4','defaultLargeStagingDiskType':'GP3','useFipsEndpoint':False,'storeSnapshotOnLocalZone':False}
 settings=dict(desired,sourceServerID=sid,replicatedDisks=[{'deviceName':d['deviceName'],'isBootDisk':d['isBootDisk']} for d in c['disks']])
 src={'sourceServerID':sid,'arn':arn,'isArchived':False,'userProvidedID':c['userId'],'replicationType':'AGENT_BASED','lifeCycle':{'state':'STOPPED'},'dataReplicationInfo':{'dataReplicationState':'STOPPED'},'sourceProperties':{'identificationHints':{'vmWareUuid':c['biosUuid'],'hostname':c['hostname']},'os':{'fullString':'Ubuntu 22.04.5 LTS'},'disks':[{'deviceName':d['deviceName'],'bytes':d['bytes']} for d in c['disks']]}}
 if kind=='wrong-uuid':src['sourceProperties']['identificationHints']['vmWareUuid']='22222222-2222-3333-4444-555555555555'
 if kind=='cloud-id':src['sourceProperties']['identificationHints']['awsInstanceID']='i-1234567890abcdef0'
 if kind=='disk':src['sourceProperties']['disks'][0]['bytes']+=1
 if kind=='boot':settings['replicatedDisks'][0]['isBootDisk']=False
 if kind=='archived':src['isArchived']=True
 if kind=='active':src['dataReplicationInfo']['dataReplicationState']='CONTINUOUS'
 if kind=='foreign-arn':src['arn']=arn.replace(c['account'],'999999999999')
 if kind=='drift':settings['createPublicIP']=True
 session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=c['region']);clients={n:session.client(n,endpoint_url='https://'+n+'.us-east-1.amazonaws.com') for n in ('sts','mgn','ec2','kms')}
 class Proxy:
  def __init__(self,name):self.name=name
  def __getattr__(self,method):
   def invoke(**args):
    global modeled
    nonlocal updates
    modeled+=1;calls.append(method);client=clients[self.name]
    if method=='get_caller_identity':response={'Account':'999999999999' if kind=='caller' else c['account'],'Arn':'arn:aws:iam::123456789012:user/Synthetic','UserId':'synthetic'}
    elif method=='describe_source_servers':
     items=[] if mode in ('inspect','preflight') and kind not in ('collision','repeat') else [src]
     if kind=='duplicate':items*=2
     response={'items':items}
     if kind=='repeat':response={'items':[],'nextToken':'repeat'}
    elif method=='describe_replication_configuration_templates':response={'items':[] if kind=='uninitialized' else [{'replicationConfigurationTemplateID':'rct-1234567890abcdefg'}]}
    elif method=='describe_subnets':response={'Subnets':[{'SubnetId':c['staging'],'VpcId':'vpc-0123456789abcdef0','OwnerId':c['account'],'State':'available','MapPublicIpOnLaunch':False}]}
    elif method=='describe_route_tables':response={'RouteTables':[{'VpcId':'vpc-0123456789abcdef0','RouteTableId':'rtb-0123456789abcdef0','Routes':[{'GatewayId':'igw-12345678' if kind=='public' else 'local','DestinationCidrBlock':'10.0.0.0/16','State':'active'}]}]}
    elif method=='describe_security_groups':response={'SecurityGroups':[{'GroupId':c['groups'][0],'OwnerId':c['account'],'VpcId':'vpc-0123456789abcdef0'}]}
    elif method=='describe_key':response={'KeyMetadata':{'KeyId':'11111111-2222-3333-4444-555555555555','Arn':c['kms'],'AWSAccountId':c['account'],'KeyManager':'CUSTOMER','KeyState':'Disabled' if kind=='key' else 'Enabled','KeyUsage':'ENCRYPT_DECRYPT','KeySpec':'SYMMETRIC_DEFAULT'}}
    elif method=='get_replication_configuration':response=settings
    elif method=='update_replication_configuration':
     updates+=1;assert args==dict(desired,sourceServerID=sid);response=settings
    elif method=='start_replication':assert args=={'sourceServerID':sid};response=src
    elif method=='get_launch_configuration':response={'sourceServerID':sid,'ec2LaunchTemplateID':'lt-0123456789abcdef0'}
    else:raise AssertionError(method)
    with Stubber(client) as stub:
     if kind=='ambiguous' and method in ('update_replication_configuration','start_replication'):stub.add_client_error(method,service_error_code='InternalServerException',expected_params=args)
     else:stub.add_response(method,response,args)
     result=getattr(client,method)(**args);stub.assert_no_pending_responses();return result
   return invoke
 class Session:
  def client(self,name,**kw):
   assert kw['endpoint_url']=='https://'+name+'.us-east-1.amazonaws.com' and kw['region_name']=='us-east-1';cfg=kw['config'];assert cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls and cfg.retries=={'total_max_attempts':1};assert cfg.connect_timeout==5 and cfg.read_timeout==10;return Proxy(name)
 if mode in ('apply-settings','start-replication'):
  module['write_receipt'](folder,'SOURCE-RECEIPT.json' if mode=='apply-settings' else 'SETTINGS-RECEIPT.json','source' if mode=='apply-settings' else 'settings',sha,c,sid)
  if kind=='stale':
   p=folder/('SOURCE-RECEIPT.json' if mode=='apply-settings' else 'SETTINGS-RECEIPT.json');v=json.loads(p.read_text());v['createdEpoch']-=901;p.write_text(json.dumps(v))
  if kind=='reserved':(folder/('APPLY-SETTINGS-REQUEST.json' if mode=='apply-settings' else 'START-REPLICATION-REQUEST.json')).write_text('{}')
  if kind=='config-drift':(folder/'BOOTSTRAP-CONFIG.json').write_text(json.dumps(dict(c,authorization='Changed after approval')))
 success=kind=='ok'
 try:
  result=module['operate'](c,sha,folder,mode,'wrong' if kind=='confirm' else sid,'0'*64 if kind=='sha' else sha,Session())
 except Exception:
  if success:raise
 else:
  assert success,(mode,kind)
  if mode=='handoff':assert result['sourceArn']==arn and result['nextBuilder']=='aws_service_mgn_pilot' and result['readyForPilot'] is False and result['biosUuid']==c['biosUuid'] and result['userProvidedID']==c['userId']
  if mode=='preflight':assert (folder/'PREFLIGHT-RECEIPT.json').exists()
  if mode=='inspect-source':assert (folder/'SOURCE-RECEIPT.json').exists()
  if mode=='apply-settings':assert (folder/'SETTINGS-RECEIPT.json').exists() and calls.count('update_replication_configuration')==1
  if mode=='start-replication':assert calls.count('start_replication')==1
 if kind not in ('ok','ambiguous'):assert 'update_replication_configuration' not in calls and 'start_replication' not in calls
 if kind=='ambiguous':assert sum(calls.count(n) for n in ('update_replication_configuration','start_replication'))==1 and not (folder/'SETTINGS-RECEIPT.json').exists() if mode=='apply-settings' else calls.count('start_replication')==1
for mode in ('inspect','preflight','inspect-source','apply-settings','start-replication','handoff'):case(mode,'ok')
for kind in ('caller','collision','repeat','uninitialized','public','key'):case('preflight',kind)
for kind in ('wrong-uuid','cloud-id','disk','boot','archived','active','foreign-arn','duplicate'):case('start-replication',kind)
for mode in ('apply-settings','start-replication'):
 for kind in ('confirm','sha','stale','reserved','ambiguous','config-drift'):case(mode,kind)
case('start-replication','drift')
class NoSession:
 def client(self,*a,**k):raise AssertionError('SDK before config validation')
for key,value in [('diskScope',''),('diskScope','RDM_UNRESOLVED'),('region','us-gov-west-1'),('biosUuid','vm-1'),('account','123'),('approved',False),('disks',[{'deviceName':'sda','bytes':True,'isBootDisk':True}])]:
 count+=1;c=copy.deepcopy(base);c[key]=value
 try:module['operate'](c,sha,root,session=NoSession())
 except ValueError:pass
 else:raise AssertionError(key)
class LargeScan:
 def __init__(self,pages):self.pages=pages;self.calls=0
 def client(self,name,**kwargs):return self
 def get_caller_identity(self):return {'Account':base['account']}
 def describe_source_servers(self,**kwargs):
  self.calls+=1;offset=(self.calls-1)*100
  result={'items':[{'sourceServerID':'s-'+str(offset+i).zfill(17)} for i in range(100)]}
  if self.calls<self.pages:result['nextToken']='page-'+str(self.calls)
  return result
 def describe_replication_configuration_templates(self,**kwargs):raise RuntimeError('Scan complete; stop synthetic before unrelated checks')
for pages,expected in ((201,201),(501,500)):
 count+=1;scan=LargeScan(pages)
 try:module['operate'](copy.deepcopy(base),sha,root,session=scan)
 except (ValueError,RuntimeError):pass
 else:raise AssertionError('Synthetic scan should stop before unrelated metadata')
 assert scan.calls==expected,(pages,scan.calls)
report={'sdk':boto3.__version__,'scenarios':count,'modeledCalls':modeled,'networkDisabled':True,'liveOperations':False,'existingPilotCutoverSuiteRepeated':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const run=spawnSync(process.env.PYTHON||'python',[join(out,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(run.status!==0)throw Error(run.stdout+'\n'+run.stderr);console.log(run.stdout.trim());console.log(out);
