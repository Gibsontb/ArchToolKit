/** Offline actual SDK contracts and CRT SigV4A signing; no requests, writes or real credentials. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
const baseline=spawnSync(process.execPath,['tools/check-cloudfront-kvs.mjs'],{encoding:'utf8',windowsHide:true});
if(baseline.error)throw baseline.error;if(baseline.status!==0)throw Error(baseline.stdout+baseline.stderr);
const fixture=join(baseline.stdout.trim().split(/\r?\n/).at(-1),'SDK-FIXTURE.json'),source=join(baseline.stdout.trim().split(/\r?\n/).at(-1),'INSPECT.py');
const work=mkdtempSync(join(WORK_TMP,'cloudfront-kvs-sdk-model-'));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path[:0]=[os.environ['AWS_SDK_SITE'],os.environ['AWS_CRT_SITE']]
import boto3,botocore,awscrt
from botocore.config import Config
from botocore.stub import Stubber
from botocore.credentials import Credentials
from botocore.awsrequest import AWSRequest
from botocore.crt.auth import CrtSigV4AsymAuth
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
fixture=json.loads(Path(sys.argv[1]).read_text());c=fixture['config'];base=fixture['data'];path=Path(sys.argv[2]);config=path.with_name('KVS-CONFIG.json')
module=runpy.run_path(str(path),run_name='sdk_test');OriginalSession=boto3.Session;calls=0;cases=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
identifier=base['store']['Id'];arn=base['store']['ARN']
for value in ['false','true']:
 for scenario in ['preflight','check','wrong_owner','preflight_denied','extra_item','wrong_value','wrong_data_arn']:
    c['value']=value;config.write_text(json.dumps(c));d=copy.deepcopy(base);d['flag']['Value']=value
    control=Config(region_name='us-east-1',signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    data=Config(region_name='us-east-1',signature_version='v4a',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name='us-east-1',aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy',aws_session_token='synthetic-token')
    clients={name:session.client(name,region_name='us-east-1',config=data if name=='cloudfront-keyvaluestore' else control) for name in ['sts','cloudfront','cloudfront-keyvaluestore']}
    for name,client in clients.items():
        assert 'untrusted' not in client.meta.endpoint_url
        assert client.meta.config.signature_version==('v4a' if name=='cloudfront-keyvaluestore' else 'v4')
        assert ('fips' in client.meta.endpoint_url)==(name!='cloudfront-keyvaluestore')
    class PreparedSession:
        def client(self,name,**kwargs):
            cfg=kwargs['config'];assert kwargs['region_name']=='us-east-1'
            assert cfg.ignore_configured_endpoint_urls is True and cfg.use_dualstack_endpoint is False and cfg.retries['total_max_attempts']==3
            assert cfg.signature_version==('v4a' if name=='cloudfront-keyvaluestore' else 'v4')
            return clients[name]
    def prepared(**kwargs):
        assert kwargs=={'region_name':'us-east-1'};return PreparedSession()
    boto3.Session=prepared
    try:
      with contextlib.ExitStack() as stack:
        stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
        def response(service,method,result,request):
            global calls
            stubs[service].add_response(method,result,request);calls+=1
        def missing(method,code,request):
            global calls
            stubs['cloudfront'].add_client_error(method,service_error_code=code,service_message='synthetic error',http_status_code=404 if code!='AccessDenied' else 403,expected_params=request);calls+=1
        response('sts','get_caller_identity',{'Account':'000000000000' if scenario=='wrong_owner' else c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Approved/fixture','UserId':'OFFLINE:fixture'},{})
        pre=scenario in ['preflight','preflight_denied']
        if scenario!='wrong_owner':
          if pre:
            missing('describe_key_value_store','AccessDenied' if scenario=='preflight_denied' else 'EntityNotFound',{'Name':c['name']})
            if scenario=='preflight':
                for stage in ['DEVELOPMENT','LIVE']: missing('describe_function','NoSuchFunctionExists',{'Name':c['functionName'],'Stage':stage})
          else:
            store=dict(d['store'],Comment='Nonsecret flag',LastModifiedTime='2026-12-01T00:00:00Z')
            function=d['function'];function['FunctionConfig']['Comment']='Nonsecret flag';function['FunctionMetadata']['LastModifiedTime']='2026-12-01T00:00:00Z'
            response('cloudfront','describe_key_value_store',{'KeyValueStore':store,'ETag':'CONTROL-ETAG'},{'Name':c['name']})
            response('cloudfront','describe_function',{'FunctionSummary':function,'ETag':'FUNCTION-ETAG'},{'Name':c['functionName'],'Stage':'DEVELOPMENT'})
            missing('describe_function','NoSuchFunctionExists',{'Name':c['functionName'],'Stage':'LIVE'})
            metadata=dict(d['metadata'],TotalSizeInBytes=22,Created='2026-12-01T00:00:00Z',LastModified='2026-12-01T00:00:00Z')
            if scenario=='extra_item': metadata['ItemCount']=2
            if scenario=='wrong_data_arn': metadata['KvsARN']=arn.replace(c['account'],'000000000000')
            response('cloudfront-keyvaluestore','describe_key_value_store',metadata,{'KvsARN':arn})
            if scenario not in ['extra_item','wrong_data_arn']:
                flag=dict(d['flag'],TotalSizeInBytes=22)
                if scenario=='wrong_value': flag['Value']='PRIVATE_UNEXPECTED_VALUE'
                response('cloudfront-keyvaluestore','get_key',flag,{'KvsARN':arn,'Key':'migration_enabled'})
        sys.argv=['INSPECT.py']+([] if pre else ['--check','--store-id',identifier]);failure=None
        with contextlib.redirect_stdout(io.StringIO()) as out:
            try: module['main']()
            except Exception as error: failure=error
        assert (failure is None)==(scenario in ['preflight','check']),(scenario,failure)
        assert 'PRIVATE_UNEXPECTED_VALUE' not in out.getvalue() and 'ETAG' not in out.getvalue()
        for stub in stubs.values(): stub.assert_no_pending_responses()
        cases+=1
    finally: boto3.Session=OriginalSession
request=AWSRequest(method='GET',url='https://'+c['account']+'.cloudfront-kvs.global.api.aws/key-value-stores/'+arn)
CrtSigV4AsymAuth(Credentials('offline-dummy','offline-dummy','synthetic-token'),'cloudfront-keyvaluestore','*').add_auth(request)
assert request.headers['Authorization'].startswith('AWS4-ECDSA-P256-SHA256 ')
assert request.headers['X-Amz-Region-Set']=='*' and request.headers['X-Amz-Security-Token']=='synthetic-token'
print(str(cases)+' exported inspector cases/'+str(calls)+' botocore '+botocore.__version__+' modeled read calls passed; actual offline CRT '+awscrt.__version__+' SigV4A signing passed. Synthetic credentials do not establish STS v2 token acceptance. No headers/tokens/values printed; sockets/DNS blocked; no live operations.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py'),fixture,source],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_CRT_SITE:process.env.AWS_CRT_SITE||resolve(WORK_TMP,'aws-crt-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
