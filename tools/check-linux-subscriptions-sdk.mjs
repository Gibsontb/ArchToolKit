/** Actual offline botocore settings/list scope checks; no discovery or mutation. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{linuxSubscriptionsProgram}from'../src/cloud/aws-linux-subscriptions-files.ts';
const work=mkdtempSync(join(WORK_TMP,'linux-subscriptions-sdk-'));writeFileSync(join(work,'READ.py'),linuxSubscriptionsProgram);writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'READ.py'));calls=0;passed=[]
def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
base={'homeRegion':'us-east-1','sourceRegion':'us-west-2','account':'123456789012','instances':['i-0123456789abcdef0','i-01234567'],'approved':True}
s=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',aws_session_token='SYNTHETIC',region_name='us-east-1')
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
def settings(c):return {'HomeRegions':[c['homeRegion']],'LinuxSubscriptionsDiscovery':'Enabled','Status':'Successful','LinuxSubscriptionsDiscoverySettings':{'OrganizationIntegration':'Disabled','SourceRegions':[c['sourceRegion']]}}
def row(c):return {'AccountID':c['account'],'Region':c['sourceRegion'],'InstanceID':c['instances'][0],'AmiId':'ami-0123456789abcdef0','InstanceType':'m5.large','OsVersion':'Synthetic RHEL','SubscriptionName':'Synthetic subscription','ProductCode':['synthetic-product'],'UsageOperation':'RunInstances:0010','LastUpdatedTime':'2026-12-04T00:00:00Z','RegisteredWithSubscriptionProvider':'Yes','DualSubscription':'No'}
def request(c):return {'Filters':[{'Name':'AccountID','Operator':'equals','Values':[c['account']]},{'Name':'Region','Operator':'equals','Values':[c['sourceRegion']]},{'Name':'InstanceID','Operator':'equals','Values':c['instances']}],'MaxResults':100}
for region in m['REGIONS']:
 c={**base,'homeRegion':region};api=m['make_clients'](c,lambda:s)
 for name,client in api.items():assert client.meta.endpoint_url=='https://'+name+'.'+region+'.amazonaws.com' and client.meta.region_name==region and client.meta.config.signature_version=='v4' and client.meta.config.retries['total_max_attempts']==1
 with Stubber(api['sts']) as st,Stubber(api['license-manager-linux-subscriptions']) as lm:
  st.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Role/Session','UserId':'SYNTHETIC'},{});lm.add_response('get_service_settings',settings(c),{});lm.add_response('list_linux_subscription_instances',{'Instances':[row(c)],'NextToken':'next'},request(c));lm.add_response('list_linux_subscription_instances',{'Instances':[row(c)]},{**request(c),'NextToken':'next'});result=m['inspect'](c,api);calls+=4;st.assert_no_pending_responses();lm.assert_no_pending_responses()
 assert result['discoveredInstanceCount']==1 and result['missingInstanceIds']==['i-01234567'] and result['licensingRightsVerified'] is False and result['ratesIncluded'] is False and result['pages']==2 and len(result['instances'])==1;assert 'StatusMessage' not in result;passed.append(region)
for scenario in ['foreign-account','foreign-region','unselected-id','conflict','repeated-token','empty-token','missing-instances','denied','disabled','org-enabled','in-progress','failed','wrong-home','wrong-source']:
 c=copy.deepcopy(base);api=m['make_clients'](c,lambda:s);state=settings(c);item=row(c);expected=request(c);settings_bad=scenario in ['disabled','org-enabled','in-progress','failed','wrong-home','wrong-source']
 if scenario=='disabled':state['LinuxSubscriptionsDiscovery']='Disabled'
 if scenario=='org-enabled':state['LinuxSubscriptionsDiscoverySettings']['OrganizationIntegration']='Enabled'
 if scenario=='in-progress':state['Status']='InProgress'
 if scenario=='failed':state['Status']='Failed'
 if scenario=='wrong-home':state['HomeRegions']=['eu-west-1']
 if scenario=='wrong-source':state['LinuxSubscriptionsDiscoverySettings']['SourceRegions']=['eu-west-1']
 if scenario=='foreign-account':item['AccountID']='999999999999'
 if scenario=='foreign-region':item['Region']='us-east-1'
 if scenario=='unselected-id':item['InstanceID']='i-fffffffffffffffff'
 with Stubber(api['sts']) as st,Stubber(api['license-manager-linux-subscriptions']) as lm:
  st.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Role/Session','UserId':'SYNTHETIC'},{});lm.add_response('get_service_settings',state,{});calls+=2
  if not settings_bad:
   if scenario=='denied':lm.add_client_error('list_linux_subscription_instances',service_error_code='AccessDeniedException',expected_params=expected);calls+=1
   elif scenario=='conflict':changed={**item,'SubscriptionName':'Different'};lm.add_response('list_linux_subscription_instances',{'Instances':[item,changed]},expected);calls+=1
   elif scenario=='repeated-token':
    lm.add_response('list_linux_subscription_instances',{'Instances':[],'NextToken':'same'},expected);lm.add_response('list_linux_subscription_instances',{'Instances':[],'NextToken':'same'},{**expected,'NextToken':'same'});calls+=2
   elif scenario=='empty-token':lm.add_response('list_linux_subscription_instances',{'Instances':[],'NextToken':''},expected);calls+=1
   elif scenario=='missing-instances':lm.add_response('list_linux_subscription_instances',{},expected);calls+=1
   else:lm.add_response('list_linux_subscription_instances',{'Instances':[item]},expected);calls+=1
  try:m['inspect'](c,api);raise AssertionError('Invalid accepted:'+scenario)
  except (ValueError,botocore.exceptions.ClientError):pass
  st.assert_no_pending_responses();lm.assert_no_pending_responses()
 passed.append(scenario)
api=m['make_clients'](base,lambda:s)
with Stubber(api['sts']) as st,Stubber(api['license-manager-linux-subscriptions']) as lm:
 st.add_response('get_caller_identity',{'Account':'999999999999','Arn':'arn:aws:sts::999999999999:assumed-role/Role/Session','UserId':'SYNTHETIC'},{})
 try:m['inspect'](base,api);raise AssertionError('Foreign querying owner accepted')
 except ValueError:pass
 calls+=1;st.assert_no_pending_responses();lm.assert_no_pending_responses()
passed.append('foreign-querying-owner-before-service-read')
for override in [{'approved':'true'},{'account':123456789012},{'instances':['i-*']},{'instances':['i-01234567','i-01234567']},{'homeRegion':'us-gov-west-1'},{'extra':True}]:
 class NoSession:
  def __init__(self):raise AssertionError('Invalid config reached credentials')
 try:m['make_clients']({**base,**override},NoSession);raise AssertionError('Invalid config accepted')
 except ValueError:pass
passed.append('six-invalid-configs-before-session')
report={'sdk':'botocore','version':botocore.__version__,'actualStubbedCalls':calls,'cases':passed,'networkDisabled':True,'deploymentPerformed':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(r.stdout??'');process.stderr.write(r.stderr??'');console.log('Saved Linux subscription SDK evidence '+join(work,'report.json'));process.exitCode=r.status??1;
