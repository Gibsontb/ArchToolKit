export const gameLiftQueueGuide=`# GameLift Servers placement queue

1. This lane creates one new queue for existing managed EC2 fleets. It creates no fleet, build, IAM policy, SNS subscription, game session, matchmaking request or placement. GameLift Streams is a separate product. Terraform checks account identity only; the pinned provider lacks the location filter, so the reviewed SDK program explicitly sets FilterConfiguration and PriorityConfiguration. Do not replace it with an unfiltered raw queue.
2. Approve actual civilian/DoD/State classification, permitted regions/control metadata, DT/APL/exception/SSP/ATO/CDM/DoDIN applicability, player/event handling, cryptography, recipients and retention with the owners. This recipe qualifies only four commercial US regions, not GovCloud/FIPS/classified handling. A region filter constrains placement locations, not every data/control/notification processing path. No approval is established by passing metadata checks.
3. Prepare 1–5 same-account existing ACTIVE managed EC2 fleets. Their exact home regions become the only allowed queue locations. Multi-location fleets can otherwise place outside their home region; this recipe's filter prevents locations outside that explicit set. It does not prove available capacity, actual server health, reachable ports, build compatibility or cross-region dependencies. Review placement quotas and compute/network costs; Spot interruption and spare capacity remain owner decisions. Fleet ARNs are immutable selections, not aliases.
4. Prepare an existing standard SNS topic in the queue region encrypted with the exact owned enabled single-region customer managed symmetric KMS key ARN. Verify the GameLift service's scoped topic publish and KMS permissions, authorized subscribers and any downstream transfer/logging/retention. Metadata equality does not prove policies, subscriptions, effective permissions or notification delivery. No test message is published. Use the AWS queue notification/SSE instructions; the client reads topic attributes transiently but omits policies and subscriptions from snapshots.
5. Run python QUEUE.py --capture-baseline approved-queue-baseline.json. Review the config-bound selected fleet identity/creation/status/type, topic encryption and key identity snapshot plus intended request. The program checks the caller, reads exact resources through pinned regional endpoints and scans paginated existing queues for name conflicts. This is not an atomic lock or signed approval. Existing owners must coordinate changes; raw fleet names, launch arguments, log paths, topic policies and player data are not retained.
6. Run python QUEUE.py --create --baseline approved-queue-baseline.json --confirm-account YOUR_ACCOUNT --confirm-name YOUR_NEW_QUEUE_NAME --output fresh-queue-directory. The program rechecks metadata/name absence, writes INTENT.json first and makes ONE no-retry CreateGameSessionQueue request. No idempotency token is supported by this API. After any error, interrupted process or missing ACCEPTED.json, reconcile the exact name/intent in the approved console before considering another call. Do not blindly retry or delete a possibly created queue. Terraform does not manage the SDK-created queue; reconcile it with the chosen IaC owner separately without automatic import.
7. ACCEPTED.json verifies exact queue ARN/name/destinations/order/location filter/priority/latency/timeout/SNS metadata. It is not application acceptance. Run python QUEUE.py --verify --receipt fresh-queue-directory/ACCEPTED.json to read the exact queue configuration again; this never submits a placement or reads player records. The single latency policy has no duration, so it remains until timeout, but it only applies when the separate caller supplies player latency measurements. COST or LATENCY first is prioritization, not a lower-price or latency guarantee. Review request latency collection, failure/timeout handling and a separately authorized placement pilot before connecting any application.
8. Use current regional GameLift compute/Spot/OS, network, SNS delivery, KMS, observability and overlap quotes in TCO. There are no fabricated unit rates or promised savings. Record actual build/server health, capacity, network and application checks, event delivery, placement pilot and owner sign-off. Existing active sessions are not migrated, drained or deleted by creating this queue. Rollback, any change of queue destinations, decommissioning and source disposition require their own reviewed procedure; no automatic actions are supplied here.

https://docs.aws.amazon.com/gameliftservers/latest/apireference/API_CreateGameSessionQueue.html
https://docs.aws.amazon.com/gameliftservers/latest/apireference/API_PlayerLatencyPolicy.html
https://docs.aws.amazon.com/gameliftservers/latest/apireference/API_FilterConfiguration.html
https://docs.aws.amazon.com/gameliftservers/latest/developerguide/queue-notification.html
https://docs.aws.amazon.com/general/latest/gr/gamelift.html
`;
export const gameLiftQueueProgram=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config

REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
def encoded(value):
    def date(v):
        if isinstance(v,datetime.datetime) and v.tzinfo is not None:return v.isoformat()
        raise ValueError('Unexpected metadata value')
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False,default=date).encode('utf-8')
def load(path):
    raw=Path(path).read_bytes()
    if len(raw)>1048576:raise ValueError('Metadata exceeds1MiB')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate JSON key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def validate(c):
    if c.get('approved') is not True or c.get('region') not in REGIONS or not re.fullmatch(r'[0-9]{12}',c.get('account','')) or not re.fullmatch(r'[A-Za-z0-9-]{1,128}',c.get('name','')):raise ValueError('Approved qualified owner/region/new queue required')
    fleets=c.get('fleets')
    if not isinstance(fleets,list) or not 1<=len(fleets)<=5 or any(not isinstance(arn,str) for arn in fleets) or len(set(fleets))!=len(fleets):raise ValueError('Use unique fleet ARN list')
    for arn in fleets:
        if not re.fullmatch(r'arn:aws:gamelift:(us-east-[12]|us-west-[12]):'+c['account']+r':fleet/fleet-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',arn):raise ValueError('Exact owned qualified fleet ARN required')
    if type(c.get('timeout')) is not int or c['timeout'] not in (60,120,300,600) or type(c.get('latency')) is not int or c['latency'] not in (50,100,150,200) or c.get('priority') not in ('LATENCY','COST'):raise ValueError('Qualified timeout/latency/priority required')
    if not re.fullmatch(re.escape('arn:aws:sns:'+c['region']+':'+c['account']+':')+r'[A-Za-z0-9_-]{1,256}',c.get('topic','')) or not re.fullmatch(re.escape('arn:aws:kms:'+c['region']+':'+c['account']+':key/')+r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}',c.get('key','')):raise ValueError('Owned regional standard topic and key ARN required')
def request_for(c):
    locations=list(dict.fromkeys(arn.split(':')[3] for arn in c['fleets']));first=c['priority'];order=[first,'COST' if first=='LATENCY' else 'LATENCY','DESTINATION','LOCATION']
    return {'Name':c['name'],'Destinations':[{'DestinationArn':arn} for arn in c['fleets']],'FilterConfiguration':{'AllowedLocations':locations},'PriorityConfiguration':{'PriorityOrder':order,'LocationOrder':locations},'TimeoutInSeconds':c['timeout'],'PlayerLatencyPolicies':[{'MaximumIndividualPlayerLatencyMilliseconds':c['latency']}],'NotificationTarget':c['topic']}
def clients(c,session=None):
    session=session or boto3.Session(region_name=c['region']);cache={}
    def client(service,region):
        cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
        return session.client(service,config=cfg,endpoint_url='https://'+service+'.'+region+'.amazonaws.com')
    for region in set([c['region']]+[arn.split(':')[3] for arn in c['fleets']]):cache[region]=client('gamelift',region)
    return {'sts':client('sts',c['region']),'sns':client('sns',c['region']),'kms':client('kms',c['region']),'game':cache}
def caller(c,api):
    value=api['sts'].get_caller_identity()
    if value.get('Account')!=c['account'] or not value.get('Arn','').startswith('arn:aws:'):raise ValueError('Wrong caller owner/partition')
