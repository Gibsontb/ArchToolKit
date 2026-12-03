/** Run actual exported metadata inspector with real botocore Stubber; sockets blocked. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_PIPES_SERVICE as blueprint}from'../src/cloud/aws-pipes-service.ts';
const work=mkdtempSync(join(WORK_TMP,'pipes-sdk-model-')),fixtures=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const encryption of ['SSE-SQS','KMS'])for(const check of [false,true]){
 const account='123456789012',kms='arn:aws:kms:'+region+':'+account+':key/mrk-'+'a'.repeat(32),queue_key='arn:aws:kms:'+region+':'+account+':key/mrk-'+'b'.repeat(32),fifo=encryption==='KMS';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application',source:'arn:aws:sqs:'+region+':'+account+':source'+(fifo?'.fifo':''),dlq:'arn:aws:sqs:'+region+':'+account+':failed'+(fifo?'.fifo':''),target:'arn:aws:lambda:'+region+':'+account+':function:ApprovedBatch:3',kms,encryption,queue_key,batch:fifo?10:1,window:fifo?0:300});
 if(r.findings.length)throw Error('Invalid SDK fixture');const directory=join(work,'case-'+fixtures.length);mkdirSync(directory);for(const name of['INSPECT.py','PIPE-CONFIG.json'])writeFileSync(join(directory,name),r.files[name]);fixtures.push({directory,check});
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,os,pathlib,runpy,socket,sys
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
original_session=boto3.Session;calls=0;count=0
for fixture in json.loads(pathlib.Path(__file__).with_name('fixtures.json').read_text()):
    root=pathlib.Path(fixture['directory']);c=json.loads((root/'PIPE-CONFIG.json').read_text());region=c['region']
    session=original_session(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':3,'mode':'standard'})
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','kms','lambda','sqs','pipes']};stubs={name:Stubber(client) for name,client in clients.items()}
    def add(service,method,response,request):
        global calls
        stubs[service].add_response(method,response,request);calls+=1
    add('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/operator/session','UserId':'offline-user'}, {})
    def key(arn):return {'KeyMetadata':{'Arn':arn,'KeyId':arn.split('/')[-1],'KeyState':'Enabled','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT','KeyManager':'CUSTOMER'}}
    for arn in set([c['kms']]+([c['queueKey']] if c['queueKey'] else [])):add('kms','describe_key',key(arn),{'KeyId':arn})
    add('lambda','get_function_configuration',{'FunctionArn':c['target'],'Version':c['version'],'State':'Active','LastUpdateStatus':'Successful','Timeout':30}, {'FunctionName':c['functionName'],'Qualifier':c['version']})
    for dead in [False,True]:
        name=c['dlqName'] if dead else c['queueName'];url='https://sqs.'+region+'.amazonaws.com/'+c['account']+'/'+name
        add('sqs','get_queue_url',{'QueueUrl':url},{'QueueName':name,'QueueOwnerAWSAccountId':c['account']})
        attrs={'QueueArn':c['dlq'] if dead else c['source'],'FifoQueue':'true' if c['fifo'] else 'false','VisibilityTimeout':'480','MessageRetentionPeriod':'1209600' if dead else '345600'}
        if not dead:attrs['RedrivePolicy']=json.dumps({'deadLetterTargetArn':c['dlq'],'maxReceiveCount':'5'})
        if c['encryption']=='KMS':attrs['KmsMasterKeyId']=c['queueKey']
        else:attrs['SqsManagedSseEnabled']='true'
        add('sqs','get_queue_attributes',{'Attributes':attrs},{'QueueUrl':url,'AttributeNames':['QueueArn','FifoQueue','VisibilityTimeout','MessageRetentionPeriod','RedrivePolicy','SqsManagedSseEnabled','KmsMasterKeyId']})
        if c['encryption']=='KMS':add('kms','describe_key',key(c['queueKey']),{'KeyId':c['queueKey']})
    if fixture['check']:
        add('pipes','describe_pipe',{'Arn':c['pipeArn'],'Name':c['name'],'Source':c['source'],'Target':c['target'],'RoleArn':c['roleArn'],'KmsKeyIdentifier':c['kms'],'DesiredState':'STOPPED','CurrentState':'STOPPED','SourceParameters':{'SqsQueueParameters':{'BatchSize':c['batch'],'MaximumBatchingWindowInSeconds':c['window']}},'TargetParameters':{'LambdaFunctionParameters':{'InvocationType':'REQUEST_RESPONSE'}},'LogConfiguration':{'Level':'OFF'}},{'Name':c['name']})
    class Session:
        def __init__(self,region_name):assert region_name==region
        def client(self,name,config):
            assert config.region_name==region and config.signature_version=='v4' and config.use_fips_endpoint is True and config.use_dualstack_endpoint is False
            assert config.ignore_configured_endpoint_urls is True and config.retries['total_max_attempts']==3
            assert region in clients[name].meta.endpoint_url and 'fips' in clients[name].meta.endpoint_url
            return clients[name]
    for stub in stubs.values():stub.activate()
    boto3.Session=Session;sys.argv=['INSPECT.py']+(['--check'] if fixture['check'] else [])
    with contextlib.redirect_stdout(io.StringIO()) as output:runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
    report=json.loads(output.getvalue());assert report['metadata_checked'] and report['pipe_checked']==fixture['check'] and not report['messages_read_or_deleted'] and not report['target_invoked']
    for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
    count+=1
print(str(count)+' exported inspectors/'+str(calls)+' real botocore'+botocore.__version__+' Stubber metadata reads passed; four FIPS regions/dummy credentials/sockets-DNS blocked. No messages, Lambda invocation or pipe start.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
