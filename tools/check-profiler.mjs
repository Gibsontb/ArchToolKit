/** Local SDK doubles: no agent, profile, policy or AWS mutation calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_PROFILER_SERVICE as blueprint,profilerRegions} from '../src/cloud/aws-profiler-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'profiler-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-pilot',approved:'true'});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const file of ['INSPECT.py','PROFILER-CONFIG.json'])writeFileSync(join(work,file),result.files[file]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent
original=json.loads((root/'PROFILER-CONFIG.json').read_text())
class ClientError(Exception):
 def __init__(self,code):self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw):assert kw=={'region_name':c['region'],'signature_version':'v4','use_fips_endpoint':False,'use_dualstack_endpoint':False,'ignore_configured_endpoint_urls':True,'retries':{'total_max_attempts':3,'mode':'standard'}}
sessions=0
class Session:
 def __init__(self,**kwargs):
  global sessions
  sessions+=1;assert kwargs in ({},{'region_name':c['region']})
 def client(self,name,**kw):assert name in ('sts','codeguruprofiler') and kw['region_name']==c['region'];return self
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
for region in ${JSON.stringify(profilerRegions)}:
 for platform in ('Default','AWSLambda'):
  scenario='created';c=copy.deepcopy(original);c['region']=region;c['platform']=platform;c['arn']='arn:aws:codeguru-profiler:'+region+':'+c['account']+':profilingGroup/'+c['name'];owner=c['account'];caller='arn:aws:sts::'+owner+':assumed-role/Inspector/session';tags={'Name':c['name']};group={'name':c['name'],'arn':c['arn'],'computePlatform':platform,'agentOrchestrationConfig':{'profilingEnabled':False}}
  assert inspect(c,True,Session())['platform']==platform
c=copy.deepcopy(original)
module=runpy.run_path(str(root/'INSPECT.py'))
invalid=[]
for key in c:
 bad=copy.deepcopy(c);del bad[key];invalid.append(json.dumps(bad))
 for value in [None,True,[],{},123,'INVALID VALUE']:
  bad=copy.deepcopy(c);bad[key]=value;invalid.append(json.dumps(bad))
for patch in [{'region':'us-gov-west-1'},{'name':'n'*256},{'platform':'EC2'},{'arn':'other'},{'extra':'unexpected'}]:
 bad=copy.deepcopy(c);bad.update(patch);invalid.append(json.dumps(bad))
invalid+=['[]','null','{"name":"first","name":"second"}',json.dumps(c)[:-1]+',"extra":NaN}',json.dumps(c)[:-1]+',"extra":Infinity}',' '*65537,'{']
for raw in invalid:
 (root/'PROFILER-CONFIG.json').write_text(raw);before=sessions
 try: module['inspect'](module['load_configuration']())
 except (ValueError,RuntimeError): pass
 else: raise AssertionError('Invalid config accepted')
 assert sessions==before,'Invalid configuration created a credential session'
before=sessions
for flag in [None,0,1,'false',[],{}]:
 try: module['inspect'](c,flag)
 except ValueError: pass
 else: raise AssertionError('Invalid operation flag accepted')
assert sessions==before
(root/'PROFILER-CONFIG.json').write_text(json.dumps(original))
saved=Session.describe_profiling_group
def private_error(self,**kwargs): raise RuntimeError('PRIVATE_PROVIDER_ERROR')
Session.describe_profiling_group=private_error
try:
 for malformed in [False,True]:
  (root/'PROFILER-CONFIG.json').write_text('{' if malformed else json.dumps(original));sys.argv=['INSPECT.py'];before=sessions
  with contextlib.redirect_stdout(io.StringIO()) as output,contextlib.redirect_stderr(io.StringIO()) as errors:
   try: runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
   except SystemExit as error: assert error.code==1
   else: raise AssertionError('Unsafe CLI failure accepted')
  assert output.getvalue()=='' and 'PRIVATE_PROVIDER_ERROR' not in errors.getvalue() and 'raw provider errors are suppressed' in errors.getvalue()
  if malformed: assert sessions==before
finally:
 Session.describe_profiling_group=saved;(root/'PROFILER-CONFIG.json').write_text(json.dumps(original))
print('20 metadata cases, '+str(${profilerRegions.length}*2)+' regional/platform variants, '+str(len(invalid))+' invalid pre-session configs,6 operation-flag and2 CLI sanitization guards passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
