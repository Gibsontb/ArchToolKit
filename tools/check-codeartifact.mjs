/** Exported metadata inspector with strict SDK doubles; never gets tokens or transfers packages. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CODEARTIFACT_SERVICE as blueprint} from '../src/cloud/aws-codeartifact-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'codeartifact-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',domain:'migration-packages',repository:'approved-pilot',account:'123456789012',key:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','ARTIFACT-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'ARTIFACT-CONFIG.json').read_text());c=copy.deepcopy(original)
def baseline():
 return {'account':c['account'],'key':{'Arn':c['key'],'AWSAccountId':c['account'],'KeyManager':'CUSTOMER','KeyState':'Enabled','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT'},'domain':{'arn':c['domainArn'],'name':c['domain'],'owner':c['account'],'status':'Active','encryptionKey':c['key'],'repositoryCount':1,'assetSizeBytes':0},'repositories':[{'arn':c['repoArn'],'name':c['repository']}],'repository':{'arn':c['repoArn'],'name':c['repository'],'domainName':c['domain'],'domainOwner':c['account'],'administratorAccount':c['account'],'upstreams':[],'externalConnections':[]},'packages':[],'policy':None,'policyError':'ResourceNotFoundException','endpoint':'https://'+c['domain']+'-'+c['account']+'.d.codeartifact.'+c['region']+'.amazonaws.com/'+c['format']+'/'+c['repository']+'/'}
class ClientError(Exception):
 def __init__(self,code):self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is False
class Session:
 def __init__(self,**kw):assert kw=={'region_name':c['region']}
 def client(self,name,**kw):assert name in ['sts','kms','codeartifact'];return self
 def get_caller_identity(self):return {'Account':data['account']}
 def describe_key(self,**kw):assert kw=={'KeyId':c['key']};return {'KeyMetadata':data['key']}
 def describe_domain(self,**kw):
  assert kw=={'domain':c['domain'],'domainOwner':c['account']}
  if scenario=='preflight':raise ClientError('ResourceNotFoundException')
  if scenario=='denied':raise ClientError('AccessDeniedException')
  return {'domain':data['domain']}
 def list_repositories_in_domain(self,**kw):
  assert kw['domain']==c['domain'] and kw['domainOwner']==c['account'] and kw['maxResults']==100
  if scenario=='repo-pages':return {'repositories':data['repositories'] if kw.get('nextToken') else [],**({} if kw.get('nextToken') else {'nextToken':'two'})}
  if scenario=='repo-token':return {'repositories':[],'nextToken':'repeat'}
  return {'repositories':data['repositories']}
 def describe_repository(self,**kw):assert kw=={'domain':c['domain'],'domainOwner':c['account'],'repository':c['repository']};return {'repository':data['repository']}
 def list_packages(self,**kw):
  assert kw['domain']==c['domain'] and kw['domainOwner']==c['account'] and kw['repository']==c['repository'] and kw['maxResults']==100
  if scenario in ['package-pages','package-later']:return {'packages':data['packages'] if kw.get('nextToken') else [],**({} if kw.get('nextToken') else {'nextToken':'two'})}
  if scenario=='package-token':return {'packages':[],'nextToken':'repeat'}
  return {'packages':data['packages']}
 def get_domain_permissions_policy(self,**kw):
  assert kw=={'domain':c['domain'],'domainOwner':c['account']}
  if data['policyError']:raise ClientError(data['policyError'])
  return {'policy':data['policy']}
 def get_repository_permissions_policy(self,**kw):
  assert kw=={'domain':c['domain'],'domainOwner':c['account'],'repository':c['repository']}
  if scenario=='repo-policy':return {'policy':{'document':'{}'}}
  if data['policyError']:raise ClientError(data['policyError'])
  return {'policy':data['policy']}
 def list_tags_for_resource(self,**kw):
  assert kw['resourceArn'] in [c['domainArn'],c['repoArn']]
  tags=[{'key':'Name','value':c['domain'] if kw['resourceArn']==c['domainArn'] else c['repository']}]
  if scenario=='tag-missing':tags=[]
  if scenario=='tag-duplicate':tags*=2
  return {'tags':tags}
 def get_repository_endpoint(self,**kw):assert kw=={'domain':c['domain'],'domainOwner':c['account'],'repository':c['repository'],'format':c['format']};return {'repositoryEndpoint':data['endpoint']}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config);sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=ClientError)
cases=['preflight','collision','denied','post','account','key-owner','key-arn','key-state','key-manager','key-spec','key-usage','domain-arn','domain-name','domain-owner','domain-status','domain-key','repo-count','asset-size','repo-pages','repo-token','repo-extra','repo-missing','repo-inventory-arn','repo-inventory-name','repository-arn','repository-name','repository-domain','repository-owner','repository-admin','upstream','external','package','package-pages','package-later','package-token','domain-policy','repo-policy','policy-denied','empty-policy','tag-missing','tag-duplicate','endpoint-http','endpoint-host','endpoint-path','endpoint-user','endpoint-port','endpoint-query','endpoint-fragment']
for scenario in cases:
 c=copy.deepcopy(original);data=baseline()
 changes={'account':('account','000000000000')}
 if scenario=='account':data['account']='000000000000'
 for name,field,value in [('key-owner','AWSAccountId','000000000000'),('key-arn','Arn','other'),('key-state','KeyState','Disabled'),('key-manager','KeyManager','AWS'),('key-spec','KeySpec','RSA_2048'),('key-usage','KeyUsage','SIGN_VERIFY')]:
  if scenario==name:data['key'][field]=value
 for name,field,value in [('domain-arn','arn','other'),('domain-name','name','other'),('domain-owner','owner','000000000000'),('domain-status','status','Deleted'),('domain-key','encryptionKey','other'),('repo-count','repositoryCount',2),('asset-size','assetSizeBytes',1)]:
  if scenario==name:data['domain'][field]=value
 if scenario=='repo-extra':data['repositories']*=2
 if scenario=='repo-missing':data['repositories']=[]
 if scenario=='repo-inventory-arn':data['repositories'][0]['arn']='other'
 if scenario=='repo-inventory-name':data['repositories'][0]['name']='other'
 for name,field in [('repository-arn','arn'),('repository-name','name'),('repository-domain','domainName'),('repository-owner','domainOwner'),('repository-admin','administratorAccount')]:
  if scenario==name:data['repository'][field]='other'
 if scenario=='upstream':data['repository']['upstreams']=[{'repositoryName':'public'}]
 if scenario=='external':data['repository']['externalConnections']=[{'externalConnectionName':'public:npmjs'}]
 if scenario in ['package','package-later']:data['packages']=[{'package':'unexpected'}]
 if scenario=='domain-policy':data.update(policyError=None,policy={'document':'{}'})
 if scenario=='policy-denied':data['policyError']='AccessDeniedException'
 if scenario=='empty-policy':data.update(policyError=None,policy=None)
 if scenario=='endpoint-http':data['endpoint']=data['endpoint'].replace('https:','http:')
 if scenario=='endpoint-host':data['endpoint']=data['endpoint'].replace('.amazonaws.com','.example.org')
 if scenario=='endpoint-path':data['endpoint']=data['endpoint'].replace('/npm/','/pypi/')
 if scenario=='endpoint-user':data['endpoint']=data['endpoint'].replace('https://','https://user@')
 if scenario=='endpoint-port':data['endpoint']=data['endpoint'].replace('.com/','.com:8443/')
 if scenario=='endpoint-query':data['endpoint']+='?token=forbidden'
 if scenario=='endpoint-fragment':data['endpoint']+='#other'
 (root/'ARTIFACT-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py']+([] if scenario in ['preflight','collision','denied'] else ['--deployed']);out=io.StringIO();success=scenario in ['preflight','post','repo-pages','package-pages','empty-policy']
 try:
  with contextlib.redirect_stdout(out):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
 except (ValueError,ClientError):assert not success,scenario
 else:
  assert success,scenario
  report=json.loads(out.getvalue());assert report['fipsAccessQualified'] is False
  if scenario!='preflight':assert report['emptyRepositoryMetadataVerified'] is True and report['packageMigrationProven'] is False
for region in ['us-east-1','us-east-2','us-west-2']:
 for format in ['npm','pypi','maven','nuget']:
  c=copy.deepcopy(original)
  for field in ['region','key','domainArn','repoArn']:c[field]=c[field].replace('us-east-1',region)
  c['format']=format;data=baseline();scenario='variant';(root/'ARTIFACT-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py','--deployed']
  with contextlib.redirect_stdout(io.StringIO()):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
(root/'ARTIFACT-CONFIG.json').write_text(json.dumps(original))
print(str(len(cases))+' CodeArtifact owner/key/scope/policy/empty/endpoint cases and12region/format variants passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
