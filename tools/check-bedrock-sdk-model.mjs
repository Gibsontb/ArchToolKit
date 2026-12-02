/** Exported client runs with real botocore Stubbers, dummy credentials and blocked sockets. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {AWS_BEDROCK_SERVICE as b} from '../src/cloud/aws-bedrock-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {bedrockFipsRegions} from '../src/cloud/aws-bedrock-files.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'bedrock-sdk-model-')),fixtures=[];
for(const region of ['us-east-1','us-west-2','ca-central-1','eu-west-1','us-gov-east-1','us-gov-west-1'])for(const mode of ['SYNC','STREAM'])for(const guardrail of [false,true])for(const endpoint_mode of bedrockFipsRegions.includes(region)?['STANDARD','FIPS']:['STANDARD']){
 const partition=region.startsWith('us-gov')?'aws-us-gov':'aws';
 const result=b.build({...defaultValues(b),aws_region:region,name:'approved-inference',role:'arn:'+partition+':iam::123456789012:role/team/Application',model:'amazon.nova-micro-v1:0',mode,endpoint_mode,...(guardrail?{guardrail:'arn:'+partition+':bedrock:'+region+':123456789012:guardrail/abc123',guardrail_version:'1',...(partition==='aws'?{project:'arn:aws:bedrock:'+region+':123456789012:project/proj_approved'}:{})}:{})});
 if(result.findings.length)throw Error(JSON.stringify(result.findings));
 fixtures.push(JSON.parse(result.files['client-config.json']));writeFileSync(join(work,'CLIENT.py'),result.files['CLIENT.py']);
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
from botocore.validate import validate_parameters
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
root=Path(__file__).resolve().parent
module=runpy.run_path(str(root/'CLIENT.py'),run_name='sdk_test')
OriginalSession=boto3.Session;calls=0;streams=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
class EventStream:
    def __init__(self,events): self.events=events
    def __iter__(self): return iter(self.events)
    def close(self):
        global streams
        streams+=1
for c in json.loads((root/'fixtures.json').read_text()):
    region=c['region'];partition='aws-us-gov' if region.startswith('us-gov') else 'aws'
    (root/'client-config.json').write_text(json.dumps(c))
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=c['endpointMode']=='FIPS',use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':1})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','bedrock','bedrock-runtime']}
    for name,client in clients.items():
        assert client.meta.region_name==region and client.meta.config.signature_version=='v4'
        assert client.meta.config.retries['total_max_attempts']==1
        assert 'untrusted' not in client.meta.endpoint_url and client.meta.endpoint_url.startswith('https://')
        if name=='sts' and partition=='aws-us-gov':
            assert client.meta.endpoint_url=='https://sts.'+region+'.amazonaws.com'
        else:
            assert ('fips' in client.meta.endpoint_url)==(c['endpointMode']=='FIPS'),(name,region,c['endpointMode'],client.meta.endpoint_url)
    expected={'modelId':c['model'],'messages':[{'role':'user','content':[{'text':'Reply with hello.'}]}],'inferenceConfig':{'maxTokens':c['tokens']}}
    if c['project']: expected['projectIdentifier']=c['project']
    if c.get('guardrail'): expected['guardrailConfig']={'guardrailIdentifier':c['guardrail'],'guardrailVersion':c['guardrail_version']}
    usage={'inputTokens':1,'outputTokens':1,'totalTokens':2};metrics={'latencyMs':1}
    events=[{'contentBlockDelta':{'contentBlockIndex':0,'delta':{'text':'approved stub output'}}},{'metadata':{'usage':usage,'metrics':metrics}}]
    operation=clients['bedrock-runtime'].meta.service_model.operation_model('ConverseStream' if c['mode']=='STREAM' else 'Converse')
    if c['mode']=='STREAM':
        for event in events: validate_parameters(event,operation.output_shape.members['stream'])
    class Runtime:
        def converse_stream(self,**kwargs):
            response=clients['bedrock-runtime'].converse_stream(**kwargs)
            assert response['stream']==events[0]
            return {'stream':EventStream(events)}
    class PreparedSession:
        def client(self,name,**kwargs):
            provided=kwargs['config']
            assert kwargs['region_name']==region and provided.signature_version=='v4' and provided.use_fips_endpoint==(c['endpointMode']=='FIPS')
            assert provided.ignore_configured_endpoint_urls is True and provided.use_dualstack_endpoint is False and provided.retries['total_max_attempts']==1
            return Runtime() if name=='bedrock-runtime' and c['mode']=='STREAM' else clients[name]
    def prepared(**kwargs):
        assert kwargs=={'region_name':region}
        return PreparedSession()
    boto3.Session=prepared
    try:
        with contextlib.ExitStack() as stack:
            stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
            stubs['sts'].add_response('get_caller_identity',{'Account':'123456789012','Arn':'arn:'+partition+':sts::123456789012:assumed-role/Application/fixture','UserId':'OFFLINE:fixture'},{})
            calls+=1
            if c['project']:
                stubs['bedrock'].add_response('get_project',{'id':c['project'].split('/')[-1],'arn':c['project'],'name':'Approved','status':'active','createdAt':'2026-12-01T00:00:00Z','dataRetention':{'mode':'inherit'}},{'projectIdentifier':c['project']})
                calls+=1
            if c['mode']=='STREAM': stubs['bedrock-runtime'].add_response('converse_stream',{'stream':events[0]},expected)
            else: stubs['bedrock-runtime'].add_response('converse',{'output':{'message':{'role':'assistant','content':[{'text':'approved stub output'}]}},'stopReason':'end_turn','usage':usage,'metrics':metrics},expected)
            calls+=1
            sys.argv=['CLIENT.py','--confirm-approved-invoke']
            with contextlib.redirect_stdout(io.StringIO()) as output: module['main']()
            assert 'approved stub output' in output.getvalue()
            for stub in stubs.values(): stub.assert_no_pending_responses()
    finally: boto3.Session=OriginalSession
print(str(len(json.loads((root/'fixtures.json').read_text())))+' exported client cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber calls passed; '+str(streams)+' modeled streams closed. Stream event framing uses an iterator double after real SDK model checks. Dummy credentials, ignored hostile URLs, blocked sockets/DNS; no live model calls.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
