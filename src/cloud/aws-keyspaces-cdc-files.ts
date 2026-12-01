export const keyspacesCdcGuide=`# First CDC stream on an existing Keyspaces table

1. Confirm the exact account, region, existing SINGLE_REGION keyspace/table, change owner and existing IaC manager. This lane enables a FIRST stream only; it rejects any prior CDC metadata or stream ARN. Re-enabling, changing an immutable view, disabling streams, new tables and multi-region tables require separate procedures. Existing table creation forms remain available. Terraform here checks identity only; it does not import/manage the table or run Python.
2. Review civilian/DoD/State handling/classification, DT product approval/exception, SSP/ATO, CDM/DoDIN applicability, actual cryptographic boundary and permitted destinations with responsible owners. Four US commercial standard HTTPS regions are qualified locally; no FIPS/GovCloud/classified authorization is implied. Primary keys may contain sensitive data; row images duplicate more content. Approve source/stream/consumer/output retention and access before enabling. This tool reads table/schema/comment/key metadata transiently and retains selected table settings, never table rows. Metadata can itself be sensitive.
3. With approved Python/current boto3 and an existing role, review sts:GetCallerIdentity, Keyspaces GetKeyspace/GetTable read access and cassandra:Alter for the exact table. CDC may automatically create AWSServiceRoleForAmazonKeyspacesCDC to publish CloudWatch metrics; separately approve narrowly scoped iam:CreateServiceLinkedRole with iam:AWSServiceName cassandra-streams.amazonaws.com when needed. No IAM policy is attached here. Consumer GetStream/GetShardIterator/GetRecords, KCL DynamoDB lease tables and CloudWatch policies are separate.
4. Run python CDC.py --capture-baseline approved-baseline.json. Review the exclusively created config-hash-bound table settings with the owner. A snapshot is not a signed approval or atomic lock. Coordinate a change window; freeze other table changes. Baseline records exact creation identity, schema, encryption, capacity, recovery, TTL, timestamps and warm throughput where returned. It excludes comment text from retained output. It cannot prove effective IAM/KMS/network controls, backups, row integrity or external autoscaling policies.
5. Run python CDC.py --enable --baseline approved-baseline.json --confirm-account YOUR_ACCOUNT --output fresh-change-directory. It rechecks caller, single-region keyspace, ACTIVE exact table and unchanged baseline, reserves a fresh directory and writes INTENT.json before ONE UpdateTable containing only cdcSpecification status=ENABLED, the selected viewType and propagateTags=NONE. No source tags or row payloads are copied by this client. The view cannot be changed for that stream. No capacity, encryption, TTL, PITR, timestamps or schema update is submitted.
6. Automatic retries are disabled. A timeout, failed receipt or missing response can still mean the stream was enabled. Do not rerun automatically: reconcile INTENT and actual state. ACCEPTED.json means only the service returned the exact table ARN, not readiness. Run python CDC.py --status --baseline approved-baseline.json independently until table ACTIVE and CDC ENABLED with an exact table-scoped stream ARN. PENDING is not successful readiness. Any observed protected-setting drift fails. Reads and write are not atomic; independent post-change review remains required.
7. Deploy and test an approved consumer separately against the regional cassandra-streams.REGION.api.aws endpoint (table control uses cassandra.REGION.amazonaws.com). Monitor lag, shard handling, checkpoints, replay, duplicate/idempotent processing, errors and end-to-end record counts. CDC retains changes for up to24hours; it is not an initial full-table snapshot, historical backup or complete migration. Reconcile initial extraction and CDC overlap before cutover. This client never reads records, creates a consumer or claims replication success.
8. Price CDC capture/read units, actual record sizes/volume and view, KCL/compute, DynamoDB leases, metrics, storage/egress and overlap with current regional rates/quotes. No invented unit costs or automatic savings. Reconcile the existing IaC source so later applies do not undo this change. Rollback requires an owner-approved disable/consumer drain/retention procedure; disabling loses future capture and is not automatic rollback. This export performs no disable/delete or deployment.

References verified November29,2026:
- https://docs.aws.amazon.com/keyspaces/latest/devguide/keyspaces-enable-cdc-alter-table.html
- https://docs.aws.amazon.com/keyspaces/latest/APIReference/API_UpdateTable.html
- https://docs.aws.amazon.com/keyspaces/latest/APIReference/API_CdcSpecification.html
- https://docs.aws.amazon.com/keyspaces/latest/devguide/configure-cdc-permissions.html
- https://docs.aws.amazon.com/keyspaces/latest/devguide/CDC_access-endpoints.html
- https://docs.aws.amazon.com/general/latest/gr/keyspaces.html
`;
export const keyspacesCdcProgram=String.raw`import argparse, datetime, hashlib, json, re
from pathlib import Path
import boto3
from botocore.config import Config

def encoded(value):
    return json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False, default=lambda v:v.isoformat() if isinstance(v,datetime.datetime) else (_ for _ in ()).throw(ValueError('Unsupported metadata value'))).encode('utf-8')

def pairs(items):
    result={}
    for key,value in items:
        if key in result: raise ValueError('Duplicate JSON key')
        result[key]=value
    return result

def load(path):
    raw=Path(path).read_bytes()
    if len(raw)>1048576: raise ValueError('Metadata file exceeds 1MiB limit')
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))

def validate(c):
    if not isinstance(c,dict) or c.get('approved') is not True: raise ValueError('Owner approval required')
    if c.get('region') not in ('us-east-1','us-east-2','us-west-1','us-west-2'): raise ValueError('Unqualified region')
    if not re.fullmatch(r'[0-9]{12}',c.get('account','')): raise ValueError('Invalid account')
    for key in ('keyspace','table'):
        if not re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9_]{0,47}',c.get(key,'')) or c[key].lower().startswith('system'): raise ValueError('Invalid table identity')
    if c.get('view') not in ('KEYS_ONLY','NEW_IMAGE','OLD_IMAGE','NEW_AND_OLD_IMAGES'): raise ValueError('Invalid stream view')
    return 'arn:aws:cassandra:'+c['region']+':'+c['account']+':/keyspace/'+c['keyspace']+'/table/'+c['table']

def clients(c,session=None):
    validate(c);session=session or boto3.Session(region_name=c['region'])
    cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return session.client('sts',config=cfg,endpoint_url='https://sts.'+c['region']+'.amazonaws.com'),session.client('keyspaces',config=cfg,endpoint_url='https://cassandra.'+c['region']+'.amazonaws.com')

def inspect(c,sts,api,first):
    arn=validate(c);identity=sts.get_caller_identity()
    if identity.get('Account')!=c['account'] or not identity.get('Arn','').startswith('arn:aws:'): raise ValueError('Unexpected caller account/partition')
    ks=api.get_keyspace(keyspaceName=c['keyspace'])
    if ks.get('keyspaceName')!=c['keyspace'] or ks.get('resourceArn')!=arn.split('/table/')[0]+'/' or ks.get('replicationStrategy')!='SINGLE_REGION' or ks.get('replicationRegions') or ks.get('replicationGroupStatuses'): raise ValueError('Exact single-region keyspace required')
    table=api.get_table(keyspaceName=c['keyspace'],tableName=c['table'])
    if table.get('resourceArn')!=arn or table.get('keyspaceName')!=c['keyspace'] or table.get('tableName')!=c['table']: raise ValueError('Unexpected table identity')
    if table.get('status') not in ('ACTIVE','UPDATING') or (first and table.get('status')!='ACTIVE'): raise ValueError('Unexpected table state')
    if table.get('replicaSpecifications'): raise ValueError('Replication metadata requires separate qualification')
    if first and (table.get('cdcSpecification') or table.get('latestStreamArn')): raise ValueError('First-stream workflow rejects prior CDC configuration')
    if not table.get('creationTimestamp') or not table.get('schemaDefinition') or not table.get('capacitySpecification') or not table.get('encryptionSpecification'): raise ValueError('Incomplete baseline metadata')
    fields=('resourceArn','creationTimestamp','schemaDefinition','capacitySpecification','encryptionSpecification','pointInTimeRecovery','ttl','defaultTimeToLive','clientSideTimestamps','warmThroughputSpecification')
    protected={key:table[key] for key in fields if key in table}
    for key in ('capacitySpecification','pointInTimeRecovery'):
        if key in protected: protected[key]={name:value for name,value in protected[key].items() if name not in ('lastUpdateToPayPerRequestTimestamp','earliestRestorableTimestamp')}
    return json.loads(encoded(protected)),table

def write(path,value):
    with Path(path).open('xb') as target: target.write(encoded(value)+b'\n')

def baseline(c,path,current):
    saved=load(path)
    if saved.get('configSha256')!=hashlib.sha256(encoded(c)).hexdigest() or saved.get('settings')!=current: raise ValueError('Baseline/configuration drift; review before any further action')

def run(c,args,sts,api):
    validate(c)
    if args.enable and args.confirm_account!=c['account']: raise ValueError('Exact account confirmation required')
    settings,table=inspect(c,sts,api,not args.status)
    if args.capture_baseline:
        write(args.capture_baseline,{'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'settings':settings})
        return {'state':'BASELINE_CAPTURED','rowDataRead':False}
    if not args.baseline: raise ValueError('Reviewed baseline required')
    baseline(c,args.baseline,settings)
    if args.status:
        cdc=table.get('cdcSpecification',{});state=cdc.get('status');stream=table.get('latestStreamArn')
        if state not in ('ENABLED','ENABLING') or cdc.get('viewType')!=c['view']: raise ValueError('Unexpected CDC status/view; reconcile with owner')
        if stream is not None and (not isinstance(stream,str) or not re.fullmatch(re.escape(validate(c))+'/stream/[A-Za-z0-9_.:+-]+',stream)): raise ValueError('Unexpected stream ARN')
        ready=state=='ENABLED' and table['status']=='ACTIVE' and bool(stream)
        return {'state':'TABLE_CDC_ENABLED' if ready else 'PENDING','streamArn':stream,'consumerVerified':False,'protectedSettingsMatch':True}
    if not args.enable or not args.output: raise ValueError('Explicit enable and fresh output directory required')
    out=Path(args.output);out.mkdir(parents=False,exist_ok=False)
    request={'keyspaceName':c['keyspace'],'tableName':c['table'],'cdcSpecification':{'status':'ENABLED','viewType':c['view'],'propagateTags':'NONE'}}
    write(out/'INTENT.json',{'request':request,'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'baselineSha256':hashlib.sha256(encoded(settings)).hexdigest()})
    try: response=api.update_table(**request)
    except Exception: raise RuntimeError('CDC update outcome uncertain; inspect recorded intent and actual table before any retry') from None
    if response.get('resourceArn')!=validate(c): raise ValueError('Unexpected update receipt; reconcile intent and actual state')
    write(out/'ACCEPTED.json',{'tableArn':response['resourceArn'],'state':'ACCEPTED_NOT_VERIFIED'})
    return {'state':'ACCEPTED_NOT_VERIFIED','consumerVerified':False}

def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--capture-baseline');mode.add_argument('--enable',action='store_true');mode.add_argument('--status',action='store_true')
    parser.add_argument('--baseline');parser.add_argument('--confirm-account');parser.add_argument('--output');args=parser.parse_args()
    c=load(Path(__file__).resolve().parent/'CDC-CONFIG.json');sts,api=clients(c)
    print(json.dumps(run(c,args,sts,api),sort_keys=True))

if __name__=='__main__': main()
`;
