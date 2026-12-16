import{metadataAuthorizationPython,metadataAuthorizationGuide}from'./aws-metadata-authorization.ts';import{metadataJsonPython}from'./aws-metadata-reader-python.ts';
export const sqsRedriveGuide=`# Deliberate SQS DLQ message redrive

Generation performs no AWS call. Runtime START moves/deletes real messages through SQS, and CANCEL stops only remaining work. Existing queues, IAM, policies and keys are never created or changed. Use only an approved controller and actual message-body/attributes transfer, receiving, classification, key, consumer/idempotency, retention and recovery decisions. BODY-TRANSFER.template.json is separate from the metadata authority template. Neither is independently authenticated; no ATO/APL/client-crypto/entitlement is inferred. Only declared UNCLASSIFIED/CUI is represented.

${metadataAuthorizationGuide}

1. Review exact distinct existing source DLQ and explicit existing destination ARNs, matching type/account/region/partition, encryption and fixed1–500messages/second. Supported profiles are us-east-1/us-west-2/eu-west-1/us-gov-west-1/us-gov-east-1. No blank destination, system-optimized velocity, filtering or message modification. The visible low velocity is not a total-message, cost or duration cap: an AWS task may run up to36hours. Review task-wide eligible populations and concurrent producers/consumers; approximate counts cannot bound them. Current queue keys do not reveal all historical message keys: provide owner-reviewed historical key ARNs/evidence even for an empty list. No message bodies are read into the controller.
2. Actual role permissions include StartMessageMoveTask/ReceiveMessage/DeleteMessage/GetQueueAttributes on the DLQ, SendMessage on destination, KMS decrypt for all message encryption keys and destination GenerateDataKey/decrypt as applicable. Metadata reads also require GetQueueUrl/ListDeadLetterSourceQueues/ListMessageMoveTasks/DescribeKey/STS. Cancellation needs CancelMessageMoveTask and documented DLQ permissions. A successful read/DescribeKey does not prove effective move IAM/KMS grants or historical-key completeness. No permissions/policies are installed. Review VPC endpoint access controls separately.
3. Prepare an approved private operation directory before credentials/AWS: python SQS-REDRIVE.py --prepare-output-directory ABSOLUTE_NEW_DIRECTORY . It creates only a new directory, never changes an existing ACL. Windows reuses the unchanged protected local NTFS receiver (current-user protected DACL, no reparse parents, locked handles, atomic no-replacement publication/flush). POSIX requires an owner-only0700 directory/no symlinks and0600 exclusive files published without replacement and fsynced. Unsupported receivers fail closed. These controls do not protect against the same user/admin/SYSTEM/privileged backups or a compromised controller; review encryption/ACLs/backups/retention independently. No secret credentials belong in the form/config/CLI.
4. Run python SQS-REDRIVE.py preflight --config SQS-REDRIVE-CONFIG.json --directory PRIVATE_DIRECTORY --approve-metadata-read . Inspect the protected OPERATION.PREFLIGHT.json: exact STS owner, canonical queue URLs/ARNs/types/encryption/keys, at least one currently associated SQS source, queue/key/caller drift and recent task metadata. A currently associated SQS source is a bounded workflow prerequisite, not a claim to cover every possible historical-DLQ use. Preflight refuses active RUNNING/CANCELLING tasks. It never reads/deletes messages directly. Review this metadata and body-transfer decisions; no signed AWS attestation or atomic metadata snapshot is produced.
5. Start only after actual owner approval: python SQS-REDRIVE.py start --config SQS-REDRIVE-CONFIG.json --directory PRIVATE_DIRECTORY --approve-metadata-read --execute-redrive . It requires the exact fresh15minute preflight and body decision, reruns metadata checks, writes/flushed immutable INTENT before one StartMessageMoveTask call with explicit destination/velocity, and persists accepted handle or UNKNOWN evidence. NO ClientToken exists. SDK total attempts1 and no application retry/adoption. Never reuse this operation after an uncertain response or incomplete INTENT: use status, provider audit/console and the owner's incident process. A local journal is not a global exactly-once guarantee or authorization boundary; deliberate new operations require new actual reviews, not an automatic retry.
6. Run status with the same config/directory/metadata flag. It reads at most10recent tasks, not all history. Handle matching is available only for RUNNING tasks; terminal entries omit handles. Missing handle/history is UNOBSERVED_NOT_CORRELATED, never proof of completed/cancelled delivery. Preserve raw statuses/approximate counts as AWS-reported. An uncertain start without a handle remains unresolved; no automatic adoption of a similar task. Poll manually under owner controls; this package never loops unboundedly.
7. To cancel only the exact known RUNNING task from the successful start journal, use cancel with --approve-metadata-read --execute-cancel . It rechecks caller/queues/config and exact returned handle/source/destination/velocity, writes immutable cancel intent, then calls CancelMessageMoveTask once. Cancellation is not rollback: moved messages remain, CANCELLING is not CANCELLED, and a completion/cancel race can fail. No automatic retry. Reconcile with status/provider evidence; no arbitrary pasted handle, reverse move or rollback is offered.

All files are exclusive immutable operation events, limited64KiB each; earlier evidence is never overwritten. Loss/interruption between API response and local publication can leave accepted work with only INTENT; this is UNKNOWN, not permission to retry. One-attempt timeouts and60second surrounding local call budgets are not a hard process kill or a cap on the asynchronous AWS task. Review approximate task progress, retention, costs and operator alarms separately.

Redrive creates new message IDs/enqueue times and resets retention; FIFO replay can interleave with live producers. Reconcile duplicate processing/idempotency, poison messages, consumers, receive visibility and recovery before starting. No full migration/drain/cutover/producer/consumer library is implemented.

Gov SQS metadata/config/policy fields must contain no export-controlled data; declared review is required. Endpoint models verify STS/SQS standard regional hostname and KMS -fips for both Gov regions; URLs do not validate client cryptographic modules or authorize payloads. No Gov metadata or body is exported to commercial services by this program. Caller binding uses account/partition and immutable IAM RoleID plus role name for assumed roles, allowing normal session-name refresh; full ARN/UserId observations remain in private audit records. IAM users bind immutable AIDA IDs. Federated users retain their full ARN and full UserId; root/unknown shapes fail closed. Identity continuity is not effective-permission or authority verification. Do not reinterpret older session-only journals or adopt an unknown start; preserve original evidence and use owner reconciliation.

Primary: https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-configure-dead-letter-queue-redrive.html
https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_StartMessageMoveTask.html
https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_ListMessageMoveTasksResultEntry.html
https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_CancelMessageMoveTask.html
https://aws.amazon.com/about-aws/whats-new/2023/07/amazon-sqs-dead-letter-queue-redrive-aws-sdk-cli-govcloud-us-regions/
https://docs.aws.amazon.com/govcloud-us/latest/UserGuide/govcloud-sqs.html
`;
export const sqsRedriveProgram=String.raw`import argparse,contextlib,datetime,hashlib,importlib.util,json,os,re,stat,sys,time,uuid
from pathlib import Path
${metadataAuthorizationPython}
${metadataJsonPython}
REGIONS=('us-east-1','us-west-2','eu-west-1','us-gov-west-1','us-gov-east-1')
ATTRS=['QueueArn','FifoQueue','MessageRetentionPeriod','MaximumMessageSize','KmsMasterKeyId','SqsManagedSseEnabled','RedrivePolicy','RedriveAllowPolicy','Policy','CreatedTimestamp','LastModifiedTimestamp']
def require(ok,message='Invalid reviewed redrive context'):
 if not ok:raise ValueError(message)
def exact(o,keys):require(isinstance(o,dict) and set(o)==set(keys))
def text(v,maxlen=512):return isinstance(v,str) and 0<len(v)<=maxlen and v==v.strip() and re.search(r'[\x00-\x1f\x7f]',v)is None
def strict(raw):return json.loads(raw,object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def endpoints(region):return {s:'https://'+s+('-fips'if s=='kms'and region.startswith('us-gov-')else'')+'.'+region+'.amazonaws.com'for s in('sts','sqs','kms')}
def validate(c):
 exact(c,['v','operationId','account','region','partition','sourceArn','destinationArn','fifo','velocity','encryption','historicalKeyArns','authorization','bodyTransfer']+(['govMetadata']if c.get('partition')=='aws-us-gov'else[]));require(type(c['v'])is int and c['v']==1 and c['region']in REGIONS and type(c['fifo'])is bool and isinstance(c['account'],str)and re.fullmatch(r'[0-9]{12}',c['account'])is not None and isinstance(c['operationId'],str)and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}',c['operationId'])is not None);part='aws-us-gov'if c['region'].startswith('us-gov-')else'aws';require(c['partition']==part)
 def arn(s):
  m=re.fullmatch(r'arn:'+part+':sqs:'+c['region']+':'+c['account']+r':([A-Za-z0-9_-]+(?:\.fifo)?)',s)if isinstance(s,str)else None;return bool(m and len(m[1])<=80 and m[1].endswith('.fifo')==c['fifo'])
 require(arn(c['sourceArn'])and arn(c['destinationArn'])and c['sourceArn']!=c['destinationArn']and type(c['velocity'])is int and 1<=c['velocity']<=500)
 def key(s):return isinstance(s,str)and re.fullmatch(r'arn:'+part+':kms:'+c['region']+':'+c['account']+r':key/(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|mrk-[0-9a-f]{32})',s)is not None
 exact(c['encryption'],['source','destination'])
 for e in c['encryption'].values():exact(e,['mode']+(['keyArn']if e.get('mode')=='kms'else[]));require(e['mode']in('sqs','kms')and(e['mode']=='sqs'or key(e['keyArn'])))
 require(isinstance(c['historicalKeyArns'],list)and len(c['historicalKeyArns'])<=16 and all(key(k)for k in c['historicalKeyArns'])and len(set(c['historicalKeyArns']))==len(c['historicalKeyArns']))
 validate_authorization(c['authorization'],'sqs-redrive',c['account'],c['region']);b=c['bodyTransfer'];exact(b,['v','operationId','account','region','sourceArn','destinationArn','classification','authorityRef','dataOwner','receiving','transfer','retention','consumerRecoveryReference','keyPermissionReference','historicalKeysReference','entireTaskReviewed','velocityNotTotalCap','cancelNotRollback','newIdsRetentionAndOrderingReviewed']);require(type(b['v'])is int and b['v']==1 and b['classification']in('UNCLASSIFIED','CUI'))
 for k in('operationId','account','region','sourceArn','destinationArn'):require(b[k]==c[k])
 for k in('authorityRef','consumerRecoveryReference','keyPermissionReference','historicalKeysReference'):require(text(b[k]))
 for k in('dataOwner','receiving','transfer','retention'):
  keys=['decision','reference']+(['sourceBoundary','destinationBoundary']if k=='transfer'else['schedule','disposal']if k=='retention'else[]);exact(b[k],keys);require(b[k]['decision']=='APPROVED'and all(text(b[k][x])for x in keys if x!='decision'))
 for k in('entireTaskReviewed','velocityNotTotalCap','cancelNotRollback','newIdsRetentionAndOrderingReviewed'):require(b[k]is True)
 if part=='aws-us-gov':exact(c['govMetadata'],['nonExportControlled','reference']);require(c['govMetadata']['nonExportControlled']is True and text(c['govMetadata']['reference']))
 return c
def load(raw):require(isinstance(raw,bytes)and 0<len(raw)<=65536);return validate(strict(raw))
def windows_receiver():
 spec=importlib.util.spec_from_file_location('atk_redrive_windows_receiver',Path(__file__).with_name('WINDOWS-RECEIVER.py'));require(spec is not None and spec.loader is not None);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
def private_directory(path):
 path=Path(path);require(path.is_absolute());parts=[path,*path.parents]
 for p in parts:require(not p.is_symlink())
 s=path.stat();require(stat.S_ISDIR(s.st_mode)and s.st_uid==os.getuid()and stat.S_IMODE(s.st_mode)==0o700);return path
class Journal:
 def __init__(self,directory,operation):
  self.directory=Path(directory);self.operation=operation
  if os.name=='nt':
   self.receiver=windows_receiver()
   with self.receiver.LockedDirectory(str(self.directory))as d:self.receiver.private_security(d.handles[-1])
  else:private_directory(self.directory)
 def path(self,event):require(re.fullmatch(r'[A-Z0-9_-]{1,64}',event)is not None);return self.directory/(self.operation+'.'+event+'.json')
 def exists(self,event):return self.path(event).exists()
 def write(self,event,value):
  payload=encoded(value)+b'\n';require(0<len(payload)<=65536,'Protected event exceeds64KiB');path=self.path(event)
  if os.name=='nt':
   with self.receiver.open_target(str(path))as target:target.publish(payload)
  else:
   private_directory(self.directory);temporary=self.directory/('.redrive-'+uuid.uuid4().hex+'.tmp');fd=os.open(temporary,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600)
   try:
    with os.fdopen(fd,'wb')as f:f.write(payload);f.flush();os.fsync(f.fileno())
    os.link(temporary,path,follow_symlinks=False);directory=os.open(self.directory,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:os.fsync(directory)
    finally:os.close(directory)
   finally:temporary.unlink(missing_ok=True)
 def read(self,event):
  p=self.path(event)
  if os.name=='nt':require(self.receiver.inspect_private_file(str(p))['links']==1)
  else:
   private_directory(self.directory);s=p.lstat();require(stat.S_ISREG(s.st_mode)and s.st_uid==os.getuid()and stat.S_IMODE(s.st_mode)==0o600 and s.st_nlink==1)
  with open(p,'rb')as f:raw=f.read(65537)
  require(len(raw)<=65536);return strict(raw)
def now():return datetime.datetime.now(datetime.timezone.utc)
def stamp():return now().isoformat()
class Apis:
 def __init__(self,c,session_factory=None,clock=time.monotonic):
  import boto3
  from botocore.config import Config
  self.c=c;self.clock=clock;self.started=clock();self.urls=endpoints(c['region']);session=(session_factory or boto3.Session)();self.clients={};settings=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
  try:
   for name in('sts','sqs','kms'):self.clients[name]=session.client(name,region_name=c['region'],endpoint_url=self.urls[name],config=settings)
  except BaseException:self.close();raise
 def close(self):
  for api in self.clients.values():api.close()
 def call(self,service,method,**kwargs):
  require(self.clock()-self.started<=60,'Local call budget exceeded');r=getattr(self.clients[service],method)(**kwargs);require(self.clock()-self.started<=60 and isinstance(r,dict)and len(encoded(r))<=65536,'Bounded API metadata response rejected');return r
 def caller(self):
  r=self.call('sts','get_caller_identity');c=self.c;arn=r.get('Arn');uid=r.get('UserId');require(r.get('Account')==c['account']and text(arn,2048)and text(uid,256),'Unexpected caller account/identity');prefix='arn:'+c['partition']+':';base={'account':c['account'],'partition':c['partition']};role=re.fullmatch(re.escape(prefix+'sts::'+c['account']+':assumed-role/')+r'([A-Za-z0-9_+=,.@-]{1,64})/([A-Za-z0-9_+=,.@-]{2,64})',arn)
  if role:
   parts=uid.split(':');require(len(parts)==2 and re.fullmatch(r'AROA[A-Z0-9]{12,124}',parts[0])is not None and parts[1]==role[2],'Unrecognized role ID/session shape');binding={**base,'kind':'ASSUMED_ROLE','principalId':parts[0],'roleName':role[1]}
  elif re.fullmatch(re.escape(prefix+'iam::'+c['account']+':user/')+r'[^\s]+',arn):
   require(re.fullmatch(r'AIDA[A-Z0-9]{12,124}',uid)is not None,'Unrecognized immutable IAM user ID');binding={**base,'kind':'IAM_USER','principalId':uid}
  elif arn.startswith(prefix+'sts::'+c['account']+':federated-user/'):
   name=arn.split(':federated-user/',1)[1];require(re.fullmatch(r'[A-Za-z0-9_+=,.@-]{2,32}',name)is not None and uid==c['account']+':'+name,'Unrecognized federated-user identity');binding={**base,'kind':'FEDERATED_USER','principalId':uid,'principalArn':arn}
  else:raise ValueError('Unsupported caller kind: use a documented assumed role, IAM user or exact federated user; root/unknown shapes are not guessed')
  return {'binding':binding,'arn':arn,'userId':uid}
 def tasks(self):
  rows=self.call('sqs','list_message_move_tasks',SourceArn=self.c['sourceArn'],MaxResults=10).get('Results');require(isinstance(rows,list)and len(rows)<=10 and all(isinstance(x,dict)and x.get('Status')in('RUNNING','COMPLETED','CANCELLING','CANCELLED','FAILED')and x.get('SourceArn')==self.c['sourceArn']for x in rows));return rows
 def preflight(self,allow_active=False):
  c=self.c;actor=self.caller();queues={};urls={};keys={}
  for side,field in(('source','sourceArn'),('destination','destinationArn')):
   name=c[field].rsplit(':',1)[1];url=self.call('sqs','get_queue_url',QueueName=name,QueueOwnerAWSAccountId=c['account']).get('QueueUrl');require(url==self.urls['sqs']+'/'+c['account']+'/'+name,'Unexpected queue URL');urls[side]=url;a=self.call('sqs','get_queue_attributes',QueueUrl=url,AttributeNames=ATTRS).get('Attributes');require(isinstance(a,dict)and all(isinstance(k,str)and isinstance(v,str)for k,v in a.items()));require(a.get('QueueArn')==c[field]and a.get('FifoQueue','false')in('true','false')and(a.get('FifoQueue','false')=='true')==c['fifo'],'Queue identity/type differs');mode=c['encryption'][side]['mode'];require((mode=='sqs'and a.get('SqsManagedSseEnabled')=='true'and not a.get('KmsMasterKeyId'))or(mode=='kms'and bool(a.get('KmsMasterKeyId'))and a.get('SqsManagedSseEnabled','false')in('false','')),'Queue encryption differs');queues[side]=a
  def describe(ref,arn):
   k=self.call('kms','describe_key',KeyId=ref).get('KeyMetadata');require(isinstance(k,dict)and k.get('Arn')==arn and k.get('AWSAccountId')==c['account']and k.get('Enabled')is True and k.get('KeyState')=='Enabled'and k.get('KeyUsage')=='ENCRYPT_DECRYPT'and k.get('KeySpec')=='SYMMETRIC_DEFAULT','KMS identity/state differs');return {name:k.get(name)for name in('Arn','AWSAccountId','Enabled','KeyState','KeyUsage','KeySpec','KeyManager')}
  refs=[]
  for side in('source','destination'):
   if c['encryption'][side]['mode']=='kms':refs.append((queues[side]['KmsMasterKeyId'],c['encryption'][side]['keyArn']))
  refs.extend((arn,arn)for arn in c['historicalKeyArns'])
  for ref,arn in refs:keys[arn]=describe(ref,arn)
  associated=self.call('sqs','list_dead_letter_source_queues',QueueUrl=urls['source'],MaxResults=1).get('queueUrls');require(isinstance(associated,list)and len(associated)==1 and isinstance(associated[0],str)and associated[0].startswith(self.urls['sqs']+'/'+c['account']+'/')and re.fullmatch(r'[A-Za-z0-9_-]+(?:\.fifo)?',associated[0].rsplit('/',1)[1])is not None,'No bounded current SQS source association established')
  history=self.tasks();require(allow_active or all(x.get('Status')not in('RUNNING','CANCELLING')for x in history),'An active move task already exists')
  for side in('source','destination'):require(self.call('sqs','get_queue_attributes',QueueUrl=urls[side],AttributeNames=ATTRS).get('Attributes')==queues[side],'Observed queue drift')
  for ref,arn in refs:require(describe(ref,arn)==keys[arn],'Observed key drift')
  after=self.caller();require(after['binding']==actor['binding'],'Observed caller principal drift');return {'callingPrincipalBinding':actor['binding'],'callingPrincipalArn':actor['arn'],'callingPrincipalUserId':actor['userId'],'callerObservations':[actor,after],'queues':queues,'keyMetadata':keys,'currentSqsAssociation':associated,'taskHistory':history,'endpoints':self.urls,'effectiveIamVerified':False,'historicalKeyCoverageVerified':False,'authorizationGranted':False}
def stable(metadata):return {k:metadata[k]for k in('callingPrincipalBinding','queues','keyMetadata','endpoints')}
def bound(c,raw):return {'v':1,'operationId':c['operationId'],'configSha256':hashlib.sha256(raw).hexdigest(),'account':c['account'],'region':c['region'],'partition':c['partition'],'sourceArn':c['sourceArn'],'destinationArn':c['destinationArn'],'velocity':c['velocity']}
def match(record,binding):require(isinstance(record,dict)and all(record.get(k)==v for k,v in binding.items()),'Journal/config identity mismatch')
def run(action,raw,metadata_approved,journal,execute=False,session_factory=None,clock=time.monotonic):
 c=load(raw);require(metadata_approved is True,'Explicit metadata-read flag required');require(action in('preflight','start','status','cancel'));require(action not in('start','cancel')or execute is True,'Explicit runtime message mutation flag required');binding=bound(c,raw)
 if action=='start':
  require(not journal.exists('INTENT'),'Operation intent already exists: never automatically retry/adopt');prior=journal.read('PREFLIGHT');match(prior,binding);observed=datetime.datetime.fromisoformat(prior['observedAt']);require(observed.tzinfo is not None and 0<=(now()-observed).total_seconds()<=900,'Fresh reviewed preflight required')
 elif action in('status','cancel'):
  intent=journal.read('INTENT');match(intent,binding)
  if action=='cancel':require(not journal.exists('CANCEL_INTENT'),'Cancel already attempted; reconcile without automatic retry')
 api=Apis(c,session_factory,clock)
 try:
  if action in('preflight','start'):
   metadata=api.preflight()
   if action=='preflight':result={**binding,'observedAt':stamp(),'metadata':metadata,'bodyTransferDeclaredOnly':True};journal.write('PREFLIGHT',result);return result
   require(stable(metadata)==stable(prior['metadata']),'Reviewed queue/key/caller metadata changed');intent={**binding,'attempt':1,'requestedAt':stamp(),'metadataSha256':hashlib.sha256(encoded(stable(metadata))).hexdigest(),'callingPrincipalBinding':metadata['callingPrincipalBinding'],'callingPrincipalArn':metadata['callingPrincipalArn'],'callingPrincipalUserId':metadata['callingPrincipalUserId'],'callerObservations':metadata['callerObservations'],'state':'INTENT_DURABLE_BEFORE_SINGLE_START'};journal.write('INTENT',intent)
   try:
    response=api.call('sqs','start_message_move_task',SourceArn=c['sourceArn'],DestinationArn=c['destinationArn'],MaxNumberOfMessagesPerSecond=c['velocity']);handle=response.get('TaskHandle');require(text(handle,8192),'Missing/invalid accepted task handle');result={**binding,'TaskHandle':handle,'state':'START_REQUEST_ACCEPTED_NOT_COMPLETION','observedAt':stamp(),'callingPrincipalBinding':metadata['callingPrincipalBinding'],'callingPrincipalArn':metadata['callingPrincipalArn'],'callingPrincipalUserId':metadata['callingPrincipalUserId'],'callerObservations':metadata['callerObservations']};journal.write('START_RESPONSE',result);return result
   except BaseException:
    try:journal.write('START_UNKNOWN',{**binding,'state':'UNKNOWN_NEEDS_OWNER_RECONCILIATION_NO_RETRY','observedAt':stamp()})
    except BaseException:pass
    raise
  if action=='cancel':
   metadata=api.preflight(True);actor=metadata['callingPrincipalBinding'];observations=metadata['callerObservations'];rows=metadata['taskHistory'];require(hashlib.sha256(encoded(stable(metadata))).hexdigest()==intent['metadataSha256'],'Current queue/key/caller context differs from start intent')
  else:before=api.caller();rows=api.tasks();after=api.caller();require(before['binding']==after['binding'],'Observed caller principal drift');actor=before['binding'];observations=[before,after]
  start=journal.read('START_RESPONSE')if journal.exists('START_RESPONSE')else None
  if start:match(start,binding);require(start.get('callingPrincipalBinding')==actor,'Current immutable caller principal differs from recorded start')
  matches=[r for r in rows if start and r.get('TaskHandle')==start.get('TaskHandle')];require(len(matches)<=1,'Ambiguous task handle')
  exact_running=bool(matches and matches[0].get('Status')=='RUNNING'and matches[0].get('SourceArn')==c['sourceArn']and matches[0].get('DestinationArn')==c['destinationArn']and matches[0].get('MaxNumberOfMessagesPerSecond')==c['velocity'])
  if action=='status':result={**binding,'observedAt':stamp(),'callingPrincipalBinding':actor,'callerObservations':observations,'state':'EXACT_HANDLE_RUNNING'if exact_running else'UNOBSERVED_NOT_CORRELATED','taskHistory':rows,'historyLimit':10,'terminalHandleAvailable':False,'completionVerified':False};journal.write('STATUS_'+uuid.uuid4().hex.upper(),result);return result
  require(exact_running,'Cancel requires exact known RUNNING handle/source/destination/velocity; missing or terminal history is not proof');journal.write('CANCEL_INTENT',{**binding,'TaskHandle':start['TaskHandle'],'requestedAt':stamp(),'callingPrincipalBinding':actor,'callerObservations':observations,'state':'CANCEL_INTENT_DURABLE_BEFORE_SINGLE_CALL'})
  try:response=api.call('sqs','cancel_message_move_task',TaskHandle=start['TaskHandle']);result={**binding,'observedAt':stamp(),'callingPrincipalBinding':actor,'callerObservations':observations,'state':'CANCEL_REQUEST_ACCEPTED_NOT_ROLLBACK_OR_TERMINAL_PROOF','response':response,'rollbackPerformed':False};journal.write('CANCEL_RESPONSE',result);return result
  except BaseException:
   try:journal.write('CANCEL_UNKNOWN',{**binding,'state':'UNKNOWN_CANCEL_OUTCOME_NO_AUTORETRY','observedAt':stamp()})
   except BaseException:pass
   raise
 finally:api.close()
def main():
 p=argparse.ArgumentParser();p.add_argument('action',nargs='?',choices=['preflight','start','status','cancel']);p.add_argument('--config');p.add_argument('--directory');p.add_argument('--approve-metadata-read',action='store_true');p.add_argument('--execute-redrive',action='store_true');p.add_argument('--execute-cancel',action='store_true');p.add_argument('--prepare-output-directory');a=p.parse_args()
 try:
  if a.prepare_output_directory:
   require(not a.action and not a.config and not a.directory and not a.execute_redrive and not a.execute_cancel)
   if os.name=='nt':windows_receiver().prepare_directory(a.prepare_output_directory)
   else:
    path=Path(a.prepare_output_directory);require(path.is_absolute()and not path.exists()and path.parent.is_dir());os.mkdir(path,0o700);private_directory(path)
   print('New protected local directory prepared; no credentials or AWS operations.');return 0
  require(a.action is not None and a.config and a.directory);require(not a.execute_redrive or a.action=='start');require(not a.execute_cancel or a.action=='cancel');raw=Path(a.config).open('rb').read(65537);c=load(raw);require(a.approve_metadata_read and(a.action not in('start','cancel')or(a.execute_redrive if a.action=='start'else a.execute_cancel)),'Required explicit runtime flag absent');journal=Journal(a.directory,c['operationId']);run(a.action,raw,True,journal,a.execute_redrive if a.action=='start'else a.execute_cancel);print('Protected operation evidence saved. Inspect it; accepted request is not completion, authorization or rollback.');return 0
 except BaseException:print('Redrive command failed or outcome is unknown. Preserve private journal and reconcile with the owner/provider audit; never automatically retry a start or cancel. No message/handle/config data is logged.',file=sys.stderr);return 1
if __name__=='__main__':sys.exit(main())
`;
