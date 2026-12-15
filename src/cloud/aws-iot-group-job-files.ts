import {IOT_JOB_INSPECT,type IotJobConfig} from './aws-iot-job-files.ts';
interface GroupJobConfig extends IotJobConfig{group:{id:string;version:number}}
export function iotGroupJobFiles(config:GroupJobConfig):Record<string,string>{return{
 'IOT-GROUP-JOB-SETUP.json':JSON.stringify({version:1,...config},null,2)+'\n',
 'INSPECT.py':IOT_GROUP_JOB_INSPECT,
 'SERVICE-SETUP.md':`# Snapshot job for one existing static thing group

This creates one retained AWS::IoT::Job targeting the exact existing static group in IOT-GROUP-JOB-SETUP.json. Account ${config.account}, region ${config.region}, owner reference ${config.authorization}. Executing the approved CloudFormation change set can immediately notify devices and trigger their agents. This is not a dry-run job. Generation and INSPECT.py make no device/job mutations.

1. Review the group ARN, immutable ID and metadata version, exact inline document, artifact integrity/effective permissions, device-agent compatibility, pilot/retry idempotency, recovery and rollout/abort/retry/timeout controls. Approve applicable data-owner, architecture/product, classification, transfer/retention and receiving boundary. No secrets or classified payloads belong in the export. Two commercial regions are recipe scope, not authorization, FIPS validation or GovCloud/classified support.
2. Run python INSPECT.py preflight in an approved current boto3 environment with read-only temporary credentials. Before any client it validates configuration. It pins STS/IoT regional endpoints, checks caller account, exact static group ARN/name/ID/version and absence of dynamic query/index/status fields. Recursive membership includes child groups, as AWS Jobs targets include descendants. Enumeration is bounded to20pages and100 unique things, deduplicates hierarchy overlap, rejects malformed/incomplete/cyclic/empty/oversize results and requires abort minimum<=observed unique count. Each current thing ARN is checked with DescribeThing. A second group metadata read must still match. The new JobId must be absent.
3. Review observed count and sorted-membership hash against the owner's approved membership evidence, outside this export. Preflight is point-in-time: group version does not lock membership and membership can change without that version changing. Reads are not an atomic snapshot, do not reserve JobId, do not freeze groups and do not prove effective IAM/artifact/device readiness. Re-run immediately before manual change-set execution and independently control membership changes. Use the explicit-thing workflow when a fixed literal target list is required.
4. Review a change set containing only this Job, exact group target and SNAPSHOT. Require BoundaryMatches=true. The account/region condition is not IAM binding; a suppressed/empty stack is not success. Only the authorized owner executes deployment during the approved window. No schedule, continuous operation, group modification, IAM, S3 document or presigned URL is configured. Retain policies preserve jobs when stacks are removed and do not cancel operations or charges.
5. Run python INSPECT.py status after approved deployment. It independently reports current membership observations and bounded aggregate job execution status. Exact job ARN/ID, group target and offered controls must match. Current group membership is not the historical SNAPSHOT execution set; removed devices can still have executions, and new members are not proof of original inclusion. Execution ARN checks enforce account/region and duplicate identities, not membership acceptance. No job document body, telemetry or artifact is downloaded; the deployed document and device health remain independently unverified.
6. Notification rate is not maximum concurrency. Abort minimum counts notified things, not successful pilot acceptance. Retry can repeat non-idempotent commands. Cancel/abort/timeout, stack rollback/deletion or removal from a group do not undo device commands or restore firmware. Use the separately tested previous signed artifact/device recovery runbook and reconcile every affected device; this package never calls CreateJob, CancelJob or updates groups.
7. Record actual Jobs/device-message, retry, artifact network/storage, logging/support charges in the separate TCO module, and retain approved metadata under owner policy. Dynamic groups, continuous jobs, scheduling, S3/presigned documents, package versions and actual device recovery automation remain outside this guided mode. RAW is not qualification of those variants.

Primary references:
https://docs.aws.amazon.com/iot/latest/apireference/API_CreateJob.html
https://docs.aws.amazon.com/iot/latest/apireference/API_DescribeThingGroup.html
https://docs.aws.amazon.com/iot/latest/apireference/API_ListThingsInThingGroup.html
https://docs.aws.amazon.com/iot/latest/developerguide/thing-groups.html
`,
};}
const groupValidation=IOT_JOB_INSPECT.slice(IOT_JOB_INSPECT.indexOf('def validate(config):'),IOT_JOB_INSPECT.indexOf('def inspect(config,mode,session=None):'))
 .replace("set(config)=={'version','account','region','authorization','request'}","set(config)=={'version','account','region','authorization','request','group'}")
 .replace(/    targets=r\['targets'\];require\([^\n]+\n/,
String.raw`    targets=r['targets'];require(type(targets) is list and len(targets)==1 and type(targets[0]) is str and re.fullmatch(r'arn:aws:iot:'+region+':'+account+r':thinggroup/[a-zA-Z0-9:_-]{1,128}',targets[0]),'Invalid static group target')
    g=config['group'];require(type(g) is dict and set(g)=={'id','version'} and type(g['id']) is str and re.fullmatch(r'[a-zA-Z0-9-]{1,128}',g['id']) and integer(g['version'],1,9007199254740991),'Invalid expected group metadata')
`)
 .replace("integer(a['minNumberOfExecutedThings'],1,len(targets))","integer(a['minNumberOfExecutedThings'],1,100)");
export const IOT_GROUP_JOB_INSPECT=IOT_JOB_INSPECT.slice(0,IOT_JOB_INSPECT.indexOf('def validate(config):'))+groupValidation+String.raw`
import hashlib

def inspect(config,mode,session=None):
    c=validate(config);require(mode in ('preflight','status'),'Use preflight or status')
    import boto3
    from botocore.config import Config
    from botocore.exceptions import ClientError
    session=session or boto3.Session(region_name=c['region'])
    options={'region_name':c['region'],'config':Config(signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=5,read_timeout=10,retries={'total_max_attempts':1})}
    sts=session.client('sts',endpoint_url='https://sts.'+c['region']+'.amazonaws.com',**options)
    require(sts.get_caller_identity()['Account']==c['account'],'Caller account mismatch')
    iot=session.client('iot',endpoint_url='https://iot.'+c['region']+'.amazonaws.com',**options)
    r=c['request'];target=r['targets'][0];name=target.split(':thinggroup/',1)[1]
    def group_metadata():
        g=iot.describe_thing_group(thingGroupName=name)
        require(g.get('thingGroupArn')==target and g.get('thingGroupName')==name and g.get('thingGroupId')==c['group']['id'] and type(g.get('version')) is int and g['version']==c['group']['version'],'Group identity/version mismatch')
        require(not any(k in g for k in ('indexName','queryString','queryVersion','status')),'Dynamic group outside scope')
        return g
    group_metadata();members=set();seen=set();token=None
    for _ in range(20):
        args={'thingGroupName':name,'recursive':True,'maxResults':250}
        if token:args['nextToken']=token
        page=iot.list_things_in_thing_group(**args);things=page.get('things')
        require(type(things) is list and all(type(t) is str and re.fullmatch(r'[a-zA-Z0-9:_-]{1,128}',t) for t in things),'Malformed thing names')
        members.update(things);require(len(members)<=100,'Group exceeds100 unique things')
        token=page.get('nextToken')
        if not token:break
        require(type(token) is str and len(token)<=4096 and token not in seen,'Invalid/cyclic pagination');seen.add(token)
    else:raise ValueError('Incomplete20-page membership enumeration')
    require(members and r['abortConfig']['criteriaList'][0]['minNumberOfExecutedThings']<=len(members),'Empty group or abort minimum exceeds observed members')
    arns=[]
    for member in sorted(members):
        arn='arn:aws:iot:'+c['region']+':'+c['account']+':thing/'+member
        thing=iot.describe_thing(thingName=member);require(thing.get('thingArn')==arn and thing.get('thingName')==member,'Thing identity mismatch');arns.append(arn)
    group_metadata()
    observation={'currentGroupMembers':len(members),'currentMembershipSha256':hashlib.sha256(json.dumps(arns,separators=(',',':')).encode('utf-8')).hexdigest(),'groupVersion':c['group']['version'],'consistentSnapshot':False,'membershipLocked':False,'readOnly':True,'deviceOperationPerformed':False}
    jobarn='arn:aws:iot:'+c['region']+':'+c['account']+':job/'+r['jobId']
    try:job=iot.describe_job(jobId=r['jobId'])['job']
    except ClientError as e:
        if mode=='preflight' and e.response['Error']['Code']=='ResourceNotFoundException':return {**observation,'preflight':'passed'}
        raise
    require(mode=='status','Job ID already exists')
    require(job.get('jobId')==r['jobId'] and job.get('jobArn')==jobarn and job.get('targets')==r['targets'],'Job identity/target mismatch')
    require(job.get('status') in ('IN_PROGRESS','CANCELED','COMPLETED','DELETION_IN_PROGRESS','SCHEDULED'),'Invalid job status')
    for key in ('targetSelection','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig'):require(job.get(key)==r[key],'Job configuration drift: '+key)
    counts=Counter();seen=set();identities=set();token=None
    for _ in range(20):
        args={'jobId':r['jobId'],'maxResults':250}
        if token:args['nextToken']=token
        page=iot.list_job_executions_for_job(**args);items=page.get('executionSummaries');require(type(items) is list,'Missing executions')
        for item in items:
            arn=item.get('thingArn');summary=item.get('jobExecutionSummary',{});number=summary.get('executionNumber');state=summary.get('status');key=(arn,number)
            require(type(arn) is str and re.fullmatch(r'arn:aws:iot:'+c['region']+':'+c['account']+r':thing/[a-zA-Z0-9:_-]{1,128}',arn) and integer(number,1,9007199254740991) and key not in identities and state in ('QUEUED','IN_PROGRESS','SUCCEEDED','FAILED','TIMED_OUT','REJECTED','REMOVED','CANCELED'),'Invalid execution identity/status')
            identities.add(key);counts[state]+=1
        token=page.get('nextToken')
        if not token:return {**observation,'jobStatus':job['status'],'executionCounts':dict(counts),'historicSnapshotMembershipVerified':False,'deployedDocumentVerified':False}
        require(type(token) is str and len(token)<=4096 and token not in seen,'Invalid/cyclic execution pagination');seen.add(token)
    raise ValueError('Incomplete20-page execution enumeration')

if __name__=='__main__':
    try:
        require(len(sys.argv)==2,'Usage: python INSPECT.py preflight|status')
        print(json.dumps(inspect(read_config(Path(__file__).with_name('IOT-GROUP-JOB-SETUP.json')),sys.argv[1]),sort_keys=True))
    except Exception as e:
        print('Inspection failed: '+type(e).__name__+'; review approved config, group metadata/membership and read permissions.',file=sys.stderr);sys.exit(1)
`;
