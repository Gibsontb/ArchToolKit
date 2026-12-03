/** Actual exported inspector + real botocore Stubber; no target/message/write operation. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_SCHEDULER_SERVICE as blueprint}from'../src/cloud/aws-scheduler-service.ts';
const work=mkdtempSync(join(WORK_TMP,'scheduler-sdk-model-')),fixtures=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const mode of ['RATE','DAILY','WEEKLY','MONTHLY','ONCE'])for(const check of [false,true]){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'nightly',target:'arn:'+partition+':lambda:'+region+':123456789012:function:ApprovedJob:3',kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32),mode,timestamp:'2027-01-01T03:00:00',timezone:mode==='RATE'?'UTC':'America/New_York',payload:'{"x":true,"n":0}'});
 if(r.findings.length)throw Error('Invalid fixture');const directory=join(work,'case-'+fixtures.length);mkdirSync(directory);for(const name of['INSPECT.py','SCHEDULE-CONFIG.json'])writeFileSync(join(directory,name),r.files[name]);fixtures.push({directory,check});
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,io,json,os,pathlib,runpy,socket,sys
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
original_session=boto3.Session;cache={};calls=0;count=0
for fixture in json.loads(pathlib.Path(__file__).with_name('fixtures.json').read_text()):
    root=pathlib.Path(fixture['directory']);c=json.loads((root/'SCHEDULE-CONFIG.json').read_text());region=c['region']
    if region not in cache:
        session=original_session(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
        cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'total_max_attempts':3,'mode':'standard'})
        cache[region]={name:session.client(name,region_name=region,config=cfg) for name in ['sts','kms','lambda','scheduler','sqs']}
    clients=cache[region];stubs={name:Stubber(client) for name,client in clients.items()}
    def add(service,method,response,request):
        global calls
        stubs[service].add_response(method,response,request);calls+=1
    add('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:'+c['partition']+':sts::'+c['account']+':assumed-role/operator/session','UserId':'offline-user'},{})
    add('kms','describe_key',{'KeyMetadata':{'Arn':c['kms'],'KeyId':c['kms'].split('/')[-1],'KeyState':'Enabled','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT','KeyManager':'CUSTOMER'}},{'KeyId':c['kms']})
    add('lambda','get_function_configuration',{'FunctionArn':c['target'],'Version':c['version'],'State':'Active','LastUpdateStatus':'Successful'},{'FunctionName':c['functionName'],'Qualifier':c['version']})
    target={'Arn':c['target'],'RoleArn':c['roleArn'],'Input':c['input'],'DeadLetterConfig':{'Arn':c['queueArn']},'RetryPolicy':{'MaximumRetryAttempts':c['attempts'],'MaximumEventAgeInSeconds':c['age']}}
    request={'Name':c['name'],'GroupName':c['group'],'ScheduleExpression':c['expression'],'ScheduleExpressionTimezone':c['timezone'],'State':'DISABLED','KmsKeyArn':c['kms'],'FlexibleTimeWindow':{'Mode':'OFF'},'Target':target}
    serialized=clients['scheduler']._serializer.serialize_to_request(request,clients['scheduler'].meta.service_model.operation_model('CreateSchedule'))
    assert json.loads(serialized['body'])['Target']['Input']==c['input']
    if fixture['check']:
        add('scheduler','get_schedule_group',{'Arn':c['groupArn'],'Name':c['group'],'State':'ACTIVE'},{'Name':c['group']})
        add('scheduler','get_schedule',dict(request,Arn=c['scheduleArn']),{'Name':c['name'],'GroupName':c['group']})
        url='https://sqs.'+region+'.amazonaws.com/'+c['account']+'/'+c['queue']
        add('sqs','get_queue_url',{'QueueUrl':url},{'QueueName':c['queue'],'QueueOwnerAWSAccountId':c['account']})
        add('sqs','get_queue_attributes',{'Attributes':{'QueueArn':c['queueArn'],'SqsManagedSseEnabled':'true','FifoQueue':'false','MessageRetentionPeriod':'1209600'}},{'QueueUrl':url,'AttributeNames':['QueueArn','SqsManagedSseEnabled','FifoQueue','MessageRetentionPeriod']})
    class Session:
        def __init__(self,region_name):assert region_name==region
        def client(self,name,config):
            assert config.region_name==region and config.signature_version=='v4' and config.use_fips_endpoint is True and config.use_dualstack_endpoint is False and config.ignore_configured_endpoint_urls is True and config.retries['total_max_attempts']==3
            endpoint=clients[name].meta.endpoint_url
            if region.startswith('us-gov-') and name in ['sts','sqs']:assert endpoint=='https://'+name+'.'+region+'.amazonaws.com'
            else:assert region in endpoint and 'fips' in endpoint
            return clients[name]
    for stub in stubs.values():stub.activate()
    boto3.Session=Session;sys.argv=['INSPECT.py']+(['--check'] if fixture['check'] else [])
    with contextlib.redirect_stdout(io.StringIO()) as output:runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
    report=json.loads(output.getvalue());assert report['metadata_checked'] and report['schedule_checked']==fixture['check'] and not report['target_invoked'] and not report['messages_read']
    for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
    count+=1
print(str(count)+' actual exported inspectors/'+str(calls)+' real botocore'+botocore.__version__+' Stubber metadata reads and '+str(count)+' offline CreateSchedule serializations passed. Six FIPS regions/five modes/dummy credentials/sockets-DNS blocked; no schedule or invocation/message operation.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
