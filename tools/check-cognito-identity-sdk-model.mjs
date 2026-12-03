/** Exported preflight inspector with real SDK Stubbers; no live identity or data calls. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_COGNITO_IDENTITY_SERVICE as blueprint}from'../src/cloud/aws-cognito-identity-service.ts';
const work=mkdtempSync(join(WORK_TMP,'cognito-identity-sdk-model-'));
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'reviewed-identity',account:'123456789012',user_pool:region+'_Approved123',client:'approvedclient12345',bucket:'approved-shared-documents',kms:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:true});if(result.findings.length)throw Error(JSON.stringify(result.findings));const dir=join(work,region);mkdirSync(dir);for(const name of ['INSPECT.py','IDENTITY-CONFIG.json'])writeFileSync(join(dir,name),result.files[name]);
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
root=Path(__file__).resolve().parent;OriginalSession=boto3.Session;calls=0;cases=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
    c=json.loads((directory/'IDENTITY-CONFIG.json').read_text());region=c['region'];module=runpy.run_path(str(directory/'INSPECT.py'),run_name='sdk_test')
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','cognito-idp','cognito-identity','s3','kms','iam']};stubs={name:Stubber(client) for name,client in clients.items()}
    # Botocore consumes ignore_configured_endpoint_urls while building the
    # endpoint; it is not retained on client.meta.config. Check the result.
    for name,client in clients.items():assert client.meta.config.use_fips_endpoint is True and client.meta.endpoint_url.startswith('https://') and 'untrusted' not in client.meta.endpoint_url,(region,name,client.meta.endpoint_url)
    def add(service,method,response,params):
        global calls
        stubs[service].add_response(method,response,params);calls+=1
    add('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:'+c['partition']+':sts::'+c['account']+':assumed-role/reader/session','UserId':'offline-reader'},{})
    add('cognito-idp','describe_user_pool',{'UserPool':{'Id':c['userPool'],'Name':c['name'],'Arn':'arn:'+c['partition']+':cognito-idp:'+region+':'+c['account']+':userpool/'+c['userPool']}},{'UserPoolId':c['userPool']})
    add('cognito-idp','list_user_pool_clients',{'UserPoolClients':[{'ClientId':c['client'],'UserPoolId':c['userPool'],'ClientName':'approved-public-client'}]},{'UserPoolId':c['userPool'],'MaxResults':60})
    base={'Bucket':c['bucket'],'ExpectedBucketOwner':c['account']}
    add('s3','get_bucket_location',{} if region=='us-east-1' else {'LocationConstraint':region},base)
    add('s3','get_bucket_versioning',{'Status':'Enabled'},base)
    add('s3','get_public_access_block',{'PublicAccessBlockConfiguration':{key:True for key in ['BlockPublicAcls','IgnorePublicAcls','BlockPublicPolicy','RestrictPublicBuckets']}},base)
    add('s3','get_bucket_ownership_controls',{'OwnershipControls':{'Rules':[{'ObjectOwnership':'BucketOwnerEnforced'}]}},base)
    add('s3','get_bucket_encryption',{'ServerSideEncryptionConfiguration':{'Rules':[{'ApplyServerSideEncryptionByDefault':{'SSEAlgorithm':'aws:kms','KMSMasterKeyID':c['kms']}}]}},base)
    add('kms','describe_key',{'KeyMetadata':{'KeyId':c['kms'].split('/')[-1],'Arn':c['kms'],'AWSAccountId':c['account'],'KeyManager':'CUSTOMER','KeyState':'Enabled','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT','CreationDate':datetime(2026,1,1,tzinfo=timezone.utc)}},{'KeyId':c['kms']})
    add('cognito-identity','list_identity_pools',{'IdentityPools':[]},{'MaxResults':60})
    stubs['iam'].add_client_error('get_role',service_error_code='NoSuchEntity',service_message='Synthetic absent new role',http_status_code=404,expected_params={'RoleName':c['roleName']});calls+=1
    for stub in stubs.values():stub.activate()
    def client(name,**kwargs):
        assert kwargs['region_name']==region and kwargs['config'].signature_version=='v4' and kwargs['config'].use_fips_endpoint is True and kwargs['config'].ignore_configured_endpoint_urls
        return clients[name]
    session.client=client
    def factory(**kwargs):
        assert kwargs=={'region_name':region}
        return session
    boto3.Session=factory;sys.argv=['INSPECT.py'];output=io.StringIO()
    with contextlib.redirect_stdout(output):module['main']()
    assert json.loads(output.getvalue())['preflightMetadataVerified'] is True
    for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
    cases+=1
print(str(cases)+' exported six-region preflight cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber reads passed; explicit dummy credentials, FIPS client config, hostile endpoint ignored, sockets/DNS blocked. No live identity/token/object/AWS operations.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
