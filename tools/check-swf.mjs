/** Local SDK doubles only; no registrations, executions, histories or task polling. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SWF_SERVICE as blueprint} from '../src/cloud/aws-swf-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'swf-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-workflow',approved:'true'});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const file of ['INSPECT.py','WORKFLOW-CONFIG.json'])writeFileSync(join(work,file),result.files[file]);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'WORKFLOW-CONFIG.json').read_text())
class ClientError(Exception):
 def __init__(self,code):self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is True and kw['region_name']==c['region']
class Session:
 def client(self,name,**kw):assert name in ('sts','swf');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def describe_domain(self,**kw):
  assert kw=={'name':c['name']}
  if scenario in ('preflight','missing'):raise ClientError('UnknownResourceFault')
  if scenario=='denied':raise ClientError('OperationNotPermittedFault')
  return response
 def list_tags_for_resource(self,**kw):
  assert kw=={'resourceArn':c['arn']}
  if scenario=='tags-denied':raise ClientError('OperationNotPermittedFault')
  return {'tags':tags}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config);sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=ClientError)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
def baseline():
 global owner,caller,response,tags
 owner=c['account'];caller='arn:'+c['partition']+':sts::'+owner+':assumed-role/Inspector/session'
 response={'domainInfo':{'name':c['name'],'arn':c['arn'],'status':'REGISTERED'},'configuration':{'workflowExecutionRetentionPeriodInDays':c['days']}}
 tags=[{'key':'Name','value':c['name']}]
cases=['preflight','existing','deprecated-existing','created','missing','denied','owner','partition','name','arn','deprecated','status-missing','retention','info-missing','config-missing','tags','tags-duplicate','tags-denied','bad-region','bad-partition','bad-arn','bad-name','bad-account','bad-days']
for scenario in cases:
 c=copy.deepcopy(original);baseline()
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller='arn:aws-cn:sts::'+owner+':assumed-role/Inspector/session'
 if scenario in ('name','arn'):response['domainInfo'][scenario]='wrong'
 if scenario in ('deprecated','deprecated-existing'):response['domainInfo']['status']='DEPRECATED'
 if scenario=='status-missing':response['domainInfo'].pop('status')
 if scenario=='retention':response['configuration']['workflowExecutionRetentionPeriodInDays']='0'
 if scenario=='info-missing':response.pop('domainInfo')
 if scenario=='config-missing':response.pop('configuration')
 if scenario=='tags':tags=[]
 if scenario=='tags-duplicate':tags*=2
 for suffix,field,value in [('region','region','eu-west-1'),('partition','partition','aws-cn'),('arn','arn','arn:aws:invalid'),('name','name','../invalid'),('account','account','123'),('days','days','NONE')]:
  if scenario=='bad-'+suffix:c[field]=value
 try:
  answer=inspect(c,scenario not in ('preflight','existing','deprecated-existing'),Session())
  assert scenario in ('preflight','created'),scenario+' unexpectedly passed'
  if scenario=='created':assert answer['applicationExecutionProven'] is False
 except (ValueError,ClientError):assert scenario not in ('preflight','created'),scenario+' unexpectedly failed'
for region in ('us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'):
 for days in ('7','30','60','90'):
  scenario='created';c=copy.deepcopy(original);c['region']=region;c['days']=days;c['partition']='aws-us-gov' if region.startswith('us-gov-') else 'aws';c['arn']='arn:'+c['partition']+':swf:'+region+':'+c['account']+':domain/'+c['name'];baseline()
  assert inspect(c,True,Session())['closedHistoryDays']==days
print('24 SDK cases and 24 region/retention combinations passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
