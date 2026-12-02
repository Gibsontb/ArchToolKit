/** Execute exported inspector against real SDK Stubbers; no agents, telemetry or AWS requests. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
const baseline=spawnSync(process.execPath,['tools/check-appinsights.mjs'],{encoding:'utf8',windowsHide:true});
if(baseline.error)throw baseline.error;if(baseline.status!==0)throw Error(baseline.stdout+baseline.stderr);
const directory=baseline.stdout.trim().split(/\r?\n/).at(-1),work=mkdtempSync(join(WORK_TMP,'appinsights-sdk-model-'));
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
for region in ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']:
 for scenario in ['preflight','check','paginated_check']:
  for modern in [False,True]:
    partition='aws-us-gov' if region.startswith('us-gov') else 'aws'
    fixture=json.loads(raw.replace('us-east-1',region).replace('arn:aws:','arn:'+partition+':'))
    c,d=fixture['config'],fixture['data'];c['partition']=partition
    (root/'APPINSIGHTS-CONFIG.json').write_text(json.dumps(c))
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','resource-groups','ec2','ssm','autoscaling','application-insights']}
    for name,client in clients.items():
        assert client.meta.region_name==region and client.meta.config.signature_version=='v4'
        assert client.meta.config.use_fips_endpoint is True and 'untrusted' not in client.meta.endpoint_url
        assert client.meta.endpoint_url.startswith('https://')
        if partition=='aws': assert 'fips' in client.meta.endpoint_url,(name,region,client.meta.endpoint_url)
    class PreparedSession:
        def client(self,name,**kwargs):
            provided=kwargs['config']
            assert kwargs['region_name']==region and provided.region_name==region and provided.signature_version=='v4' and provided.use_fips_endpoint is True
            assert provided.ignore_configured_endpoint_urls is True and provided.use_dualstack_endpoint is False and provided.retries['total_max_attempts']==3
            return clients[name]
    def prepared(**kwargs):
        assert kwargs=={'region_name':region};return PreparedSession()
    boto3.Session=prepared
    try:
      with contextlib.ExitStack() as stack:
        stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
        def response(service,method,result,request):
            global calls
            stubs[service].add_response(method,result,request);calls+=1
        response('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:'+partition+':sts::'+c['account']+':assumed-role/Approved/fixture','UserId':'OFFLINE:fixture'},{})
        response('resource-groups','get_group',{'Group':d['group']},{'Group':c['group']})
        response('resource-groups','get_group_query',{'GroupQuery':{'GroupName':c['group'],'ResourceQuery':d['query']}},{'Group':c['group']})
        parts=[slice(0,1),slice(1,None)] if scenario=='paginated_check' else [slice(None)]
        for index,part in enumerate(parts):
            token={'NextToken':'page2'} if len(parts)>1 and index==0 else {}
            request={'Group':c['group'],'MaxResults':50,**({'NextToken':'page2'} if index else {})}
            identifiers=[r['Identifier'] for r in d['resources'][part]]
            result={'ResourceIdentifiers':identifiers,**token}
            if modern: result['Resources']=d['resources'][part]
            response('resource-groups','list_group_resources',result,request)
        for index,part in enumerate(parts):
            token={'NextToken':'page2'} if len(parts)>1 and index==0 else {}
            response('ec2','describe_instances',{'Reservations':[{'Instances':d['instances'][part]}],**token},{'Filters':[{'Name':'tag:'+c['tagKey'],'Values':[c['tagValue']]}],'MaxResults':100,**({'NextToken':'page2'} if index else {})})
        for index,part in enumerate(parts):
            token={'NextToken':'page2'} if len(parts)>1 and index==0 else {}
            response('ssm','describe_instance_information',{'InstanceInformationList':d['ssm'][part],**token},{'Filters':[{'Key':'InstanceIds','Values':c['instances']}],'MaxResults':50,**({'NextToken':'page2'} if index else {})})
        response('autoscaling','describe_tags',{'Tags':[]},{'Filters':[{'Name':'key','Values':[c['tagKey']]},{'Name':'value','Values':[c['tagValue']]}],'MaxRecords':100})
        app_request={'ResourceGroupName':c['group'],'AccountId':c['account']}
        if scenario=='preflight':
            stubs['application-insights'].add_client_error('describe_application',service_error_code='ResourceNotFoundException',service_message='synthetic absent application',http_status_code=400,expected_params=app_request);calls+=1
        else:
            response('application-insights','describe_application',{'ApplicationInfo':d['app']},app_request)
            for index,part in enumerate(parts):
                token={'NextToken':'page2'} if len(parts)>1 and index==0 else {}
                response('application-insights','list_components',{'ApplicationComponentList':d['components'][part],**token},{**app_request,'MaxResults':40,**({'NextToken':'page2'} if index else {})})
            for index,component in enumerate(d['components']):
                response('application-insights','describe_component',{'ApplicationComponent':component,'ResourceList':d['members'][index]},{**app_request,'ComponentName':component['ComponentName']})
        sys.argv=['INSPECT.py']+([] if scenario=='preflight' else ['--check'])
        with contextlib.redirect_stdout(io.StringIO()) as output: module['main']()
        report=json.loads(output.getvalue())
        assert report.get('preflightMetadataVerified') if scenario=='preflight' else report.get('applicationComponentMetadataVerified') and report['expectedEc2Instances']==2 and report['actualTelemetryProven'] is False
        for stub in stubs.values(): stub.assert_no_pending_responses()
        cases+=1
    finally: boto3.Session=OriginalSession
print(str(cases)+' actual exported inspector cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber calls passed across six regions/six services; modern+legacy fields counted once, paginated metadata, FIPS client selection, ignored hostile URL, dummy credentials and blocked sockets/DNS; no agent/IAM/log/AWS operations.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py'),directory],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
