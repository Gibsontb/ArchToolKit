import{metadataAuthorizationGuide,metadataAuthorizationPython}from'./aws-metadata-authorization.ts';import{metadataJsonPython}from'./aws-metadata-reader-python.ts';
export const sqsExistingDlqGuide=`# Link a new or managed SQS source to an existing DLQ

This guided mode creates/updates the selected source queue and its redrive policy. It never imports, adopts, resizes, deletes or overwrites the existing DLQ or its policies. If the source already has producers/consumers, changing redrive can redirect real failed messages after apply. Review the actual payload receiving boundary and pause/cutover/rollback with owners first. No message operation runs during generation or preflight.

${metadataAuthorizationGuide}

## Before planning
1. This bounded mode supports same-account, same-region, same standard/FIFO-type encrypted DLQs in us-east-1, us-west-2, eu-west-1 and us-gov-west-1. Other regions/cross-account DLQs/keys and unencrypted targets remain separate work; existing new/none choices retain their behavior. The name is normalized exactly as the source queue choice. Pick a distinct existing DLQ ARN and exact expected source/caller account. Source KMS aliases/IDs need an expected canonical key ARN; existing mode pins that verified ARN to avoid later alias retargeting. Review the resulting Terraform plan.
2. Record the actual message-body/attribute receiving, IAM/KMS/prerequisite and rollback decision reference. The separate authority JSON covers the read/retention of queue/key/policy metadata, not blanket approval to transfer messages. Caller credentials need sts:GetCallerIdentity, sqs:GetQueueUrl/GetQueueAttributes for the existing DLQ, and kms:DescribeKey for selected keys. Deployment/producer/consumer/DLQ/redrive permissions, queue/key resource policies, SCP/session restrictions, encryption and application compatibility require independent owner review. A successful metadata read does not simulate or prove those effective permissions.
3. In the approved Python environment install reviewed requirements and run python PREFLIGHT-EXISTING-DLQ.py --config EXISTING-DLQ-CONFIG.json --approve-metadata-read --output . (the current directory). The output parent must already exist; the generated EXISTING-DLQ-PREFLIGHT.auto.tfvars.json and DLQ-METADATA.json/MD must not exist and are never overwritten. Move earlier receipts only under the owner retention process, then rerun. Files request POSIX0600; verify actual Windows ACL/encryption/backups/retention. No credentials go into the form/config/CLI arguments.
4. The reader pins exact STS/SQS/KMS endpoints, SigV4 region, TLS and one-attempt timeouts; configured endpoint overrides are ignored. It verifies caller account/partition, GetQueueUrl owner and canonical URL, actual QueueArn/type/retention/encryption, canonical enabled symmetric keys and RedriveAllowPolicy permitting the exact source ARN. denyAll or a missing source in byQueue fails; update the allow policy separately with its owner rather than silently taking it over. Same-account allowAll is the documented default when absent. The existing queue policy is retained as protected metadata, not interpreted as full IAM proof.
5. Retention below the source fails; equal retention is reported with no extra margin, and AWS recommends a longer DLQ retention wherever available. Reported DLQ maximum-message size is retained with any smaller-size warning for owner compatibility review, not an invented guaranteed internal-transfer size limit. Metadata/key reads repeat and observed drift fails; they are not an atomic snapshot or delivery test. No send/receive/delete/purge/redrive API is called. A60second elapsed budget surrounds bounded calls; it is not a hard process kill deadline.
6. Only after all checks pass does the reader write a fresh15minute receipt bound to the exact config-file bytes, source/DLQ identity and observed metadata. Keep the auto.tfvars JSON beside this standalone root. Generic child-module stacks require explicit receipt-variable threading and are not qualified by this standalone workflow. The Terraform provider is restricted to the account/endpoints; the actual6.74 datasource exposes only name/ARN/URL, so no imaginary retention/encryption attributes are used. Its identity and the fresh receipt are required preconditions on the source queue. terraform validate checks schema without running preflight; terraform plan fails when the receipt is absent, stale or mismatched. The receipt is local workflow evidence, not a signed AWS attestation, independent authorization or protection against deliberate file/code tampering. Re-run preflight and review close to apply; later service drift remains possible.
7. Run terraform init, terraform validate and terraform plan -out=service.tfplan. Inspect exact source redrive linkage, account, existing DLQ identity and KMS canonicalization, replacements and current permissions. After separate owner approval apply only that reviewed plan. A saved plan can age past a receipt; rerun preflight and create/review a new plan before execution rather than claiming a saved plan performs fresh live checks. Verify actual source attributes and a separately authorized bounded non-sensitive canary with the application owner. No preflight proves data-plane delivery, idempotency or recovery.

GovCloud west metadata endpoints are the published service endpoints verified by the cached SDK model (STS/SQS standard hostname, KMS -fips hostname). Commercial profiles use standard regional endpoints. These URL choices do not validate operator crypto modules, FIPS/CMVP, classification, architecture/APL, ATO or permissions. Only declared UNCLASSIFIED/CUI metadata handling is represented; no classified processing path is offered. Source payload/attribute/DLQ/log/key privacy/residency/retention decisions and civilian/DoD/State requirements remain separately authorized.

No source message clients/fair-queue/batching/redrive runner, message migration, drain/cutover or rollback automation is added here. Retention expiration/deletion can lose messages permanently; a DLQ is not a backup. Price actual request/payload/retry/polling/DLQ/KMS/transfer/consumer usage from evidenced rates; no rates or savings are invented. Protect receipt/config/policy metadata and state/plan artifacts under the owner decision.

https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_GetQueueAttributes.html
https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_GetQueueUrl.html
https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html
https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/sqs_queue
`;
export const sqsExistingDlqProgram=String.raw`import argparse,datetime,hashlib,json,os,re,time
from pathlib import Path
${metadataAuthorizationPython}
${metadataJsonPython}REGIONS=('us-east-1','us-west-2','eu-west-1','us-gov-west-1')
ATTRS=['QueueArn','FifoQueue','MessageRetentionPeriod','MaximumMessageSize','KmsMasterKeyId','SqsManagedSseEnabled','RedriveAllowPolicy','Policy','CreatedTimestamp','LastModifiedTimestamp']
def endpoints(region):return {'sts':'https://sts.'+region+'.amazonaws.com','sqs':'https://sqs.'+region+'.amazonaws.com','kms':'https://kms'+('-fips' if region=='us-gov-west-1' else '')+'.'+region+'.amazonaws.com'}
def validate(c):
    if not isinstance(c,dict) or c.get('region') not in REGIONS:raise ValueError('Unsupported existing-DLQ region')
    keys={'v','region','account','partition','dlqArn','dlqName','sourceName','sourceArn','fifo','sourceRetention','sourceMaxMessageBytes','dlqEncryption','sourceEncryption','prerequisitesReference','authorization'}|({'dlqKmsArn'} if c.get('dlqEncryption')=='kms' else set())|({'sourceKmsRef','sourceKmsArn'} if c.get('sourceEncryption')=='kms' else set())
    part='aws-us-gov' if c['region']=='us-gov-west-1' else 'aws'
    if set(c)!=keys or type(c.get('v')) is not int or c['v']!=1 or c.get('partition')!=part or not isinstance(c.get('account'),str) or re.fullmatch(r'[0-9]{12}',c['account']) is None or type(c.get('fifo')) is not bool:raise ValueError('Invalid exact existing-DLQ configuration')
    for k in ('dlqName','sourceName'):
        if not isinstance(c.get(k),str) or not 1<=len(c[k])<=80 or re.fullmatch(r'[A-Za-z0-9_-]+(?:\.fifo)?',c[k]) is None or c[k].endswith('.fifo')!=c['fifo']:raise ValueError('Invalid same-type queue names')
    for k,name in [('dlqArn','dlqName'),('sourceArn','sourceName')]:
        if c.get(k)!='arn:'+part+':sqs:'+c['region']+':'+c['account']+':'+c[name]:raise ValueError('Queue account/region/identity mismatch')
    if c['dlqArn']==c['sourceArn']:raise ValueError('Source cannot be its own DLQ')
    for k,minimum,maximum in [('sourceRetention',60,1209600),('sourceMaxMessageBytes',1024,1048576)]:
        if type(c.get(k)) is not int or not minimum<=c[k]<=maximum:raise ValueError('Invalid source processing size/retention')
    if c.get('sourceEncryption') not in ('sqs','kms') or c.get('dlqEncryption') not in ('sqs','kms'):raise ValueError('Use an explicitly encrypted source and DLQ')
    def keyarn(v):return isinstance(v,str) and re.fullmatch(r'arn:'+part+':kms:'+c['region']+':'+c['account']+r':key/(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|mrk-[0-9a-f]{32})',v) is not None
    for k in ('dlqKmsArn','sourceKmsArn'):
        if k in c and not keyarn(c[k]):raise ValueError('Expected exact same-account regional key ARN')
    if c['sourceEncryption']=='kms' and (not isinstance(c.get('sourceKmsRef'),str) or not 1<=len(c['sourceKmsRef'])<=2048 or re.search(r'[\x00-\x20\x7f]',c['sourceKmsRef'])):raise ValueError('Invalid source key reference')
    if not isinstance(c.get('prerequisitesReference'),str) or not 1<=len(c['prerequisitesReference'])<=512 or re.search(r'[\x00-\x1f\x7f]',c['prerequisitesReference']):raise ValueError('Record the actual payload/IAM/KMS/rollback prerequisite decision')
    validate_authorization(c['authorization'],'sqs-existing-dlq',c['account'],c['region']);return dict(c)
def load(raw):
    if not isinstance(raw,(bytes,bytearray)) or len(raw)>65536:raise ValueError('Use the bounded exact config-file bytes')
    return validate(json.loads(raw,object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite configuration'))))
def collect(raw,approved,session_factory=None,clock=time.monotonic):
    c=load(raw)
    if approved is not True:raise ValueError('Explicit metadata read approval required')
    import boto3
    from botocore.config import Config
    started=clock();clients=[];urls=endpoints(c['region']);settings=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'});session=(session_factory or boto3.Session)()
    def budget():
        if clock()-started>60:raise ValueError('Preflight time budget exceeded')
    def call(fn,**params):
        budget();r=fn(**params);budget()
        if not isinstance(r,dict) or len(encoded(r))>8388608:raise ValueError('Malformed or oversized metadata response')
        return r
    def client(name):
        api=session.client(name,region_name=c['region'],endpoint_url=urls[name],config=settings);clients.append(api);return api
    def caller(sts):
        r=call(sts.get_caller_identity)
        if r.get('Account')!=c['account'] or not isinstance(r.get('Arn'),str) or re.fullmatch(r'arn:'+c['partition']+r':(?:iam|sts)::'+c['account']+r':[^\s]+',r['Arn']) is None:raise ValueError('Unexpected caller account/partition')
        return r['Arn']
    try:
        sts=client('sts');before=caller(sts);sqs=client('sqs');reply=call(sqs.get_queue_url,QueueName=c['dlqName'],QueueOwnerAWSAccountId=c['account']);url=reply.get('QueueUrl');expected=urls['sqs']+'/'+c['account']+'/'+c['dlqName']
        if url!=expected:raise ValueError('Returned queue URL is not the exact expected regional/account identity')
        def attributes():
            a=call(sqs.get_queue_attributes,QueueUrl=url,AttributeNames=ATTRS).get('Attributes')
            if not isinstance(a,dict) or any(not isinstance(k,str) or not isinstance(v,str) for k,v in a.items()):raise ValueError('Malformed queue attributes')
            return a
        attrs=attributes()
        if attrs.get('QueueArn')!=c['dlqArn'] or (attrs.get('FifoQueue','false')=='true')!=c['fifo'] or attrs.get('FifoQueue','false') not in ('true','false'):raise ValueError('Actual queue ARN/type differs')
        def integer(key,minimum,maximum):
            v=attrs.get(key)
            if not isinstance(v,str) or re.fullmatch(r'[0-9]+',v) is None or not minimum<=int(v)<=maximum:raise ValueError('Invalid reported queue size/retention')
            return int(v)
        retention=integer('MessageRetentionPeriod',60,1209600);size=integer('MaximumMessageSize',1024,1048576)
        if retention<c['sourceRetention']:raise ValueError('DLQ retention is shorter than source retention')
        keyref=attrs.get('KmsMasterKeyId','');sse=attrs.get('SqsManagedSseEnabled','false')
        if c['dlqEncryption']=='sqs' and (sse!='true' or keyref):raise ValueError('Expected SQS-managed DLQ encryption differs')
        if c['dlqEncryption']=='kms' and (not keyref or sse not in ('false','')):raise ValueError('Expected KMS DLQ encryption differs')
        allow=attrs.get('RedriveAllowPolicy','');allow=json.loads(allow,object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite policy'))) if allow else {'redrivePermission':'allowAll'}
        if not isinstance(allow,dict) or allow.get('redrivePermission') not in ('allowAll','byQueue') or allow.get('redrivePermission')=='byQueue' and (not isinstance(allow.get('sourceQueueArns'),list) or not 1<=len(allow['sourceQueueArns'])<=10 or c['sourceArn'] not in allow['sourceQueueArns']):raise ValueError('DLQ redrive allow policy does not permit the exact source; owner must update it separately')
        keys={};kms=client('kms') if c['sourceEncryption']=='kms' or c['dlqEncryption']=='kms' else None
        def describe(reference,expected_arn):
            k=call(kms.describe_key,KeyId=reference).get('KeyMetadata')
            if not isinstance(k,dict) or k.get('Arn')!=expected_arn or k.get('AWSAccountId')!=c['account'] or k.get('Enabled') is not True or k.get('KeyState')!='Enabled' or k.get('KeyUsage')!='ENCRYPT_DECRYPT' or k.get('KeySpec')!='SYMMETRIC_DEFAULT':raise ValueError('Actual KMS key identity/state/usage differs')
            return {name:k.get(name) for name in ('Arn','KeyId','AWSAccountId','Enabled','KeyState','KeyUsage','KeySpec','KeyManager')}
        if c['sourceEncryption']=='kms':keys['source']=describe(c['sourceKmsRef'],c['sourceKmsArn'])
        if c['dlqEncryption']=='kms':keys['dlq']=describe(keyref,c['dlqKmsArn'])
        if attributes()!=attrs:raise ValueError('Observed queue attributes changed during preflight')
        if 'source' in keys and describe(c['sourceKmsRef'],c['sourceKmsArn'])!=keys['source']:raise ValueError('Observed source key changed')
        if 'dlq' in keys and describe(keyref,c['dlqKmsArn'])!=keys['dlq']:raise ValueError('Observed DLQ key changed')
        if caller(sts)!=before:raise ValueError('Observed caller identity changed')
        now=datetime.datetime.now(datetime.timezone.utc);receipt={'v':1,'metadataChecksPassed':True,'account':c['account'],'region':c['region'],'partition':c['partition'],'sourceArn':c['sourceArn'],'dlqArn':c['dlqArn'],'dlqUrl':url,'dlqFifo':c['fifo'],'dlqRetentionSeconds':retention,'dlqMaximumMessageBytes':size,'dlqEncryption':c['dlqEncryption'],'dlqKmsArn':c.get('dlqKmsArn'),'sourceKmsArn':c.get('sourceKmsArn'),'configSha256':hashlib.sha256(raw).hexdigest(),'observedAt':now.isoformat(),'expiresAt':(now+datetime.timedelta(minutes=15)).isoformat(),'effectiveIamVerified':False,'liveDeliveryVerified':False,'authorizationGranted':False,'prerequisitesReference':c['prerequisitesReference']}
        return {'receipt':receipt,'queueAttributes':attrs,'keyMetadata':keys,'apiEndpoints':urls,'callingPrincipalArn':before,'warnings':(['DLQ retention equals source; no extra retention margin.']if retention==c['sourceRetention']else[])+(['DLQ configured maximum is smaller; owner must review actual service/client path.']if size<c['sourceMaxMessageBytes']else[]),'authorizationEvidence':authorization_evidence(c),'signedAwsAttestation':False,'messageOperations':False,'effectiveIamVerified':False,'liveDeliveryVerified':False}
    finally:
        for api in reversed(clients):api.close()
def output_files(result):
    return {'EXISTING-DLQ-PREFLIGHT.auto.tfvars.json':encoded({'existing_dlq_preflight_receipt':result['receipt']})+b'\n','DLQ-METADATA.json':encoded(result)+b'\n','DLQ-METADATA.md':b'# Existing DLQ metadata preflight\n\nInspect the JSON/receipt and warnings. Effective IAM/KMS grants, payload transfer authorization, delivery, recovery and later drift are not verified. Local receipts are not signed AWS attestations. Generate/review a fresh plan before separate apply. No messages were read or moved.\n'}
def write_outputs(destination,result):
    destination=Path(destination)
    if not destination.is_dir():raise ValueError('Use an approved existing output parent')
    files=output_files(result)
    if any((destination/name).exists() for name in files):raise ValueError('Existing receipt/metadata files are never overwritten')
    made=[]
    try:
        for name,data in files.items():
            fd=os.open(destination/name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|getattr(os,'O_NOFOLLOW',0),0o600);made.append(destination/name)
            with os.fdopen(fd,'wb') as stream:stream.write(data)
    except Exception:
        for file in made:
            try:file.unlink()
            except OSError:pass
        raise
def main():
    p=argparse.ArgumentParser(description='Read existing DLQ metadata only; do not manage it or move messages');p.add_argument('--config',default='EXISTING-DLQ-CONFIG.json');p.add_argument('--approve-metadata-read',action='store_true');p.add_argument('--output',default='.');a=p.parse_args();path=Path(a.config)
    if path.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    raw=path.read_bytes();result=collect(raw,a.approve_metadata_read);write_outputs(a.output,result);print('Saved bounded existing-DLQ metadata and15minute local receipt. No message operation, IAM verification or transfer authorization is inferred.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Existing-DLQ preflight failed. Review exact owner/region/type/retention/encryption/allow policy/key state and decisions; no successful linking receipt is implied.')
`;