def absent(c,api):
    token=None;seen=set();count=0
    while True:
        page=api['game'][c['region']].describe_game_session_queues(**({'NextToken':token} if token else {}))
        if 'GameSessionQueues' not in page:raise ValueError('Missing queue-list metadata')
        for queue in page['GameSessionQueues']:
            name=queue.get('Name');arn=queue.get('GameSessionQueueArn');count+=1
            if not isinstance(name,str) or not re.fullmatch(r'[A-Za-z0-9-]{1,128}',name) or arn!='arn:aws:gamelift:'+c['region']+':'+c['account']+':gamesessionqueue/'+name:raise ValueError('Unexpected listed queue owner/identity')
            if name==c['name']:raise ValueError('Queue name already exists; no adoption or overwrite')
            if count>10000:raise ValueError('Queue scan bounded; reconcile with approved console')
        token=page.get('NextToken')
        if not token:return
        if not isinstance(token,str) or token in seen or len(seen)>=1000:raise ValueError('Invalid/repeated/excessive queue pagination')
        seen.add(token)
def inspect(c,api):
    caller(c,api);fleets=[]
    for arn in c['fleets']:
        region=arn.split(':')[3];response=api['game'][region].describe_fleet_attributes(FleetIds=[arn]);items=response.get('FleetAttributes',[])
        if response.get('NextToken') or len(items)!=1:raise ValueError('Ambiguous fleet response')
        f=items[0];created=f.get('CreationTime')
        if f.get('FleetArn')!=arn or f.get('FleetId')!=arn.rsplit('/',1)[1] or f.get('Status')!='ACTIVE' or f.get('ComputeType')!='EC2' or f.get('FleetType') not in ('ON_DEMAND','SPOT') or not isinstance(created,datetime.datetime) or created.tzinfo is None:raise ValueError('Exact owned ACTIVE managed EC2 fleet required')
        fleets.append({key:f.get(key) for key in ('FleetArn','FleetId','CreationTime','Status','ComputeType','FleetType','InstanceType','OperatingSystem')})
    topic=api['sns'].get_topic_attributes(TopicArn=c['topic']).get('Attributes',{})
    if topic.get('TopicArn')!=c['topic'] or topic.get('Owner')!=c['account'] or topic.get('KmsMasterKeyId')!=c['key'] or topic.get('FifoTopic','false')!='false':raise ValueError('Exact owned standard topic with configured customer key required')
    key=api['kms'].describe_key(KeyId=c['key']).get('KeyMetadata',{})
    if key.get('Arn')!=c['key'] or key.get('AWSAccountId')!=c['account'] or key.get('KeyId')!=c['key'].rsplit('/',1)[1] or key.get('Enabled') is not True or key.get('KeyState')!='Enabled' or key.get('KeyManager')!='CUSTOMER' or key.get('KeySpec')!='SYMMETRIC_DEFAULT' or key.get('KeyUsage')!='ENCRYPT_DECRYPT' or key.get('MultiRegion') is True:raise ValueError('Exact enabled owned single-region customer managed symmetric key required')
    absent(c,api)
    return json.loads(encoded({'fleets':fleets,'topic':{k:topic[k] for k in ('TopicArn','Owner','KmsMasterKeyId')},'key':{k:key[k] for k in ('Arn','KeyId','AWSAccountId','KeyState','KeyManager','KeySpec','KeyUsage')}}))
def verify(c,queue):
    expected=request_for(c);arn='arn:aws:gamelift:'+c['region']+':'+c['account']+':gamesessionqueue/'+c['name']
    if queue.get('GameSessionQueueArn')!=arn or any(queue.get(k) for k in ('CustomEventData','LogConfiguration')):raise ValueError('Unexpected queue identity or unapproved event/log configuration')
    observed={k:queue.get(k) for k in expected}
    # AllowedLocations is a set; destination, priority, location-order and latency arrays preserve meaningful order.
    observed['FilterConfiguration']={'AllowedLocations':sorted((observed.get('FilterConfiguration') or {}).get('AllowedLocations',[]))};expected['FilterConfiguration']['AllowedLocations'].sort()
    if encoded(observed)!=encoded(expected):raise ValueError('Queue configuration differs from reviewed request')
    return {'arn':arn,'requestSha256':hashlib.sha256(encoded(request_for(c))).hexdigest(),'placementRequestedByClient':False,'applicationVerified':False}
