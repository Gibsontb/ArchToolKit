/** Offline real SDK model/Stubber qualification; no AWS network. */
import{writeFile,mkdtemp}from'node:fs/promises';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{AWS_SQS_SERVICE as b}from'../src/cloud/aws-messaging-services.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{metadataAuthorizationFixture}from'../src/testing/metadata-authorization.ts';
const out=await mkdtemp(join(WORK_TMP,'sqs-existing-dlq-'));const configs=[];for(const region of['us-east-1','us-west-2','eu-west-1','us-gov-west-1'])for(const fifo of[false,true]){const part=region.startsWith('us-gov')?'aws-us-gov':'aws',v={...defaultValues(b),aws_region:region,name:'source',queue_type:fifo?'fifo':'standard',dlq:'existing',account:'123456789012',existing_dlq_arn:`arn:${part}:sqs:${region}:123456789012:dead${fifo?'.fifo':''}`,existing_dlq_encryption:'sqs',existing_prerequisites_ref:'TEST-ONLY prerequisite',authorization_record:JSON.stringify(metadataAuthorizationFixture('sqs-existing-dlq',region))},built=b.build(v);assert.ok(!(built.findings??[]).some(f=>f.severity==='error'));configs.push(JSON.parse(built.files['EXISTING-DLQ-CONFIG.json']));if(!fifo&&region==='us-east-1')for(const[n,t]of Object.entries(built.files))await writeFile(join(out,n),t);}await writeFile(join(out,'configs.json'),JSON.stringify(configs));await writeFile(join(out,'test.py'),String.raw`import copy,importlib.util,json,pathlib,socket
def blocked(*a,**k):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
root=pathlib.Path(__file__).parent;spec=importlib.util.spec_from_file_location('reader',root/'PREFLIGHT-EXISTING-DLQ.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
configs=json.loads((root/'configs.json').read_text());results=[]
def run(c,change=None,drift=False,wrongcaller=False,badkey=False):
 raw=json.dumps(c).encode();session=boto3.Session(aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',region_name=c['region']);clients={};stubs={}
 for name in (('sts','sqs','kms')if c['dlqEncryption']=='kms' else('sts','sqs')):
  clients[name]=session.client(name,endpoint_url=r.endpoints(c['region'])[name]);stubs[name]=Stubber(clients[name])
 caller={'Account':c['account'],'Arn':'arn:'+c['partition']+':sts::'+c['account']+':assumed-role/Reviewed/session','UserId':'SYNTHETIC'}
 stubs['sts'].add_response('get_caller_identity',{**caller,**({'Account':'999999999999'}if wrongcaller else{})},{})
 url=r.endpoints(c['region'])['sqs']+'/'+c['account']+'/'+c['dlqName'];attrs={'QueueArn':c['dlqArn'],'FifoQueue':str(c['fifo']).lower(),'MessageRetentionPeriod':'1209600','MaximumMessageSize':'1048576','SqsManagedSseEnabled':'true','RedriveAllowPolicy':json.dumps({'redrivePermission':'byQueue','sourceQueueArns':[c['sourceArn']]})}
 if c['dlqEncryption']=='kms':attrs.update({'SqsManagedSseEnabled':'false','KmsMasterKeyId':c['dlqKmsArn']})
 if change:attrs.update(change)
 if c['dlqEncryption']=='kms':
  for _ in range(2):
   for ref,arn in((c['sourceKmsRef'],c['sourceKmsArn']),(c['dlqKmsArn'],c['dlqKmsArn'])):
    stubs['kms'].add_response('describe_key',{'KeyMetadata':{'AWSAccountId':c['account'],'KeyId':arn.split('/')[-1],'Arn':arn,'Enabled':not badkey,'KeyState':'Disabled'if badkey else'Enabled','KeyUsage':'ENCRYPT_DECRYPT','KeySpec':'SYMMETRIC_DEFAULT','KeyManager':'CUSTOMER'}},{'KeyId':ref})
 if not wrongcaller:
  stubs['sqs'].add_response('get_queue_url',{'QueueUrl':url},{'QueueName':c['dlqName'],'QueueOwnerAWSAccountId':c['account']})
  stubs['sqs'].add_response('get_queue_attributes',{'Attributes':attrs},{'QueueUrl':url,'AttributeNames':r.ATTRS})
  stubs['sqs'].add_response('get_queue_attributes',{'Attributes':{**attrs,**({'LastModifiedTimestamp':'1'}if drift else{})}},{'QueueUrl':url,'AttributeNames':r.ATTRS})
  stubs['sts'].add_response('get_caller_identity',caller,{})
 for s in stubs.values():s.activate()
 class Session:
  def client(self,name,**kwargs):
   assert kwargs['endpoint_url']==r.endpoints(c['region'])[name];assert kwargs['config'].ignore_configured_endpoint_urls is True
   return clients[name]
 try:
  result=r.collect(raw,True,session_factory=Session)
  assert not change and not drift and not wrongcaller and not badkey
  assert result['receipt']['configSha256']==__import__('hashlib').sha256(raw).hexdigest();assert result['messageOperations']is False;assert result['receipt']['effectiveIamVerified']is False
  for s in stubs.values():s.assert_no_pending_responses()
  return result
 finally:
  for s in stubs.values():s.deactivate()
for c in configs:
 result=run(c);results.append({'region':c['region'],'fifo':c['fifo'],'passed':True})
 for svc in('sts','sqs','kms'):
  session=boto3.Session(aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',region_name=c['region']);api=session.client(svc);endpoint=api._ruleset_resolver._provider.resolve_endpoint(Region=c['region'],UseFIPS=c['partition']=='aws-us-gov',UseDualStack=False)
  assert endpoint.url==r.endpoints(c['region'])[svc],(svc,endpoint.url);api.close()
for kwargs in({'change':{'MessageRetentionPeriod':'60'}},{'change':{'SqsManagedSseEnabled':'false'}},{'change':{'RedriveAllowPolicy':'{"redrivePermission":"denyAll"}'}},{'change':{'QueueArn':'arn:aws:sqs:us-east-1:123456789012:wrong'}},{'drift':True},{'wrongcaller':True}):
 try:run(configs[0],**kwargs);raise AssertionError('Accepted invalid metadata')
 except ValueError:pass
for original in(configs[0],configs[-1]):
 c=copy.deepcopy(original);key='arn:'+c['partition']+':kms:'+c['region']+':'+c['account']+':key/12345678-1234-1234-1234-123456789012';c.update({'sourceEncryption':'kms','sourceKmsRef':'alias/source','sourceKmsArn':key,'dlqEncryption':'kms','dlqKmsArn':key});run(c);results.append({'region':c['region'],'kms':True,'passed':True})
 try:run(c,badkey=True);raise AssertionError('Disabled key accepted')
 except ValueError:pass
def nocreds():raise AssertionError('Credentials touched before approval')
try:r.collect(json.dumps(configs[0]).encode(),False,session_factory=nocreds);raise AssertionError('Missing approval accepted')
except ValueError:pass
dest=root/'outputs';dest.mkdir();r.write_outputs(dest,result)
try:r.write_outputs(dest,result);raise AssertionError('Overwrite accepted')
except ValueError:pass
(root/'report.json').write_text(json.dumps({'cases':results,'negativeMetadataCases':8,'precredentialApprovalGuard':True,'exclusiveOutputs':True,'endpointModelProfiles':4,'botocore':botocore.__version__,'networkBlocked':True,'liveAwsCalls':0},indent=2));print('PASS10realStubber profiles +8negative metadata +approval/output guards')
`);const python=process.env.ATK_TEST_PYTHON??process.env.PYTHON_PATH;assert.ok(python,'Set reviewed bundled Python');const p=spawnSync(python,[join(out,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true,env:{...process.env,PYTHONPATH:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true',AWS_CONFIG_FILE:join(out,'empty-config'),AWS_SHARED_CREDENTIALS_FILE:join(out,'empty-credentials')}});await writeFile(join(out,'run.log'),(p.stdout??'')+(p.stderr??''));assert.equal(p.status,0,p.stderr||p.stdout);console.log(p.stdout);console.log(out);
