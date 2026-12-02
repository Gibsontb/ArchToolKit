/** Execute exported config and invocation guards with local SDK doubles and blocked sockets. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_BEDROCK_SERVICE as b} from '../src/cloud/aws-bedrock-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'bedrock-guards-'));
const result=b.build({...defaultValues(b),aws_region:'us-east-1',name:'approved-inference',role:'arn:aws:iam::123456789012:role/Application',model:'amazon.nova-micro-v1:0'});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['CLIENT.py','client-config.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent
path=root/'client-config.json';base=json.loads(path.read_text())
sessions=0;invocations=0;closed=0;scenario=''
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
class Config:
    def __init__(self,**kwargs):
        assert kwargs['signature_version']=='v4' and kwargs['use_dualstack_endpoint'] is False and kwargs['ignore_configured_endpoint_urls'] is True
        assert kwargs['retries']=={'mode':'standard','total_max_attempts':1}
class Stream:
    def __iter__(self):
        yield {'contentBlockDelta':{'delta':{'text':'approved mock output'}}}
        if scenario=='partial': yield {'internalServerException':{'message':'PRIVATE_ERROR'}}
        else: yield {'metadata':{'usage':{'outputTokens':1}}}
    def close(self):
        global closed
        closed+=1
class Session:
    def __init__(self,**kwargs):
        global sessions
        sessions+=1
        assert kwargs=={'region_name':base['region']}
    def client(self,name,**kwargs):
        assert name in ['sts','bedrock','bedrock-runtime'] and kwargs['region_name']==base['region']
        return self
    def get_caller_identity(self):
        return {'Account':'123456789012','Arn':'arn:aws:sts::123456789012:assumed-role/'+('Other' if scenario=='wrong_role' else 'Application')+'/fixture'}
    def get_project(self,**kwargs):
        assert kwargs=={'projectIdentifier':base['project']}
        return {'arn':'other' if scenario=='foreign_project' else base['project'],'id':'other' if scenario=='wrong_project_id' else 'default','status':'archived' if scenario=='archived' else 'active'}
    def request(self,request):
        global invocations
        invocations+=1
        assert request['projectIdentifier']==base['project'] and request['modelId']==base['model']
        assert request['inferenceConfig']=={'maxTokens':256}
        assert request['messages']==[{'role':'user','content':[{'text':'Reply with hello.'}]}]
    def converse(self,**request):
        self.request(request)
        if scenario=='runtime_error': raise RuntimeError('PRIVATE_ERROR')
        return {'output':{'message':{'content':[{'text':'approved mock output'}]}},'usage':{'outputTokens':1}}
    def converse_stream(self,**request):
        self.request(request);return {'stream':Stream()}
sys.modules['boto3']=types.SimpleNamespace(Session=Session)
sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
module=runpy.run_path(str(root/'CLIENT.py'),run_name='guard_test')
valid=[]
for region in ['us-east-1','us-west-2','eu-west-1','us-gov-west-1']:
    for mode in ['SYNC','STREAM']:
        for guardrail in [False,True]:
            c=copy.deepcopy(base);c.update(region=region,mode=mode)
            partition='aws-us-gov' if region.startswith('us-gov') else 'aws'
            c['role']='arn:'+partition+':iam::123456789012:role/Application'
            c['project']='' if partition!='aws' else 'arn:aws:bedrock:'+region+':123456789012:project/default'
            if guardrail: c.update(guardrail='arn:'+partition+':bedrock:'+region+':123456789012:guardrail/abc123',guardrail_version='DRAFT')
            valid.append(json.dumps(c))
            if region!='eu-west-1': c['endpointMode']='FIPS';valid.append(json.dumps(c))
invalid=[]
for key in base:
    c=copy.deepcopy(base);del c[key];invalid.append(json.dumps(c))
    for value in [None,True,{},[],1.5]:
        c=copy.deepcopy(base);c[key]=value;invalid.append(json.dumps(c))
for patch in [{'region':'us-fake-1'},{'region':'us-west-1'},{'mode':'OTHER'},{'tokens':0},{'tokens':4097},{'role':base['role']+'/'},{'project':'*'},{'project':'arn:aws:bedrock:us-west-2:123456789012:project/default'},{'region':'eu-west-1','endpointMode':'FIPS'},{'guardrail_version':'1'},{'guardrail':'*','guardrail_version':'1'},{'guardrail':'arn:aws:bedrock:us-east-1:123456789012:guardrail/abc123','guardrail_version':0}]:
    c=copy.deepcopy(base);c.update(patch);invalid.append(json.dumps(c))
invalid+=['[]','null','{}','{"mode":"SYNC","mode":"STREAM"}',json.dumps(base)[:-1]+',"other":NaN}',json.dumps(base)[:-1]+',"other":Infinity}',' '*65537,'{']
for raw in valid:
    path.write_text(raw);module['configuration']()
for raw in invalid:
    path.write_text(raw)
    try: module['configuration']()
    except (RuntimeError,ValueError): pass
    else: raise AssertionError('Invalid config accepted')
assert sessions==0 and invocations==0
for scenario in ['sync','stream','partial','runtime_error','wrong_role','foreign_project','wrong_project_id','archived','no_confirm','invalid_config','oversize_text']:
    c=copy.deepcopy(base)
    if scenario in ['stream','partial']: c['mode']='STREAM'
    path.write_text('{' if scenario=='invalid_config' else json.dumps(c))
    sys.argv=['CLIENT.py']+([] if scenario=='no_confirm' else ['--confirm-approved-invoke'])
    if scenario=='oversize_text':
        (root/'text.txt').write_text('a'*65537);sys.argv+=['--text-file',str(root/'text.txt')]
    before=invocations;before_session=sessions;failure=None
    with contextlib.redirect_stdout(io.StringIO()):
        try: module['main']()
        except Exception as error: failure=error
    assert (failure is None)==(scenario in ['sync','stream']),scenario
    assert invocations-before==(1 if scenario in ['sync','stream','partial','runtime_error'] else 0),scenario
    if scenario in ['no_confirm','invalid_config','oversize_text']: assert sessions==before_session,scenario
assert closed==2
print(str(len(valid))+' valid/'+str(len(invalid))+' invalid exported configs and11 invocation guard cases passed; exact role/project/no-confirm/input bounds prevent invocation, partial stream closes, no automatic retries; sockets blocked')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
