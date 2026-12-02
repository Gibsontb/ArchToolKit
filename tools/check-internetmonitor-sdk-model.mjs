/** Exported read-only monitor inspector against real SDK Stubbers; sockets blocked. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
const baseline=spawnSync(process.execPath,['tools/check-internetmonitor.mjs'],{encoding:'utf8',windowsHide:true});
if(baseline.error)throw baseline.error;if(baseline.status!==0)throw Error(baseline.stdout+baseline.stderr);
const directory=baseline.stdout.trim().split(/\r?\n/).at(-1),work=mkdtempSync(join(WORK_TMP,'internetmonitor-sdk-model-'));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
root=Path(sys.argv[1]);raw=(root/'SDK-FIXTURE.json').read_text();module=runpy.run_path(str(root/'INSPECT.py'),run_name='sdk_test')
OriginalSession=boto3.Session;cases=0;calls=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for region in ['us-east-1','us-east-2','us-west-1','us-west-2']:
 for scenario in ['preflight','check','collecting','insufficient']:
  for availability,performance in [(0,0),(99.5,0.25)]:
    fixture=json.loads(raw.replace('us-east-1',region));c,d=fixture['config'],fixture['data']
    c.update(availability=availability,performance=performance)
    (root/'INTERNET-CONFIG.json').write_text(json.dumps(c))
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','ec2','internetmonitor']}
    for name,client in clients.items():
        assert client.meta.region_name==region and client.meta.config.signature_version=='v4' and client.meta.config.use_fips_endpoint is True
        assert 'fips' in client.meta.endpoint_url and 'untrusted' not in client.meta.endpoint_url and client.meta.endpoint_url.startswith('https://')
    class PreparedSession:
        def client(self,name,**kwargs):
            provided=kwargs['config'];assert kwargs['region_name']==region and provided.region_name==region and provided.signature_version=='v4' and provided.use_fips_endpoint is True
            assert provided.use_dualstack_endpoint is False and provided.ignore_configured_endpoint_urls is True and provided.retries['total_max_attempts']==3
            return clients[name]
    def prepared(**kwargs):
        assert kwargs=={'region_name':region};return PreparedSession()
    boto3.Session=prepared
    try:
      with contextlib.ExitStack() as stack:
        stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
        stubs['sts'].add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Approved/fixture','UserId':'OFFLINE:fixture'},{})
        stubs['ec2'].add_response('describe_vpcs',{'Vpcs':d['vpcs']},{'VpcIds':c['vpcs']})
        stubs['ec2'].add_response('describe_internet_gateways',{'InternetGateways':d['gateways']},{'Filters':[{'Name':'attachment.vpc-id','Values':[c['vpcs'][0]]}]})
        request={'MonitorName':c['name']}
        if scenario=='preflight':
            stubs['internetmonitor'].add_client_error('get_monitor',service_error_code='ResourceNotFoundException',service_message='synthetic absence',http_status_code=404,expected_params=request)
        else:
            monitor=d['monitor'];monitor.update(CreatedAt='2026-12-01T00:00:00Z',ModifiedAt='2026-12-01T00:00:00Z',HealthEventsConfig={'AvailabilityScoreThreshold':availability,'PerformanceScoreThreshold':performance})
            if scenario=='collecting': monitor['ProcessingStatus']='COLLECTING_DATA'
            if scenario=='insufficient': monitor['ProcessingStatus']='INSUFFICIENT_DATA'
            stubs['internetmonitor'].add_response('get_monitor',monitor,request)
        calls+=4
        sys.argv=['INSPECT.py']+([] if scenario=='preflight' else ['--check'])
        with contextlib.redirect_stdout(io.StringIO()) as output: module['main']()
        report=json.loads(output.getvalue())
        assert report.get('preflightMetadataVerified') if scenario=='preflight' else report.get('monitorMetadataVerified') and report['coverageCompletenessProven'] is False and report['logEncryptionAndRetentionProven'] is False
        for stub in stubs.values(): stub.assert_no_pending_responses()
        cases+=1
    finally: boto3.Session=OriginalSession
print(str(cases)+' exported inspector cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber reads passed across four regions/three services, zero/fraction health scores and collecting/insufficient states; FIPS endpoint selection, ignored hostile URL, dummy credentials and blocked sockets/DNS; no telemetry/network/AWS operations.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py'),directory],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
