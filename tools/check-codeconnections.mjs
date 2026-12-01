/** Exported pending/available metadata inspector with SDK doubles; no OAuth/tokens/source access. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CODECONNECTIONS_SERVICE as blueprint} from '../src/cloud/aws-codeconnections-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'codeconnections-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-source',account:'123456789012',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','SOURCE-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'SOURCE-CONFIG.json').read_text());c=copy.deepcopy(original);uuid='12345678-abcd-4bcd-8bcd-123456789abc'
def baseline():
 global arn
 arn=c['prefix']+uuid
 connection={'ConnectionArn':arn,'ConnectionName':c['name'],'ConnectionStatus':'PENDING','OwnerAccountId':c['account'],'ProviderType':c['provider']}
 return {'account':c['account'],'connections':[copy.deepcopy(connection)],'connection':connection,'tags':[{'Key':'Name','Value':c['name']}]}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is True
class Session:
 def __init__(self,**kw):assert kw=={'region_name':c['region']}
 def client(self,name,**kw):assert name in ['sts','codeconnections'];return self
 def get_caller_identity(self):return {'Account':data['account']}
 def list_connections(self,**kw):
  assert kw['MaxResults']==100 and 'ProviderTypeFilter' not in kw
  if scenario=='denied':raise RuntimeError('AccessDeniedException')
  if scenario=='pages':return {'Connections':data['connections'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='token':return {'Connections':[],'NextToken':'repeat'}
  return {'Connections':data['connections']}
 def get_connection(self,**kw):assert kw=={'ConnectionArn':arn};return {'Connection':data['connection']}
 def list_tags_for_resource(self,**kw):assert kw=={'ResourceArn':arn};return {'Tags':data['tags']}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
cases=['preflight','collision','pages','token','denied','wrong-account','duplicate','inventory-owner','inventory-arn','inventory-region','legacy-inventory','shared-inventory','missing','pending','available','available-too-soon','pending-too-late','error','returned-arn','returned-owner','name','provider','host','tags','duplicate-tag']
for scenario in cases:
 c=copy.deepcopy(original);data=baseline()
 if scenario=='preflight':data['connections']=[]
 if scenario=='wrong-account':data['account']='000000000000'
 if scenario=='duplicate':data['connections']*=2
 if scenario=='inventory-owner':data['connections'][0]['OwnerAccountId']='000000000000'
 if scenario=='inventory-arn':data['connections'][0]['ConnectionArn']='other'
 if scenario=='inventory-region':data['connections'][0]['ConnectionArn']=arn.replace(c['region'],'us-west-2')
 if scenario=='legacy-inventory':data['connections'][0].update(ConnectionArn=arn.replace(':codeconnections:',':codestar-connections:'),ConnectionName='legacy-source')
 if scenario=='shared-inventory':data['connections'][0].update(ConnectionArn=arn.replace(c['account'],'000000000000'),OwnerAccountId='000000000000')
 if scenario=='missing':data['connections']=[]
 if scenario in ['available','pending-too-late']:data['connection']['ConnectionStatus']='AVAILABLE'
 if scenario=='error':data['connection']['ConnectionStatus']='ERROR'
 if scenario=='returned-arn':data['connection']['ConnectionArn']=arn.replace(c['account'],'000000000000')
 if scenario=='returned-owner':data['connection']['OwnerAccountId']='000000000000'
 if scenario=='name':data['connection']['ConnectionName']='other'
 if scenario=='provider':data['connection']['ProviderType']='GitLab'
 if scenario=='host':data['connection']['HostArn']='arn:aws:codeconnections:us-east-1:'+c['account']+':host/'+uuid
 if scenario=='tags':data['tags']=[]
 if scenario=='duplicate-tag':data['tags']*=2
 (root/'SOURCE-CONFIG.json').write_text(json.dumps(c));pre=scenario in ['preflight','collision','token','denied','wrong-account','duplicate','inventory-owner','inventory-arn','inventory-region','legacy-inventory','shared-inventory'];sys.argv=['INSPECT.py']+([] if pre else ['--connection',arn])+(['--available'] if scenario in ['available','available-too-soon'] else []);out=io.StringIO();success=scenario in ['preflight','pages','legacy-inventory','shared-inventory','pending','available']
 try:
  with contextlib.redirect_stdout(out):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
 except (ValueError,RuntimeError):assert not success,scenario
 else:
  assert success,scenario
  report=json.loads(out.getvalue())
  if pre:assert report['providerAuthorizationProven'] is False
  else:assert report['connectionMetadataVerified'] is True and report['repositoryAccessProven'] is False and report['pipelineExecutionAuthorized'] is False
for region in ['us-east-1','us-east-2','us-west-2']:
 for provider in ['GitHub','GitLab','Bitbucket']:
  c=copy.deepcopy(original);c.update(region=region,prefix=original['prefix'].replace('us-east-1',region),provider=provider);data=baseline();scenario='variant';(root/'SOURCE-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py','--connection',arn]
  with contextlib.redirect_stdout(io.StringIO()):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
(root/'SOURCE-CONFIG.json').write_text(json.dumps(original))
print(str(len(cases))+' CodeConnections owner/pending/available/shared/legacy cases and9region/provider variants passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
