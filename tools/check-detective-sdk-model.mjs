/** Real modeled read-only SDK contracts; no graph/data/assistant operations. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DETECTIVE_SERVICE as blueprint}from'../src/cloud/aws-detective-service.ts';
const work=mkdtempSync(join(WORK_TMP,'detective-sdk-model-'));for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-investigation',account:'123456789012',approved:true});if(r.findings.length)throw Error(JSON.stringify(r.findings));const dir=join(work,region);mkdirSync(dir);for(const name of ['INSPECT.py','DETECTIVE-CONFIG.json'])writeFileSync(join(dir,name),r.files[name]);}
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,os,runpy,socket,sys
from pathlib import Path
from datetime import datetime,timezone
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
root=Path(__file__).resolve().parent;OriginalSession=boto3.Session;calls=0;cases=0;os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
 for created in [False,True]:
    c=json.loads((directory/'DETECTIVE-CONFIG.json').read_text());region=c['region'];arn='arn:aws:detective:'+region+':'+c['account']+':graph:'+'a'*32;module=runpy.run_path(str(directory/'INSPECT.py'),run_name='sdk_test')
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3});session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy');clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','detective']};stubs={name:Stubber(client) for name,client in clients.items()}
    for client in clients.values():assert client.meta.config.use_fips_endpoint is True and client.meta.endpoint_url.startswith('https://') and 'untrusted' not in client.meta.endpoint_url
    def add(service,method,response,params):
        global calls
        stubs[service].add_response(method,response,params);calls+=1
    add('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/reader/session','UserId':'offline-reader'},{})
    add('detective','list_graphs',{'GraphList':[{'Arn':arn,'CreatedTime':datetime(2026,1,1,tzinfo=timezone.utc)}] if created else []},{'MaxResults':100})
    if created:
        add('detective','list_tags_for_resource',{'Tags':{'Name':c['name']}},{'ResourceArn':arn})
        add('detective','list_members',{'MemberDetails':[]},{'GraphArn':arn,'MaxResults':100})
        add('detective','list_datasource_packages',{'DatasourcePackages':{key:{'DatasourcePackageIngestState':'STARTED'} for key in c['approvedPackages']}},{'GraphArn':arn,'MaxResults':100})
    for stub in stubs.values():stub.activate()
    def client(name,**kwargs):
        assert kwargs['region_name']==region and kwargs['config'].signature_version=='v4' and kwargs['config'].use_fips_endpoint is True and kwargs['config'].ignore_configured_endpoint_urls and kwargs['config'].retries['total_max_attempts']==3
        return clients[name]
    session.client=client
    def factory(**kwargs):
        assert kwargs=={'region_name':region}
        return session
    boto3.Session=factory;sys.argv=['INSPECT.py']+(['--graph',arn] if created else []);output=io.StringIO()
    with contextlib.redirect_stdout(output):module['main']()
    assert json.loads(output.getvalue())['graphMetadataVerified' if created else 'preflightMetadataVerified'] is True
    for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
    cases+=1
print(str(cases)+' exported pre/post graph metadata cases/'+str(calls)+' real botocore'+botocore.__version__+' Stubber reads passed; four regions/FIPS/dummy credentials/hostile endpoint ignored/sockets-DNS blocked. No real graph, telemetry, findings, member changes or assistant invoked.')
`);
const r=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((r.stdout||'')+(r.stderr||''));if(r.error)throw r.error;if(r.status!==0)throw Error('Inspect '+work);console.log(work);