def write(path,value):
    with Path(path).open('xb') as target:target.write(encoded(value)+b'\n')
def run(c,args,api):
    validate(c);binding=hashlib.sha256(encoded(c)).hexdigest()
    if args.verify:
        caller(c,api)
        if not args.receipt:raise ValueError('Original accepted receipt required')
        receipt=load(args.receipt)
        if receipt.get('bindingSha256')!=binding or receipt.get('queue',{}).get('arn')!='arn:aws:gamelift:'+c['region']+':'+c['account']+':gamesessionqueue/'+c['name'] or receipt.get('queue',{}).get('requestSha256')!=hashlib.sha256(encoded(request_for(c))).hexdigest():raise ValueError('Original queue receipt/configuration mismatch')
        response=api['game'][c['region']].describe_game_session_queues(Names=[receipt['queue']['arn']]);items=response.get('GameSessionQueues',[])
        if response.get('NextToken') or len(items)!=1:raise ValueError('Ambiguous exact queue response')
        return {**verify(c,items[0]),'state':'QUEUE_CONFIGURATION_ONLY'}
    if args.create and (args.confirm_account!=c['account'] or args.confirm_name!=c['name']):raise ValueError('Exact account/new-name confirmation required')
    try:snapshot=inspect(c,api)
    except Exception:raise RuntimeError('Prerequisite metadata did not establish approved unchanged resources/name absence; no queue creation requested') from None
    if args.capture_baseline:write(args.capture_baseline,{'bindingSha256':binding,'snapshot':snapshot,'request':request_for(c)});return {'state':'BASELINE_CAPTURED','placementRequestedByClient':False}
    if not args.create or not args.baseline or not args.output:raise ValueError('Explicit create/reviewed baseline/fresh output required')
    baseline=load(args.baseline)
    if baseline.get('bindingSha256')!=binding or baseline.get('snapshot')!=snapshot or encoded(baseline.get('request'))!=encoded(request_for(c)):raise ValueError('Prerequisite/configuration/request drift')
    out=Path(args.output);out.mkdir(parents=False,exist_ok=False);write(out/'INTENT.json',{'bindingSha256':binding,'snapshotSha256':hashlib.sha256(encoded(snapshot)).hexdigest(),'request':request_for(c),'placementRequestedByClient':False})
    try:response=api['game'][c['region']].create_game_session_queue(**request_for(c))
    except Exception:raise RuntimeError('Queue creation outcome uncertain. Reconcile exact name/intent before any retry; no idempotency token exists.') from None
    if response.get('ResponseMetadata',{}).get('HTTPStatusCode')!=200:raise ValueError('Missing successful creation receipt; reconcile actual queue state')
    queue=verify(c,response.get('GameSessionQueue',{}));write(out/'ACCEPTED.json',{'bindingSha256':binding,'queue':queue});return {**queue,'state':'QUEUE_CREATED_NO_PLACEMENT_OR_APPLICATION_ACCEPTANCE'}
def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group(required=True);mode.add_argument('--capture-baseline');mode.add_argument('--create',action='store_true');mode.add_argument('--verify',action='store_true');parser.add_argument('--baseline');parser.add_argument('--receipt');parser.add_argument('--confirm-account');parser.add_argument('--confirm-name');parser.add_argument('--output');args=parser.parse_args();c=load(Path(__file__).resolve().parent/'QUEUE-CONFIG.json');validate(c)
    try:result=run(c,args,clients(c))
    except Exception as error:raise RuntimeError('Queue operation did not establish a verified result. Preserve any INTENT/ACCEPTED files and reconcile through the approved console.') from None
    print(json.dumps(result,sort_keys=True))
if __name__=='__main__':main()
`;
