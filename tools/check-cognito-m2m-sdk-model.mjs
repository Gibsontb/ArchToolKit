/** Exported probe with real SDK Stubbers; token HTTP response is a local double. */
import{mkdtempSync,writeFileSync}from'node:fs';
import{join,resolve}from'node:path';
import{spawnSync}from'node:child_process';
import{AWS_COGNITO_M2M_SERVICE as blueprint}from'../src/cloud/aws-cognito-m2m-service.ts';
import{defaultValues}from'../src/kit/blueprint.ts';
import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'cognito-m2m-sdk-model-')),fixtures=[];
for(const region of ['us-east-1','us-west-2','us-gov-west-1']){
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'mock-machine',domain:'mock-machine-123456789012',scopes:'read,write'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,region+'.py'),result.files['TOKEN-PROBE.py']);fixtures.push(region);
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,os,runpy,socket,subprocess,sys,urllib.request
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
root=Path(__file__).resolve().parent;OriginalSession=boto3.Session;calls=0;cases=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for region in json.loads((root/'fixtures.json').read_text()):
 for mode in ['preview','valid','foreign-account']:
    module=runpy.run_path(str(root/(region+'.py')),run_name='sdk_test');expected=module['EXPECTED'];partition=expected['partition']
    config={'account':'123456789012','region':region,'client_id':'syntheticclient123','secret_arn':'arn:'+partition+':secretsmanager:'+region+':123456789012:secret:mock-machine/oauth/client-Ab1234','token_endpoint':expected['endpoint'],'issuer':'https://cognito-idp.'+region+'.amazonaws.com/'+region+'_Approved123','scopes':['application-api/read','application-api/write']}
    actual=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy');created=[];stubbers=[]
    original_client=actual.client
    def client(service,**kwargs):
        global calls
        assert service in ['sts','secretsmanager'] and kwargs['region_name']==region
        sdk=kwargs['config'];assert sdk.region_name==region and sdk.signature_version=='v4' and sdk.use_fips_endpoint is False and sdk.use_dualstack_endpoint is False and sdk.ignore_configured_endpoint_urls and sdk.retries['total_max_attempts']==3
        instance=original_client(service,**kwargs);assert instance.meta.endpoint_url.startswith('https://') and 'untrusted' not in instance.meta.endpoint_url and 'fips' not in instance.meta.endpoint_url
        stubber=Stubber(instance)
        if service=='sts': stubber.add_response('get_caller_identity',{'Account':'000000000000' if mode=='foreign-account' else config['account'],'Arn':'arn:'+partition+':sts::123456789012:assumed-role/reader/session','UserId':'offline-reader'},{})
        else: stubber.add_response('get_secret_value',{'ARN':config['secret_arn'],'Name':'mock-machine/oauth/client','SecretString':json.dumps({'client_id':config['client_id'],'client_secret':'synthetic-secret-never-print'})},{'SecretId':config['secret_arn']})
        stubber.activate();stubbers.append(stubber);created.append(service);calls+=1;return instance
    actual.client=client
    def session(**kwargs):
        assert kwargs=={'region_name':region}
        return actual
    boto3.Session=session
    def state(args,**kwargs):
        assert args==['terraform','output','-json','machine_configuration'] and kwargs['timeout']==30
        return json.dumps(config)
    subprocess.check_output=state;http=[]
    class Opener:
        def open(self,request,timeout):
            assert request.full_url==expected['endpoint'] and request.get_method()=='POST' and timeout==30
            http.append('token-response-double')
            return io.BytesIO(json.dumps({'access_token':'synthetic-token-never-print','token_type':'Bearer','expires_in':900,'scope':'application-api/read application-api/write'}).encode())
    urllib.request.build_opener=lambda *handlers: Opener()
    sys.argv=['TOKEN-PROBE.py']+([] if mode=='preview' else ['--request-token']);output=io.StringIO();failure=None
    with contextlib.redirect_stdout(output):
        try: module['main']()
        except RuntimeError as error: failure=error
    assert bool(failure)==(mode=='foreign-account')
    assert created==([] if mode=='preview' else ['sts'] if mode=='foreign-account' else ['sts','secretsmanager'])
    assert len(http)==(1 if mode=='valid' else 0)
    assert 'synthetic-secret-never-print' not in output.getvalue() and 'synthetic-token-never-print' not in output.getvalue()
    for stubber in stubbers: stubber.assert_no_pending_responses();stubber.deactivate()
    cases+=1
print(str(cases)+' exported probe cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber reads passed; HTTP token response doubled, dummy credentials, sockets/DNS blocked. No live secret/token/AWS operations.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write(result.stderr);if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
