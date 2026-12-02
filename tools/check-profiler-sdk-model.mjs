/** Exported metadata inspector with real SDK Stubbers and offline false-flag serialization. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {AWS_PROFILER_SERVICE as b,profilerRegions} from '../src/cloud/aws-profiler-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'profiler-sdk-model-')),fixtures=[];
for(const region of profilerRegions)for(const platform of ['Default','AWSLambda'])for(const name of ['A','_'+'n'.repeat(254)]){
 const result=b.build({...defaultValues(b),aws_region:region,account:'123456789012',name,platform,approved:true});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 fixtures.push(JSON.parse(result.files['PROFILER-CONFIG.json']));writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
root=Path(__file__).resolve().parent;module=runpy.run_path(str(root/'INSPECT.py'),run_name='sdk_test')
OriginalSession=boto3.Session;cases=0;calls=0;serializations=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for c in json.loads((root/'fixtures.json').read_text()):
 for created in [False,True]:
    region=c['region']
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','codeguruprofiler']}
    for name,client in clients.items():
        assert client.meta.region_name==region and client.meta.config.signature_version=='v4'
        assert 'fips' not in client.meta.endpoint_url and 'untrusted' not in client.meta.endpoint_url and client.meta.endpoint_url.startswith('https://')
    assert clients['codeguruprofiler'].meta.endpoint_url=='https://codeguru-profiler.'+region+'.amazonaws.com'
    operation=clients['codeguruprofiler'].meta.service_model.operation_model('CreateProfilingGroup')
    serialized=clients['codeguruprofiler']._serializer.serialize_to_request({'profilingGroupName':c['name'],'computePlatform':c['platform'],'agentOrchestrationConfig':{'profilingEnabled':False},'clientToken':'offline-token'},operation)
    assert json.loads(serialized['body'])['agentOrchestrationConfig']['profilingEnabled'] is False
    serializations+=1
    class PreparedSession:
        def client(self,name,**kwargs):
            provided=kwargs['config'];assert kwargs['region_name']==region and provided.region_name==region and provided.signature_version=='v4' and provided.use_fips_endpoint is False
            assert provided.use_dualstack_endpoint is False and provided.ignore_configured_endpoint_urls is True and provided.retries['total_max_attempts']==3
            return clients[name]
    def prepared(**kwargs):
        assert kwargs=={'region_name':region};return PreparedSession()
    boto3.Session=prepared
    try:
      with contextlib.ExitStack() as stack:
        stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
        stubs['sts'].add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Approved/fixture','UserId':'OFFLINE:fixture'},{});calls+=1
        params={'profilingGroupName':c['name']}
        if created:
            stubs['codeguruprofiler'].add_response('describe_profiling_group',{'profilingGroup':{'name':c['name'],'arn':c['arn'],'computePlatform':c['platform'],'agentOrchestrationConfig':{'profilingEnabled':False},'createdAt':'2026-12-01T00:00:00Z','updatedAt':'2026-12-01T00:00:00Z'}},params)
            stubs['codeguruprofiler'].add_response('list_tags_for_resource',{'tags':{'Name':c['name']}},{'resourceArn':c['arn']})
            stubs['codeguruprofiler'].add_client_error('get_policy',service_error_code='ResourceNotFoundException',service_message='synthetic absent policy',http_status_code=404,expected_params=params);calls+=3
        else:
            stubs['codeguruprofiler'].add_client_error('describe_profiling_group',service_error_code='ResourceNotFoundException',service_message='synthetic absent group',http_status_code=404,expected_params=params);calls+=1
        result=module['inspect'](c,created)
        assert result['status']==('disabled-group-metadata-verified' if created else 'name-absent')
        if created: assert result['collectionOrAccessProven'] is False
        for stub in stubs.values(): stub.assert_no_pending_responses()
        cases+=1
    finally: boto3.Session=OriginalSession
print(str(cases)+' actual exported inspector cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber reads and '+str(serializations)+' offline serializer checks retained profilingEnabled:false across ten regions/two platforms/name bounds. No create/agent/profile method invoked. Standard TLS/no-FIPS endpoints, hostile URL ignored, dummy credentials/sockets-DNS blocked; no live operations.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
