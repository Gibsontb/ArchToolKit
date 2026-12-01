/** Real botocore model/endpoint checks with Stubber and dummy credentials. No network/AWS calls.
 * AWS_SDK_SITE optionally points to an isolated boto3 installation; PYTHON_PATH selects Python.
 */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SERVICECATALOG_SERVICE as blueprint} from '../src/cloud/aws-servicecatalog-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'servicecatalog-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const access of ['staged','consumer']){
 const partition=aws_region.startsWith('us-gov-')?'aws-us-gov':'aws';
 const result=blueprint.build({...defaultValues(blueprint),aws_region,access,account:'123456789012',name:'migration-products',provider:'Approved Platform Team',product:'prod-abcdefghijklm',launch_role:'arn:'+partition+':iam::123456789012:role/catalog/ApprovedLaunch',consumer_role:'arn:'+partition+':iam::123456789012:role/catalog/ApprovedConsumer',approved:'true',grant_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['CATALOG-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
for c in variants:
 for created in (False,True):
  sdk=Config(region_name=c['region'],use_fips_endpoint=True)
  session=boto3.Session(aws_access_key_id='ENDPOINT_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region'])
  clients={name:session.client(name,config=sdk) for name in ('sts','iam','servicecatalog')}
  gov=c['partition']=='aws-us-gov'
  expected={'servicecatalog':'https://servicecatalog-fips.'+c['region']+'.amazonaws.com','iam':'https://iam.us-gov.amazonaws.com' if gov else 'https://iam-fips.amazonaws.com','sts':'https://sts.'+c['region']+'.amazonaws.com' if gov else 'https://sts-fips.'+c['region']+'.amazonaws.com'}
  for name,client in clients.items():assert client.meta.endpoint_url==expected[name],(name,client.meta.endpoint_url)
  stubs={name:Stubber(client) for name,client in clients.items()}
  stubs['sts'].add_response('get_caller_identity',{'UserId':'AROATESTROLE:session','Account':c['account'],'Arn':'arn:'+c['partition']+':sts::'+c['account']+':assumed-role/Inspector/session'},{})
  trust=json.dumps({'Version':'2012-10-17','Statement':[{'Effect':'Allow','Action':'sts:AssumeRole','Principal':{'Service':'servicecatalog.amazonaws.com'}}]})
  for arn in ([c['launchRole']]+([c['consumerRole']] if c['access']=='consumer' else [])):
   role_name=arn.rsplit('/',1)[-1]
   stubs['iam'].add_response('get_role',{'Role':{'Path':'/catalog/','RoleName':role_name,'RoleId':'AROATESTROLEIDENTITY123','Arn':arn,'CreateDate':datetime.datetime(2026,1,1,tzinfo=datetime.timezone.utc),'AssumeRolePolicyDocument':trust}},{'RoleName':role_name})
  sc=stubs['servicecatalog'];pid='port-abcdefghijklm';product={'ProductARN':c['productArn'],'Status':'AVAILABLE','ProductViewSummary':{'ProductId':c['product'],'Type':'CLOUD_FORMATION_TEMPLATE'}}
  sc.add_response('describe_product_as_admin',{'ProductViewDetail':product},{'Id':c['product']})
  sc.add_response('list_provisioning_artifacts',{'ProvisioningArtifactDetails':[{'Id':'pa-abcdefghijklm','Active':True,'Type':'CLOUD_FORMATION_TEMPLATE','SourceRevision':'approved-v1','Guidance':'DEFAULT'}]},{'ProductId':c['product']})
  portfolio={'Id':pid,'ARN':'arn:'+c['partition']+':catalog:'+c['region']+':'+c['account']+':portfolio/'+pid,'DisplayName':c['name'],'ProviderName':c['provider']}
  sc.add_response('list_portfolios',{'PortfolioDetails':[portfolio] if created else []},{'PageSize':20})
  if created:
   sc.add_response('describe_portfolio',{'PortfolioDetail':portfolio,'Tags':[{'Key':'Name','Value':c['name']}]},{'Id':pid})
   sc.add_response('search_products_as_admin',{'ProductViewDetails':[product]},{'PortfolioId':pid,'PageSize':20})
   constraint={'ConstraintId':'cons-abcdefghijklm','Owner':c['account'],'PortfolioId':pid,'ProductId':c['product'],'Type':'LAUNCH'}
   sc.add_response('list_constraints_for_portfolio',{'ConstraintDetails':[constraint]},{'PortfolioId':pid,'PageSize':20})
   sc.add_response('describe_constraint',{'ConstraintDetail':constraint,'ConstraintParameters':json.dumps({'RoleArn':c['launchRole']}),'Status':'AVAILABLE'},{'Id':'cons-abcdefghijklm'})
   principals=[{'PrincipalARN':c['consumerRole'],'PrincipalType':'IAM'}] if c['access']=='consumer' else []
   sc.add_response('list_principals_for_portfolio',{'Principals':principals},{'PortfolioId':pid,'PageSize':20})
   for kind in ('ACCOUNT','ORGANIZATION','ORGANIZATIONAL_UNIT','ORGANIZATION_MEMBER_ACCOUNT'):sc.add_response('describe_portfolio_shares',{'PortfolioShareDetails':[]},{'PortfolioId':pid,'Type':kind,'PageSize':20})
  class BoundSession:
   def client(self,name,**kwargs):
    assert kwargs['config'].use_fips_endpoint is True and kwargs['config'].region_name==c['region']
    return clients[name]
  try:
   for stub in stubs.values():stub.activate()
   answer=inspect(c,pid if created else None,BoundSession());assert answer['effectiveLaunchOrRuntimeProven'] is False
   for stub in stubs.values():stub.assert_no_pending_responses()
  finally:
   for stub in stubs.values():stub.deactivate()
   for client in clients.values():client.close()
print('24 real-SDK model/endpoint preflight/post checks passed; boto3 '+boto3.__version__+', botocore '+botocore.__version__)
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:120000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
