/** Exported staging preflight with real SDK Stubbers and no snapshot operations. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DLM_SERVICE as blueprint}from'../src/cloud/aws-dlm-service.ts';
const work=mkdtempSync(join(WORK_TMP,'dlm-sdk-model-'));
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const maximum of [false,true]){
 const volumes=Array.from({length:maximum?50:1},(_,i)=>'vol-'+(i+1).toString(16).padStart(17,'0')),keys=Array.from({length:maximum?20:1},(_,i)=>'arn:aws:kms:'+region+':123456789012:key/mrk-'+(i+1).toString(16).padStart(32,'0'));
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-backups',account:'123456789012',volumes:volumes.join(','),keys:keys.join(','),role:'arn:aws:iam::123456789012:role/service-role/dlm-execution',tag_value:'reviewed-estate',interval:maximum?24:1,retain:maximum?1000:1});if(result.findings.length)throw Error(JSON.stringify(result.findings));const dir=join(work,region+(maximum?'-max':'-min'));mkdirSync(dir);for(const name of ['INSPECT.py','DLM-CONFIG.json'])writeFileSync(join(dir,name),result.files[name]);
}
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
    c=json.loads((directory/'DLM-CONFIG.json').read_text());region=c['region'];module=runpy.run_path(str(directory/'INSPECT.py'),run_name='sdk_test')
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy');clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','ec2','kms','iam','dlm']};stubs={name:Stubber(client) for name,client in clients.items()}
    for client in clients.values():assert client.meta.config.use_fips_endpoint is True and client.meta.endpoint_url.startswith('https://') and 'untrusted' not in client.meta.endpoint_url
    def add(service,method,response,params):
        global calls
        stubs[service].add_response(method,response,params);calls+=1
    add('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/reader/session','UserId':'offline-reader'},{})
    volumes=[{'VolumeId':volume,'State':'in-use','Encrypted':True,'KmsKeyId':c['keys'][index%len(c['keys'])],'AvailabilityZone':region+'a','Size':100,'Tags':[{'Key':c['tagKey'],'Value':c['tagValue']}]} for index,volume in enumerate(c['volumes'])]
    add('ec2','describe_volumes',{'Volumes':volumes},{'Filters':[{'Name':'tag:'+c['tagKey'],'Values':[c['tagValue']]}],'MaxResults':500})
    for arn in sorted(c['keys']):add('kms','describe_key',{'KeyMetadata':{'KeyId':arn.split('/')[-1],'Arn':arn,'AWSAccountId':c['account'],'KeyManager':'CUSTOMER','KeyState':'Enabled','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT'}},{'KeyId':arn})
    add('iam','get_role',{'Role':{'RoleName':'dlm-execution','RoleId':'AROASYNTHETIC123456789','Path':'/service-role/','Arn':c['role'],'CreateDate':datetime(2026,1,1,tzinfo=timezone.utc),'AssumeRolePolicyDocument':json.dumps({'Version':'2012-10-17','Statement':[{'Effect':'Allow','Action':'sts:AssumeRole','Principal':{'Service':'dlm.amazonaws.com'}}]})}},{'RoleName':'dlm-execution'})
    add('dlm','get_lifecycle_policies',{'Policies':[]},{})
    for stub in stubs.values():stub.activate()
    def client(name,**kwargs):
        assert kwargs['region_name']==region and kwargs['config'].signature_version=='v4' and kwargs['config'].use_fips_endpoint is True and kwargs['config'].ignore_configured_endpoint_urls and kwargs['config'].retries['total_max_attempts']==3
        return clients[name]
    session.client=client
    def factory(**kwargs):
        assert kwargs=={'region_name':region}
        return session
    boto3.Session=factory;sys.argv=['INSPECT.py'];output=io.StringIO()
    with contextlib.redirect_stdout(output):module['main']()
    report=json.loads(output.getvalue());assert report['metadataVerified'] is True and report['policyState']=='not-created' and report['snapshotRecoveryProven'] is False and report['sourceVolumes']==len(c['volumes'])
    for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
    cases+=1
print(str(cases)+' exported min/max preflight cases/'+str(calls)+' real botocore'+botocore.__version__+' Stubber reads passed, four regions/1-50 volumes/1-20 keys, dummy credentials/sockets-DNS blocked. No snapshot/policy mutation or live AWS calls.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
