/** Local SDK doubles: no agent, profile, policy or AWS mutation calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_PROFILER_SERVICE as blueprint} from '../src/cloud/aws-profiler-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'profiler-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-pilot',approved:'true'});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const file of ['INSPECT.py','PROFILER-CONFIG.json'])writeFileSync(join(work,file),result.files[file]);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent
original=json.loads((root/'PROFILER-CONFIG.json').read_text())
class ClientError(Exception):
 def __init__(self,code):self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is False and kw['region_name']==c['region']
class Session:
 def client(self,name,**kw):assert name in ('sts','codeguruprofiler');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def describe_profiling_group(self,**kw):
  assert kw=={'profilingGroupName':c['name']}
  if scenario in ('preflight','missing'):raise ClientError('ResourceNotFoundException')
  if scenario=='denied':raise ClientError('AccessDeniedException')
  return {'profilingGroup':group}
 def list_tags_for_resource(self,**kw):assert kw=={'resourceArn':c['arn']};return {'tags':tags}
 def get_policy(self,**kw):
  assert kw=={'profilingGroupName':c['name']}
  if scenario=='policy':return {'policy':'{}','revisionId':'r1'}
  if scenario=='policy-denied':raise ClientError('AccessDeniedException')
  raise ClientError('ResourceNotFoundException')
sys.modules['boto3']=types.SimpleNamespace(Session=Session)
sys.modules['botocore']=types.ModuleType('botocore')
sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=ClientError)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
cases=['preflight','existing','created','missing','denied','owner','partition','name','arn','platform','enabled','config-missing','tags','policy','policy-denied','bad-region','bad-arn','bad-name','bad-account','bad-platform']
for scenario in cases:
 c=copy.deepcopy(original);owner=c['account'];caller='arn:aws:sts::'+owner+':assumed-role/Inspector/session'
 group={'name':c['name'],'arn':c['arn'],'computePlatform':c['platform'],'agentOrchestrationConfig':{'profilingEnabled':False}};tags={'Name':c['name']}
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller='arn:aws-cn:sts::'+owner+':assumed-role/Inspector/session'
 if scenario in ('name','arn','platform'):group[{'name':'name','arn':'arn','platform':'computePlatform'}[scenario]]='wrong'
 if scenario=='enabled':group['agentOrchestrationConfig']['profilingEnabled']=True
 if scenario=='config-missing':group.pop('agentOrchestrationConfig')
 if scenario=='tags':tags={}
 for suffix,field,value in [('region','region','us-gov-west-1'),('arn','arn','arn:aws:invalid'),('name','name','../invalid'),('account','account','123'),('platform','platform','EC2')]:
  if scenario=='bad-'+suffix:c[field]=value
 try:
  response=inspect(c,scenario not in ('preflight','existing'),Session())
  assert scenario in ('preflight','created'),scenario+' unexpectedly passed'
  if scenario=='created':assert response['collectionOrAccessProven'] is False
 except (ValueError,ClientError):
  assert scenario not in ('preflight','created'),scenario+' unexpectedly failed'
for region in ('us-east-1','us-east-2','us-west-2'):
 for platform in ('Default','AWSLambda'):
  scenario='created';c=copy.deepcopy(original);c['region']=region;c['platform']=platform;c['arn']='arn:aws:codeguru-profiler:'+region+':'+c['account']+':profilingGroup/'+c['name'];owner=c['account'];caller='arn:aws:sts::'+owner+':assumed-role/Inspector/session';tags={'Name':c['name']};group={'name':c['name'],'arn':c['arn'],'computePlatform':platform,'agentOrchestrationConfig':{'profilingEnabled':False}}
  assert inspect(c,True,Session())['platform']==platform
print('20 SDK cases and 6 regional/platform variants passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
