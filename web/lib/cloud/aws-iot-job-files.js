                                                                                                               
export function iotJobFiles(config             )                      {return {
 'IOT-JOB-SETUP.json':JSON.stringify({version:1,...config},null,2)+'\n',
 'INSPECT.py':IOT_JOB_INSPECT,
 'SERVICE-SETUP.md':`# Bounded IoT snapshot job

This package creates one retained AWS::IoT::Job for explicit existing things. Generation runs no AWS API. INSPECT.py performs only read operations. **Executing the CloudFormation change set creates a job and can immediately notify devices and trigger their job agents.** This is not a dry-run job. There is no execution command or device agent in this package.

1. Review IOT-JOB-SETUP.json and template.json together. Account ${config.account}, region ${config.region}, owner decision ${config.authorization}. Confirm exact thing ownership, pilot membership, device-agent compatibility, document semantics, artifact integrity/signatures, download credentials/permissions, connectivity and independently tested recovery. Inline document metadata can contain sensitive device operations; do not embed credentials, classified data or customer data. This tool does not parse device commands or prove effective IAM/artifact access.
2. Obtain applicable data owner, civilian/DoD/State architecture/product approvals, classification/handling/retention and receiving-boundary authorization. Two commercial regions are a bounded recipe qualification, not an ATO, FIPS validation, GovCloud/classified deployment or product approval. Review IAM/SCP/resource/device policies, firmware signing, KMS/storage and logs separately. No IAM resources are created. No S3 artifact is downloaded by preflight; mutable URLs and remote artifact/device dependencies require separate review.
3. Use an approved current boto3 environment and temporary read-only credentials. Run python INSPECT.py preflight from the export directory. The script validates bounded configuration before creating clients, pins regional commercial endpoints, checks STS account, exact DescribeThing ARNs and absence of the proposed JobId. It fails on errors, incomplete results or existing IDs. It does not inspect telemetry, device shadows, document bodies or artifact contents. Re-run immediately before manual change-set execution. Reads are point-in-time and cannot lock the fleet or reserve the job ID.
4. Review the single Job create and Conditions in an approved CloudFormation change set. The condition suppresses creation in a wrong account/region; it is not IAM account binding. An empty successful stack is not rollout success. Verify BoundaryMatches=true, exact target array, SNAPSHOT, document bytes, maximum notifications/minute, abort failure/percentage/minimum, retry type/count and in-progress timeout. Abort minimum counts notified things, not proof that a pilot completed. Notification rate is not a guaranteed maximum number of simultaneous device operations. Retries may execute non-idempotent commands again; use only owner-reviewed retry-safe operations.
5. Only an authorized owner may manually execute the change set within the approved maintenance window. No scheduled start is configured; it may begin immediately. SNAPSHOT excludes later group membership because this recipe has explicit things and no groups. New IDs and changed document/targets/retry configuration can require replacement and a new operation; never treat replacement as ordinary maintenance. Retain policies preserve a job if the stack is removed and do not stop its execution or charges.
6. After approved deployment run python INSPECT.py status. It reads DescribeJob and bounded ListJobExecutionsForJob pages, validates job identity/target/configuration and prints only aggregate status counts. Results can change while paging and are not a consistent fleet snapshot. AWS status success is not proof of device health or application acceptance. Verify device recovery/application results separately using approved observability; no telemetry ingestion is provided.
7. Stop/rollback requires an owner decision outside this tool. CancelJob defaults to canceling queued executions; force cancellation also affects in-progress status reporting and can leave devices in an unsafe state. Cancellation, automatic abort, timeout, stack deletion and rollback do not undo device commands or restore firmware. Follow the separately tested device recovery/previous signed artifact runbook; preserve execution evidence and reconcile every affected device before further rollout. This package never calls CancelJob, deletes a job or sends a device command.
8. Obtain actual IoT Jobs/device-message/artifact network/storage/logging/support charges and expected retry counts for the separate TCO module. Retain approved job/execution evidence under the data-owner retention policy. Complete groups, continuous jobs, managed/custom templates, scheduling, presigned S3 documents, package versions and device-agent/recovery automation remain separate workflows.

Primary references:
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-iot-job.html
https://docs.aws.amazon.com/iot/latest/apireference/API_CreateJob.html
https://docs.aws.amazon.com/iot/latest/developerguide/jobs-configurations-details.html
https://docs.aws.amazon.com/iot/latest/apireference/API_CancelJob.html
`,
};}
export const IOT_JOB_INSPECT=String.raw`"""Read-only bounded IoT Job preflight/status; no job creation or device operation."""
import json,math,re,sys
from collections import Counter
from pathlib import Path

def require(ok,message):
    if not ok: raise ValueError(message)
def unique(pairs):
    result={}
    for key,value in pairs:
        require(key not in result,'Duplicate JSON key')
        result[key]=value
    return result
def integer(value,low,high): return type(value) is int and low<=value<=high
def finite(value,depth=0):
    require(depth<=64,'JSON nesting limit')
    if type(value) is float:require(math.isfinite(value),'Nonfinite JSON number')
    elif type(value) is dict:
        for child in value.values():finite(child,depth+1)
    elif type(value) is list:
        for child in value:finite(child,depth+1)
def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def parse(source):
    value=json.loads(source,object_pairs_hook=unique,parse_constant=reject_constant);finite(value);return value
def read_config(path):
    with path.open('rb') as stream:source=stream.read(262145)
    require(len(source)<=262144,'Config exceeds 256 KiB bound')
    return parse(source.decode('utf-8'))
def validate(config):
    finite(config)
    require(type(config) is dict and set(config)=={'version','account','region','authorization','request'},'Unexpected config shape')
    require(type(config['version']) is int and config['version']==1,'Unsupported config version')
    account,region=config['account'],config['region']
    require(type(account) is str and re.fullmatch(r'[0-9]{12}',account),'Invalid account')
    require(region in ('us-east-1','us-west-2'),'Unsupported region')
    reference=config['authorization'];require(type(reference) is str and 0<len(reference)<=256 and reference==reference.strip() and not any(ord(c)<32 or 127<=ord(c)<=159 for c in reference),'Invalid owner reference')
    r=config['request'];require(type(r) is dict and set(r)=={'jobId','targets','document','targetSelection','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig'},'Unexpected request fields')
    require(type(r['jobId']) is str and re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',r['jobId']),'Invalid job ID')
    targets=r['targets'];require(type(targets) is list and 1<=len(targets)<=100 and all(type(t) is str and re.fullmatch(r'arn:aws:iot:'+region+':'+account+r':thing/[a-zA-Z0-9:_-]{1,128}',t) for t in targets) and len(set(targets))==len(targets),'Invalid or duplicate explicit targets')
    d=r['document'];require(type(d) is str and len(d.encode('utf-8'))<=32768 and ('$'+'{') not in d and type(parse(d)) is dict,'Invalid inline document')
    require(r['targetSelection']=='SNAPSHOT','Only explicit snapshots supported')
    rollout=r['jobExecutionsRolloutConfig'];require(type(rollout) is dict and set(rollout)=={'maximumPerMinute'} and integer(rollout['maximumPerMinute'],1,1000),'Invalid rollout')
    abort=r['abortConfig'];require(type(abort) is dict and set(abort)=={'criteriaList'} and type(abort['criteriaList']) is list and len(abort['criteriaList'])==1,'Invalid abort configuration')
    a=abort['criteriaList'][0];require(type(a) is dict and set(a)=={'failureType','action','thresholdPercentage','minNumberOfExecutedThings'},'Invalid abort criterion')
    p=a['thresholdPercentage'];require(type(p) in (int,float) and 0<p<=100 and abs(p*100-round(p*100))<1e-8 and a['failureType'] in ('FAILED','REJECTED','TIMED_OUT','ALL') and a['action']=='CANCEL' and integer(a['minNumberOfExecutedThings'],1,len(targets)),'Invalid abort bounds')
    retry=r['jobExecutionsRetryConfig'];require(type(retry) is dict and set(retry)=={'criteriaList'} and type(retry['criteriaList']) is list and len(retry['criteriaList'])==1,'Invalid retry configuration')
    c=retry['criteriaList'][0];require(type(c) is dict and set(c)=={'failureType','numberOfRetries'} and c['failureType'] in ('FAILED','TIMED_OUT','ALL') and integer(c['numberOfRetries'],0,10),'Invalid retry bounds')
    timeout=r['timeoutConfig'];require(type(timeout) is dict and set(timeout)=={'inProgressTimeoutInMinutes'} and integer(timeout['inProgressTimeoutInMinutes'],1,10080),'Invalid timeout')
    return config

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
    r=c['request'];arn='arn:aws:iot:'+c['region']+':'+c['account']+':job/'+r['jobId']
    for target in r['targets']:
        thing=iot.describe_thing(thingName=target.split(':thing/',1)[1]);require(thing.get('thingArn')==target,'Thing identity mismatch')
    try: job=iot.describe_job(jobId=r['jobId'])['job']
    except ClientError as e:
        if mode=='preflight' and e.response['Error']['Code']=='ResourceNotFoundException':return {'preflight':'passed','targets':len(r['targets']),'readOnly':True}
        raise
    require(mode=='status','Job ID already exists; never replace it to make preflight pass')
    require(job.get('jobId')==r['jobId'] and job.get('jobArn')==arn and sorted(job.get('targets',[]))==sorted(r['targets']),'Job identity/target mismatch')
    for key in ('targetSelection','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig'):require(job.get(key)==r[key],'Job configuration drift: '+key)
    counts=Counter();seen=set();identities=set();token=None
    for _ in range(20):
        args={'jobId':r['jobId'],'maxResults':250}
        if token:args['nextToken']=token
        page=iot.list_job_executions_for_job(**args)
        require(type(page.get('executionSummaries')) is list,'Missing execution summaries')
        for item in page['executionSummaries']:
            target=item.get('thingArn');summary=item.get('jobExecutionSummary',{});key=(target,summary.get('executionNumber'))
            require(target in r['targets'] and key not in identities and summary.get('status') in ('QUEUED','IN_PROGRESS','SUCCEEDED','FAILED','TIMED_OUT','REJECTED','REMOVED','CANCELED'),'Invalid/repeated execution summary')
            identities.add(key);counts[summary['status']]+=1
        token=page.get('nextToken')
        if not token:return {'jobStatus':job['status'],'executionCounts':dict(counts),'readOnly':True,'consistentSnapshot':False}
        require(type(token) is str and token not in seen,'Invalid/repeating pagination token');seen.add(token)
    raise ValueError('Incomplete bounded pagination')

if __name__=='__main__':
    try:
        require(len(sys.argv)==2,'Usage: python INSPECT.py preflight|status')
        config=read_config(Path(__file__).with_name('IOT-JOB-SETUP.json'))
        print(json.dumps(inspect(config,sys.argv[1]),sort_keys=True))
    except Exception as e:
        print('Inspection failed: '+type(e).__name__+'; review approved configuration, credentials and read permissions.',file=sys.stderr);sys.exit(1)
`;
