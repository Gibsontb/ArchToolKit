/** Local SDK doubles; no provisioning, external engine invocation, IAM, principal or share writes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SERVICECATALOG_SERVICE as blueprint} from '../src/cloud/aws-servicecatalog-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'servicecatalog-inspect-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const access of ['staged','consumer']){
 const partition=aws_region.startsWith('us-gov-')?'aws-us-gov':'aws';
 const result=blueprint.build({...defaultValues(blueprint),aws_region,access,account:'123456789012',name:'migration-products',provider:'Approved Platform Team',product:'prod-abcdefghijklm',launch_role:'arn:'+partition+':iam::123456789012:role/catalog/ApprovedLaunch',consumer_role:'arn:'+partition+':iam::123456789012:role/catalog/ApprovedConsumer',approved:'true',grant_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['CATALOG-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());original=variants[0]
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is True and kw['region_name']==c['region']
def paged(operation,key,data,arguments):
 assert arguments['PageSize']==20
 prefix={'list_portfolios':'portfolios','search_products_as_admin':'products','list_constraints_for_portfolio':'constraints','list_principals_for_portfolio':'principals','describe_portfolio_shares':'shares'}[operation]
 if scenario==prefix+'-denied':raise RuntimeError('AccessDenied')
 if scenario==prefix+'-token':return {key:[],'NextPageToken':'repeat'}
 if scenario==prefix+'-pages':return {key:data if arguments.get('PageToken') else [],**({} if arguments.get('PageToken') else {'NextPageToken':'two'})}
 return {key:data}
class Session:
 def client(self,name,**kw):assert name in ('sts','iam','servicecatalog');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def describe_product_as_admin(self,**kw):assert kw=={'Id':c['product']};return {'ProductViewDetail':product}
 def list_provisioning_artifacts(self,**kw):
  assert kw=={'ProductId':c['product']};calls['artifacts']+=1
  return {'ProvisioningArtifactDetails':artifacts,**({'NextPageToken':'unsupported'} if scenario=='artifact-token' else {})}
 def get_role(self,**kw):
  if scenario=='role-denied':raise RuntimeError('AccessDenied')
  if kw=={'RoleName':c['launchRole'].rsplit('/',1)[-1]}:return {'Role':launch}
  assert c['access']=='consumer' and kw=={'RoleName':c['consumerRole'].rsplit('/',1)[-1]};return {'Role':consumer}
 def list_portfolios(self,**kw):return paged('list_portfolios','PortfolioDetails',portfolios,kw)
 def describe_portfolio(self,**kw):assert kw=={'Id':pid};return {'PortfolioDetail':portfolio,'Tags':tags}
 def search_products_as_admin(self,**kw):assert kw['PortfolioId']==pid;return paged('search_products_as_admin','ProductViewDetails',products,kw)
 def list_constraints_for_portfolio(self,**kw):assert kw['PortfolioId']==pid and 'ProductId' not in kw;return paged('list_constraints_for_portfolio','ConstraintDetails',constraints,kw)
 def describe_constraint(self,**kw):assert kw=={'Id':'cons-abcdefghijklm'};return constraint_response
 def list_principals_for_portfolio(self,**kw):assert kw['PortfolioId']==pid;return paged('list_principals_for_portfolio','Principals',principals,kw)
 def describe_portfolio_shares(self,**kw):
  assert kw['PortfolioId']==pid and kw['Type'] in ('ACCOUNT','ORGANIZATION','ORGANIZATIONAL_UNIT','ORGANIZATION_MEMBER_ACCOUNT');calls['shares'].append(kw['Type'])
  data=[{'Type':kw['Type']}] if scenario=={'ACCOUNT':'share-account','ORGANIZATION':'share-org','ORGANIZATIONAL_UNIT':'share-ou','ORGANIZATION_MEMBER_ACCOUNT':'share-member'}[kw['Type']] else []
  return paged('describe_portfolio_shares','PortfolioShareDetails',data,kw)
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
def baseline():
 global owner,caller,pid,product,artifacts,launch,consumer,portfolio,portfolios,tags,products,constraints,constraint_response,principals,calls
 owner=c['account'];caller='arn:'+c['partition']+':sts::'+owner+':assumed-role/Inspector/session';pid='port-abcdefghijklm';calls={'artifacts':0,'shares':[]}
 product={'ProductARN':c['productArn'],'Status':'AVAILABLE','ProductViewSummary':{'ProductId':c['product'],'Type':'CLOUD_FORMATION_TEMPLATE'}}
 artifacts=[{'Id':'pa-abcdefghijklm','Active':True,'Type':'CLOUD_FORMATION_TEMPLATE','SourceRevision':'approved-v1','Guidance':'DEFAULT'}]
 launch={'Arn':c['launchRole'],'AssumeRolePolicyDocument':{'Statement':[{'Effect':'Allow','Action':'sts:AssumeRole','Principal':{'Service':'servicecatalog.amazonaws.com'}}]}};consumer={'Arn':c.get('consumerRole')}
 portfolio={'Id':pid,'ARN':'arn:'+c['partition']+':catalog:'+c['region']+':'+owner+':portfolio/'+pid,'DisplayName':c['name'],'ProviderName':c['provider']};portfolios=[copy.deepcopy(portfolio)];tags=[{'Key':'Name','Value':c['name']}];products=[copy.deepcopy(product)]
 constraints=[{'ConstraintId':'cons-abcdefghijklm','Owner':owner,'PortfolioId':pid,'ProductId':c['product'],'Type':'LAUNCH'}]
 constraint_response={'ConstraintDetail':copy.deepcopy(constraints[0]),'Status':'AVAILABLE','ConstraintParameters':json.dumps({'RoleArn':c['launchRole']})}
 principals=[{'PrincipalARN':c['consumerRole'],'PrincipalType':'IAM'}] if c['access']=='consumer' else []
cases=['preflight','existing','post','consumer-post','consumer-arn','owner','partition','product-arn','product-id','product-status','product-external','product-terraform','artifact-none','artifact-duplicate','artifact-type','artifact-token','inactive-artifact','launch-arn','role-trust','role-action','role-shared','role-service-array','role-action-list','role-denied','portfolio-missing','portfolio-duplicate','portfolio-id','portfolio-arn','portfolio-provider','tags','tags-duplicate','products-extra','constraint-extra','constraint-owner','constraint-product','constraint-type','constraint-status','constraint-role','constraint-local-role','constraint-description','constraint-response-owner','principals-extra','consumer-principal-type','consumer-principal-arn','share-account','share-org','share-ou','share-member','bad-region','bad-role','bad-mode','bad-pid']
for prefix in ('portfolios','products','constraints','principals','shares'):
 cases.extend(prefix+'-'+suffix for suffix in ('pages','token','denied'))
passing={'preflight','post','consumer-post','inactive-artifact','role-service-array','role-action-list','constraint-description'}|{prefix+'-pages' for prefix in ('portfolios','products','constraints','principals','shares')}
for scenario in cases:
 c=copy.deepcopy(variants[1] if scenario.startswith('consumer-') else original);baseline();argument=pid
 if scenario=='preflight':portfolios=[];argument=None
 if scenario=='existing':argument=None
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller=caller.replace('arn:aws:','arn:aws-cn:')
 if scenario=='product-arn':product['ProductARN']=c['productArn'].replace(c['account'],'000000000000')
 if scenario=='product-id':product['ProductViewSummary']['ProductId']='prod-wrong'
 if scenario=='product-status':product['Status']='CREATING'
 if scenario in ('product-external','product-terraform'):product['ProductViewSummary']['Type']='EXTERNAL' if scenario=='product-external' else 'TERRAFORM_OPEN_SOURCE'
 if scenario=='artifact-none':artifacts=[]
 if scenario=='artifact-duplicate':artifacts*=2
 if scenario=='artifact-type':artifacts[0]['Type']='EXTERNAL'
 if scenario=='inactive-artifact':artifacts.append({'Id':'pa-inactive','Active':False,'Type':'EXTERNAL'})
 if scenario=='launch-arn':launch['Arn']='wrong'
 if scenario=='consumer-arn':consumer['Arn']='wrong'
 statement=launch['AssumeRolePolicyDocument']['Statement'][0]
 if scenario=='role-trust':statement['Principal']={'AWS':'*'}
 if scenario=='role-action':statement['Action']='*'
 if scenario=='role-shared':launch['AssumeRolePolicyDocument']['Statement'].append({'Effect':'Allow','Action':'sts:AssumeRole','Principal':{'Service':'ec2.amazonaws.com'}})
 if scenario=='role-service-array':statement['Principal']['Service']=['servicecatalog.amazonaws.com']
 if scenario=='role-action-list':statement['Action']=['sts:AssumeRole']
 if scenario=='portfolio-missing':portfolios=[]
 if scenario=='portfolio-duplicate':portfolios*=2
 if scenario=='portfolio-id':portfolios[0]['Id']='port-wrong'
 if scenario=='portfolio-arn':portfolio['ARN']='wrong'
 if scenario=='portfolio-provider':portfolio['ProviderName']='wrong'
 if scenario=='tags':tags=[]
 if scenario=='tags-duplicate':tags*=2
 if scenario=='products-extra':products*=2
 if scenario=='constraint-extra':constraints*=2
 if scenario in ('constraint-owner','constraint-product','constraint-type'):constraints[0][{'constraint-owner':'Owner','constraint-product':'ProductId','constraint-type':'Type'}[scenario]]='wrong'
 if scenario=='constraint-status':constraint_response['Status']='CREATING'
 if scenario=='constraint-role':constraint_response['ConstraintParameters']=json.dumps({'RoleArn':'wrong'})
 if scenario=='constraint-local-role':constraint_response['ConstraintParameters']=json.dumps({'LocalRoleName':'ApprovedLaunch'})
 if scenario=='constraint-description':constraint_response['ConstraintDetail']['Description']='Optional response-only metadata'
 if scenario=='constraint-response-owner':constraint_response['ConstraintDetail']['Owner']='000000000000'
 if scenario=='principals-extra':principals=[{'PrincipalARN':'*','PrincipalType':'IAM_PATTERN'}]
 if scenario=='consumer-principal-type':principals[0]['PrincipalType']='IAM_PATTERN'
 if scenario=='consumer-principal-arn':principals[0]['PrincipalARN']='wrong'
 if scenario=='bad-region':c['region']='eu-west-1'
 if scenario=='bad-role':c['launchRole']='arn:aws:iam::000000000000:role/Foreign'
 if scenario=='bad-mode':c['access']='all'
 if scenario=='bad-pid':argument='invalid'
 try:
  answer=inspect(c,argument,Session());assert scenario in passing,scenario+' unexpectedly passed';assert answer['effectiveLaunchOrRuntimeProven'] is False
  if argument:assert set(calls['shares'])=={'ACCOUNT','ORGANIZATION','ORGANIZATIONAL_UNIT','ORGANIZATION_MEMBER_ACCOUNT'}
 except (ValueError,RuntimeError):
  assert scenario not in passing,scenario+' unexpectedly failed'
  if scenario in ('product-external','product-terraform'):assert calls['artifacts']==0
for c in variants:
 scenario='post';baseline();answer=inspect(c,pid,Session());assert answer['consumerAssociationCount']==(1 if c['access']=='consumer' else 0)
print(str(len(cases))+' SDK cases and12 generated region/access variants passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
