/** Real cached botocore Stubber; network/DNS forbidden. Mutations are modeled offline, never sent to AWS. */
import{writeFile,mkdtemp}from'node:fs/promises';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{AWS_SQS_REDRIVE_SERVICE as b}from'../src/cloud/aws-sqs-redrive-service.ts';import{sqsRedriveFixture}from'../src/testing/aws-sqs-redrive.ts';
const out=await mkdtemp(join(WORK_TMP,'sqs-redrive-sdk-')),configs=[];for(const[region,fifo,kms]of[['us-east-1',false,false],['us-west-2',true,true],['us-gov-west-1',false,false],['us-gov-east-1',true,true]]){const built=b.build(sqsRedriveFixture(region,fifo,kms),'this');assert.deepEqual(built.findings,[]);configs.push(JSON.parse(built.files['SQS-REDRIVE-CONFIG.json']));if(configs.length===1)for(const[n,t]of Object.entries(built.files))await writeFile(join(out,n),t);}await writeFile(join(out,'configs.json'),JSON.stringify(configs));await writeFile(join(out,'test.py'),String.raw`import copy,importlib.util,json,pathlib,socket,sys
def blocked(*a,**k):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
from botocore.exceptions import EndpointConnectionError
root=pathlib.Path(__file__).parent;spec=importlib.util.spec_from_file_location('redrive',root/'SQS-REDRIVE.py');r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r);configs=json.loads((root/'configs.json').read_text());results=[];HANDLE='SYNTHETIC-OPAQUE-HANDLE'
class MemoryJournal:
 def __init__(self):self.events={};self.order=[]
 def exists(self,k):return k in self.events
 def write(self,k,v):
  assert k not in self.events;self.events[k]=copy.deepcopy(v);self.order.append(k)
 def read(self,k):return copy.deepcopy(self.events[k])
def entry(c,status='RUNNING',handle=True):
 d={'SourceArn':c['sourceArn'],'DestinationArn':c['destinationArn'],'Status':status,'StartedTimestamp':1797336000000,'MaxNumberOfMessagesPerSecond':c['velocity'],'ApproximateNumberOfMessagesMoved':0,'ApproximateNumberOfMessagesToMove':10}
 if handle:d['TaskHandle']=HANDLE
 return d
def execute(action,c,j,history=None,network_start=False,attrs_change=None,key_disabled=False,wrong_actor=False,cancel_error=False,drift=False,association_missing=False,session_name='session',caller_identity=None,expected_error=False):
 raw=json.dumps(c).encode();s=boto3.Session(aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',region_name=c['region']);clients={name:s.client(name,region_name=c['region'],endpoint_url=r.endpoints(c['region'])[name])for name in('sts','sqs','kms')};stubs={name:Stubber(api)for name,api in clients.items()};calls=[]
 actor={'Account':c['account'],'Arn':'arn:'+c['partition']+':sts::'+c['account']+':assumed-role/Reviewed/'+session_name,'UserId':'AROADBQP57FF2AEXAMPLE:'+session_name}
 if caller_identity:actor.update(caller_identity)
 stubs['sts'].add_response('get_caller_identity',{**actor,**({'Account':'999999999999'}if wrong_actor else{})},{})
 history=history if history is not None else[]
 if action in('preflight','start','cancel'):
  attrs={}
  for side,field in(('source','sourceArn'),('destination','destinationArn')):
   name=c[field].rsplit(':',1)[1];url=r.endpoints(c['region'])['sqs']+'/'+c['account']+'/'+name;attrs[side]={'QueueArn':c[field],'FifoQueue':str(c['fifo']).lower(),'MessageRetentionPeriod':'1209600','MaximumMessageSize':'1048576',**({'KmsMasterKeyId':c['encryption'][side]['keyArn'],'SqsManagedSseEnabled':'false'}if c['encryption'][side]['mode']=='kms'else{'SqsManagedSseEnabled':'true'})}
   if attrs_change and side=='source':attrs[side].update(attrs_change)
   stubs['sqs'].add_response('get_queue_url',{'QueueUrl':url},{'QueueName':name,'QueueOwnerAWSAccountId':c['account']});stubs['sqs'].add_response('get_queue_attributes',{'Attributes':attrs[side]},{'QueueUrl':url,'AttributeNames':r.ATTRS})
  refs=[(attrs[side]['KmsMasterKeyId'],c['encryption'][side]['keyArn'])for side in('source','destination')if c['encryption'][side]['mode']=='kms']+[(k,k)for k in c['historicalKeyArns']]
  for _ in range(2):
   for ref,arn in refs:stubs['kms'].add_response('describe_key',{'KeyMetadata':{'AWSAccountId':c['account'],'KeyId':arn.split('/')[-1],'Arn':arn,'Enabled':not(key_disabled is True or key_disabled=='historical'and arn.endswith('3')),'KeyState':'Disabled'if(key_disabled is True or key_disabled=='historical'and arn.endswith('3'))else'Enabled','KeyUsage':'ENCRYPT_DECRYPT','KeySpec':'SYMMETRIC_DEFAULT','KeyManager':'CUSTOMER'}},{'KeyId':ref})
  source_url=r.endpoints(c['region'])['sqs']+'/'+c['account']+'/'+c['sourceArn'].rsplit(':',1)[1];stubs['sqs'].add_response('list_dead_letter_source_queues',{'queueUrls':[]if association_missing else[r.endpoints(c['region'])['sqs']+'/'+c['account']+'/original'+('.fifo'if c['fifo']else'')]},{'QueueUrl':source_url,'MaxResults':1})
  stubs['sqs'].add_response('list_message_move_tasks',{'Results':history},{'SourceArn':c['sourceArn'],'MaxResults':10})
  for side,field in(('source','sourceArn'),('destination','destinationArn')):stubs['sqs'].add_response('get_queue_attributes',{'Attributes':{**attrs[side],**({'LastModifiedTimestamp':'changed'}if drift and side=='source'else{})}},{'QueueUrl':r.endpoints(c['region'])['sqs']+'/'+c['account']+'/'+c[field].rsplit(':',1)[1],'AttributeNames':r.ATTRS})
 else:stubs['sqs'].add_response('list_message_move_tasks',{'Results':history},{'SourceArn':c['sourceArn'],'MaxResults':10})
 stubs['sts'].add_response('get_caller_identity',actor,{})
 if action=='start':stubs['sqs'].add_response('start_message_move_task',{'TaskHandle':HANDLE},{'SourceArn':c['sourceArn'],'DestinationArn':c['destinationArn'],'MaxNumberOfMessagesPerSecond':c['velocity']})
 if action=='cancel':
  if cancel_error:stubs['sqs'].add_client_error('cancel_message_move_task',service_error_code='UnsupportedOperation',http_status_code=400,expected_params={'TaskHandle':HANDLE})
  else:stubs['sqs'].add_response('cancel_message_move_task',{'ApproximateNumberOfMessagesMoved':2},{'TaskHandle':HANDLE})
 def observe(params,model,**kwargs):
  calls.append(model.name)
  if model.name=='StartMessageMoveTask':
   assert 'INTENT'in j.events and 'START_RESPONSE'not in j.events
   if network_start:raise EndpointConnectionError(endpoint_url='https://synthetic.invalid')
  if model.name=='CancelMessageMoveTask':assert 'CANCEL_INTENT'in j.events
 clients['sqs'].meta.events.register('before-parameter-build.sqs',observe)
 for stub in stubs.values():stub.activate()
 class Session:
  def client(self,name,**kwargs):
   assert kwargs['endpoint_url']==r.endpoints(c['region'])[name];assert kwargs['config'].ignore_configured_endpoint_urls is True;assert kwargs['config'].retries['total_max_attempts']==1
   return clients[name]
 try:
  result=r.run(action,raw,True,j,action in('start','cancel'),Session)
  assert not expected_error
  for stub in stubs.values():stub.assert_no_pending_responses()
  return result,calls
 finally:
  for stub in stubs.values():stub.deactivate()
for c in configs:
 j=MemoryJournal();execute('preflight',c,j);accepted,calls=execute('start',c,j);assert accepted['state']=='START_REQUEST_ACCEPTED_NOT_COMPLETION';assert calls.count('StartMessageMoveTask')==1
 status,_=execute('status',c,j,[entry(c)]);assert status['state']=='EXACT_HANDLE_RUNNING'
 cancelled,_=execute('cancel',c,j,[entry(c)]);assert cancelled['rollbackPerformed']is False
 terminal,_=execute('status',c,j,[entry(c,'CANCELLED',False)]);assert terminal['state']=='UNOBSERVED_NOT_CORRELATED'and terminal['completionVerified']is False
 results.append({'region':c['region'],'fifo':c['fifo'],'kms':c['encryption']['source']['mode']=='kms','oneStart':True,'exactRunningCancel':True,'terminalNeverFalseCompleted':True})
c=configs[0];j=MemoryJournal();execute('preflight',c,j)
try:execute('start',c,j,network_start=True,expected_error=True);raise AssertionError('Expected uncertain start')
except EndpointConnectionError:pass
assert 'INTENT'in j.events and 'START_UNKNOWN'in j.events and 'START_RESPONSE'not in j.events
def nocreds():raise AssertionError('Credential provider touched')
try:r.run('start',json.dumps(c).encode(),True,j,True,nocreds);raise AssertionError('Retried unknown start')
except ValueError:pass
unknown,_=execute('status',c,j,[entry(c)]);assert unknown['state']=='UNOBSERVED_NOT_CORRELATED'
negatives=0
for kwargs in({'wrong_actor':True},{'attrs_change':{'FifoQueue':'true'}},{'history':[entry(c)]},{'drift':True},{'association_missing':True}):
 try:execute('preflight',c,MemoryJournal(),expected_error=True,**kwargs);raise AssertionError('Unsafe preflight accepted')
 except ValueError:negatives+=1
try:execute('preflight',configs[-1],MemoryJournal(),key_disabled=True,expected_error=True);raise AssertionError('Disabled historical/configured key accepted')
except ValueError:negatives+=1
j=MemoryJournal();execute('preflight',c,j);execute('start',c,j)
try:execute('cancel',c,j,[entry(c,'COMPLETED',False)],expected_error=True);raise AssertionError('Cancelled terminal task')
except ValueError:negatives+=1
assert 'CANCEL_INTENT'not in j.events
try:execute('cancel',c,j,[entry(c)],cancel_error=True,expected_error=True);raise AssertionError('Cancel race not surfaced')
except botocore.exceptions.ClientError:negatives+=1
assert 'CANCEL_UNKNOWN'in j.events and 'CANCEL_INTENT'in j.events
try:r.run('cancel',json.dumps(c).encode(),True,j,True,nocreds);raise AssertionError('Retried uncertain cancel')
except ValueError:negatives+=1
try:execute('preflight',configs[-1],MemoryJournal(),key_disabled='historical',expected_error=True);raise AssertionError('Disabled historical key accepted')
except ValueError:negatives+=1
class FailedResponseJournal(MemoryJournal):
 def write(self,event,value):
  if event=='START_RESPONSE':raise OSError('TEST-ONLY publication failure after accepted response')
  super().write(event,value)
failed=FailedResponseJournal();execute('preflight',c,failed)
try:execute('start',c,failed,expected_error=True);raise AssertionError('Lost response publication not surfaced')
except OSError:negatives+=1
assert 'INTENT'in failed.events and 'START_UNKNOWN'in failed.events and 'START_RESPONSE'not in failed.events
stale=MemoryJournal();execute('preflight',c,stale);stale.events['PREFLIGHT']['observedAt']=(r.now()-r.datetime.timedelta(minutes=16)).isoformat()
try:r.run('start',json.dumps(c).encode(),True,stale,True,nocreds);raise AssertionError('Stale preflight accepted')
except ValueError:negatives+=1
for action in('start','cancel'):
 try:r.run(action,json.dumps(c).encode(),True,MemoryJournal(),False,nocreds);raise AssertionError('Mutation flag missing accepted')
 except ValueError:negatives+=1
refresh=MemoryJournal();execute('preflight',c,refresh,session_name='botocore-session-100');execute('start',c,refresh,session_name='botocore-session-200');running,_=execute('status',c,refresh,[entry(c)],session_name='botocore-session-300');assert running['state']=='EXACT_HANDLE_RUNNING';execute('cancel',c,refresh,[entry(c)],session_name='botocore-session-400');assert refresh.events['PREFLIGHT']['metadata']['callingPrincipalArn']!=refresh.events['START_RESPONSE']['callingPrincipalArn'];assert refresh.events['PREFLIGHT']['metadata']['callingPrincipalBinding']==refresh.events['START_RESPONSE']['callingPrincipalBinding']
for identity in({'UserId':'AROAOTHERROLEIDEXAMPLE:session'},{'Arn':'arn:aws:sts::123456789012:assumed-role/Other/session'},{'Arn':'arn:aws:iam::123456789012:root','UserId':'123456789012'},{'UserId':'SYNTHETIC'},{'UserId':'AROADBQP57FF2AEXAMPLE:mismatched'}):
 try:execute('start',c,refresh,caller_identity=identity,expected_error=True);raise AssertionError('Different or malformed principal accepted')
 except ValueError:pass
# Separate preflight/start operation because an already-attempted intent must fail before any identity lookup.
principalNegatives=0
for first,second in[({'UserId':'AROADBQP57FF2AEXAMPLE:session'},{'UserId':'AROAOTHERROLEIDEXAMPLE:session'}),({'Arn':'arn:aws:iam::123456789012:user/Reviewer','UserId':'AIDACKCEVSQ6C2EXAMPLE'},{'Arn':'arn:aws:iam::123456789012:user/Reviewer','UserId':'AIDAOTHERUSERIDEXAMPLE'}),({'Arn':'arn:aws:sts::123456789012:federated-user/reviewer-a','UserId':'123456789012:reviewer-a'},{'Arn':'arn:aws:sts::123456789012:federated-user/reviewer-b','UserId':'123456789012:reviewer-b'})]:
 operation=MemoryJournal();execute('preflight',c,operation,caller_identity=first)
 try:execute('start',c,operation,caller_identity=second,expected_error=True);raise AssertionError('Different principal accepted')
 except ValueError:principalNegatives+=1
 assert 'INTENT'not in operation.events
for identity in({'Arn':'arn:aws:iam::123456789012:root','UserId':'123456789012'},{'UserId':'SYNTHETIC'},{'UserId':'AROADBQP57FF2AEXAMPLE:mismatched'}):
 try:execute('preflight',c,MemoryJournal(),caller_identity=identity,expected_error=True);raise AssertionError('Unsupported identity accepted')
 except ValueError:principalNegatives+=1
for region in r.REGIONS:
 session=boto3.Session(aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',region_name=region)
 for name in('sts','sqs','kms'):
  api=session.client(name);endpoint=api._ruleset_resolver._provider.resolve_endpoint(Region=region,UseFIPS=region.startswith('us-gov-'),UseDualStack=False);assert endpoint.url==r.endpoints(region)[name];api.close()
receiver={}
if r.os.name=='nt':
 target=str(root/'protected-operation');win=r.windows_receiver();win.prepare_directory(target);journal=r.Journal(target,'test-operation');journal.write('INTENT',{'durable':'TEST-ONLY immutable intent'});assert journal.read('INTENT')=={'durable':'TEST-ONLY immutable intent'}
 try:journal.write('INTENT',{'overwrite':'forbidden'});raise AssertionError('Overwrote immutable intent')
 except (ValueError,OSError):pass
 receiver=win.inspect_private_file(str(pathlib.Path(target)/'test-operation.INTENT.json'));assert receiver['protectedDacl']and receiver['allowAceCount']==1 and receiver['links']==1
(root/'report.json').write_text(json.dumps({'cases':results,'negativeCases':negatives,'unknownStartNeverRetriedOrAdopted':True,'sameRoleRefreshedSessions':True,'fullArnUserIdAuditPreserved':True,'principalNegativeCases':principalNegatives,'intentObservedBeforeSdkStart':True,'terminalNeverFalseCompleted':True,'actualWindowsProtectedJournal':receiver,'endpointProfiles':5,'botocore':botocore.__version__,'networkBlocked':True,'liveAwsCalls':0,'scope':'Real SDK Stubber operations only; immutable in-memory ordering tests plus separately labeled actual Windows private journal component'},indent=2));print('PASS4offline Start/Status/Cancel workflows +unknown/start/cancel/metadata negatives +protected Windows journal')
`);const python=process.env.ATK_TEST_PYTHON??process.env.PYTHON_PATH;assert.ok(python,'Set reviewed bundled Python');const p=spawnSync(python,[join(out,'test.py')],{encoding:'utf8',timeout:90000,maxBuffer:8388608,windowsHide:true,env:{...process.env,PYTHONPATH:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true',AWS_CONFIG_FILE:join(out,'empty-config'),AWS_SHARED_CREDENTIALS_FILE:join(out,'empty-credentials')}});await writeFile(join(out,'run.log'),(p.stdout??'')+(p.stderr??''));assert.equal(p.status,0,p.stderr||p.stdout);console.log(p.stdout);console.log(out);
