/** Bounded Cases recipe: full local CFN lint plus actual SDK Stubber reads; no networking. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';
const root=mkdtempSync(join(WORK_TMP,'connect-cases-sdk-'));const b=awsCloudFormationBuild('AWS::Cases::Domain');await b.load();
const fixture={Name:'SyntheticCasesDomain',cases_setup:'NEW_DOMAIN_EXISTING_INSTANCE',aws_region:'us-east-1',cases_account:'123456789012',cases_instance:'arn:aws:connect:us-east-1:123456789012:instance/11111111-2222-3333-4444-555555555555',cases_template:'SyntheticInitialTemplate',cases_authorization:'Synthetic owner TEST-1',cases_prerequisites:'true'};
for(const [file,content]of Object.entries(b.build(fixture,'cases').files))writeFileSync(join(root,file),content);
writeFileSync(join(root,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
sys.path.insert(0,os.environ['CFN_LINT_SITE'])
import boto3,botocore,cfnlint.api
from botocore.stub import Stubber
from botocore.config import Config
root=Path(__file__).parent
def deny(*args,**kwargs):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
document=json.loads((root/'template.json').read_text())
matches=cfnlint.api.lint(json.dumps(document),regions=['us-east-1'])
assert not matches, '\n'.join(str(m) for m in matches)
base=json.loads((root/'CASES-SETUP.json').read_text());module=runpy.run_path(str(root/'PREFLIGHT.py'));count=0
session=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
clients={name:session.client(name,region_name='us-east-1',endpoint_url='https://'+prefix+'.us-east-1.amazonaws.com',config=Config(ignore_configured_endpoint_urls=True)) for name,prefix in [('sts','sts'),('connect','connect'),('connectcases','cases')]}
for name,operations in {'connect':['DescribeInstance','ListIntegrationAssociations','CreateIntegrationAssociation'],'connectcases':['ListDomains','CreateDomain','CreateTemplate']}.items():
 for operation in operations:assert operation in clients[name].meta.service_model.operation_names
assert 'CASES_DOMAIN' in clients['connect'].meta.service_model.operation_model('CreateIntegrationAssociation').input_shape.members['IntegrationType'].enum
for scenario in ['clean','paginated','association-pages','wrong-account','inactive','wrong-instance','existing-association','name-conflict','repeating-token','page-limit','denied']:
 config=copy.deepcopy(base);stubs={name:Stubber(client) for name,client in clients.items()};count+=1
 account='999999999999' if scenario=='wrong-account' else config['account']
 stubs['sts'].add_response('get_caller_identity',{'Account':account,'Arn':'arn:aws:sts::'+account+':assumed-role/Synthetic/Session','UserId':'TEST'},{})
 if scenario!='wrong-account':
  instance={'Id':config['instance'].rsplit('/',1)[1],'Arn':config['instance'],'IdentityManagementType':'CONNECT_MANAGED','InstanceStatus':'CREATION_IN_PROGRESS' if scenario=='inactive' else 'ACTIVE','InboundCallsEnabled':False,'OutboundCallsEnabled':False}
  if scenario=='wrong-instance':instance['Arn']=instance['Arn'].replace('123456789012','999999999999')
  stubs['connect'].add_response('describe_instance',{'Instance':instance},{'InstanceId':instance['Id']})
  if scenario not in ('inactive','wrong-instance'):
   params={'InstanceId':instance['Id'],'IntegrationType':'CASES_DOMAIN','MaxResults':100}
   associations=[] if scenario!='existing-association' else [{'IntegrationAssociationId':'synthetic','IntegrationAssociationArn':'arn:aws:connect:us-east-1:123456789012:instance/'+instance['Id']+'/integration-association/synthetic','InstanceId':instance['Id'],'IntegrationType':'CASES_DOMAIN','IntegrationArn':'arn:aws:cases:us-east-1:123456789012:domain/11111111-2222-3333-4444-555555555555'}]
   if scenario=='denied':stubs['connect'].add_client_error('list_integration_associations',service_error_code='AccessDeniedException',expected_params=params)
   else:stubs['connect'].add_response('list_integration_associations',{'IntegrationAssociationSummaryList':associations,**({'NextToken':'more-associations'} if scenario=='association-pages' else {})},params)
   if scenario=='association-pages':stubs['connect'].add_response('list_integration_associations',{'IntegrationAssociationSummaryList':[]},dict(params,NextToken='more-associations'))
   if scenario not in ('existing-association','denied'):
    first={'domains':[{'domainArn':'arn:aws:cases:us-east-1:123456789012:domain/11111111-2222-3333-4444-555555555555','domainId':'11111111-2222-3333-4444-555555555555','name':config['domainName'] if scenario=='name-conflict' else 'OtherSyntheticDomain'}]}
    if scenario in ('paginated','repeating-token','page-limit'):first['nextToken']='next'
    if scenario=='page-limit':config['maxPages']=1
    stubs['connectcases'].add_response('list_domains',first,{'maxResults':100})
    if scenario in ('paginated','repeating-token'):stubs['connectcases'].add_response('list_domains',{'domains':[],**({'nextToken':'next'} if scenario=='repeating-token' else {})},{'maxResults':100,'nextToken':'next'})
 class Session:
  def client(self,name,**kwargs):
   prefix='cases' if name=='connectcases' else name
   assert kwargs['endpoint_url']=='https://'+prefix+'.us-east-1.amazonaws.com'
   c=kwargs['config'];assert c.signature_version=='v4' and c.ignore_configured_endpoint_urls and c.retries['total_max_attempts']==1 and c.use_fips_endpoint is False and c.use_dualstack_endpoint is False
   if scenario=='wrong-account':assert name=='sts'
   return clients[name]
 for stub in stubs.values():stub.activate()
 try:
  try:result=module['preflight'](config,Session())
  except (ValueError,botocore.exceptions.ClientError):assert scenario not in ('clean','paginated','association-pages'),scenario
  else:assert scenario in ('clean','paginated','association-pages') and result['preflightPassed'] and result['resourcesCreated'] is False,scenario
  for stub in stubs.values():stub.assert_no_pending_responses()
 finally:
  for stub in stubs.values():stub.deactivate()
class NoSession:
 def client(self,*args,**kwargs):raise AssertionError('Client before input approval')
for patch in [{'account':'bad'},{'region':'us-east-2'},{'prerequisitesApproved':False},{'readOnly':False},{'maxPages':0},{'authorization':''},{'instance':base['instance'].replace('123456789012','999999999999')}]:
 count+=1
 try:module['preflight'](dict(base,**patch),NoSession())
 except ValueError:pass
 else:raise AssertionError(patch)
report={'sdk':boto3.__version__,'cases':count,'cfnLintFindings':len(matches),'networkDisabled':True,'liveOperations':False}
(root/'report.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(root,'check.py')],{encoding:'utf8',env:{...process.env,CFN_LINT_SITE:resolve('.work/tmp/cfn-lint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});
if(result.status!==0)throw Error(result.stdout+'\n'+result.stderr);console.log(result.stdout.trim());console.log('Evidence: '+root);
