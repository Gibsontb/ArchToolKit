import {IOT_JOB_INSPECT,                 } from './aws-iot-job-files.js';

export function iotJobTemplateFiles(config             )                      {return{
 'IOT-JOB-TEMPLATE-SETUP.json':JSON.stringify({version:1,...config},null,2)+'\n',
 'INSPECT.py':IOT_JOB_TEMPLATE_INSPECT,
 'SERVICE-SETUP.md':`# Reusable IoT inline job template

This package creates one retained AWS::IoT::JobTemplate in account ${config.account}, region ${config.region}. Owner decision: ${config.authorization}. It creates no Job, thing, thing group or device execution. Generation and INSPECT.py do not deploy resources or send commands.

1. Review the exact inline document, template description, notification rate, CANCEL abort threshold/minimum, retry policy and in-progress timeout. Approve device-agent compatibility, artifact integrity/signatures, effective download permissions, retry idempotency and independently tested recovery. The document is opaque owner-supplied JSON; this tool does not interpret commands or validate remote artifacts. Keep secrets, classified data and customer payloads out of this export.
2. Obtain applicable data-owner, architecture/product, classification, transfer, retention and receiving-boundary decisions. Commercial us-east-1/us-west-2 qualification is not GovCloud/classified support, FIPS validation or authorization. Review IAM/SCP/resource policies, signing, KMS, logs and credentials separately. No IAM resources, presigned URLs or artifact downloads are created.
3. In an approved boto3 environment run python INSPECT.py preflight. It validates bounded configuration before credentials, pins commercial regional STS/IoT endpoints, verifies the caller account and requires the exact template ID to be absent. Existing IDs fail; do not overwrite a different reusable template. This point-in-time read does not reserve the ID or lock concurrent changes.
4. Review an approved CloudFormation change set containing only the retained JobTemplate. Confirm BoundaryMatches=true and exact account/region condition. The condition can suppress creation in the wrong boundary; it is not IAM binding or evidence of a successful deployment. Only an authorized owner may execute the change set. This inspector never creates, updates or deletes templates.
5. After approved deployment run python INSPECT.py status. It verifies exact template ARN/ID, description, document bytes and all offered rollout/abort/retry/timeout settings, rejecting unexpected S3/presigned/package/scheduling configurations. Output contains metadata and a document hash, not the document. It does not inspect device health or prove effective artifact permissions.
6. Reuse the verified template ARN only in a separately reviewed new Job workflow with a fresh job ID, approved explicit things and SNAPSHOT membership. This package does not create that Job or select targets. A job using a template can immediately initiate device operations; verify effective configuration and any overriding fields before creation. The abort minimum must fit that job's actual target count and independently approved pilot. Notification rate is not concurrency control; retry can repeat non-idempotent commands. A template does not make an unsafe document safe.
7. Changes to this CloudFormation resource require replacement. Use a reviewed new ID and reconcile all existing consumers; retained old templates remain and can still be referenced. Deleting a template/stack, canceling or aborting a downstream job, and timeout do not undo device commands. Recovery requires the independently tested previous signed artifact/device runbook and owner acceptance. This package never calls CancelJob or sends a device command.
8. Obtain actual Jobs, messaging, artifact transfer/storage, retry, logging and support rates for the separate TCO module. Preserve template/document hashes and downstream job evidence under owner retention rules. Groups, continuous jobs, schedules/maintenance windows, S3/presigned documents, cloning existing jobs, package versions and device recovery automation remain outside this guided scope; RAW resource export remains unqualified for those variants.

Primary references:
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-iot-jobtemplate.html
https://docs.aws.amazon.com/iot/latest/apireference/API_CreateJobTemplate.html
https://docs.aws.amazon.com/iot/latest/apireference/API_DescribeJobTemplate.html
https://docs.aws.amazon.com/iot/latest/apireference/API_CreateJob.html
`,
};}

export const IOT_JOB_TEMPLATE_INSPECT=IOT_JOB_INSPECT.slice(0,IOT_JOB_INSPECT.indexOf('def validate(config):'))+String.raw`
import hashlib,unicodedata

def validate(config):
    finite(config)
    require(type(config) is dict and set(config)=={'version','account','region','authorization','request'},'Unexpected config shape')
    require(type(config['version']) is int and config['version']==1,'Unsupported config version')
    account,region=config['account'],config['region']
    require(type(account) is str and re.fullmatch(r'[0-9]{12}',account),'Invalid account')
    require(region in ('us-east-1','us-west-2'),'Unsupported region')
    reference=config['authorization'];require(type(reference) is str and 0<len(reference)<=256 and reference==reference.strip() and not any(ord(c)<32 or 127<=ord(c)<=159 for c in reference),'Invalid owner reference')
    r=config['request'];require(type(r) is dict and set(r)=={'jobTemplateId','description','document','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig'},'Unexpected template fields')
    require(type(r['jobTemplateId']) is str and re.fullmatch(r'[a-zA-Z0-9_-]{1,64}',r['jobTemplateId']),'Invalid template ID')
    description=r['description'];require(type(description) is str and 0<len(description)<=2028 and description==description.strip() and not any(unicodedata.category(c).startswith('C') for c in description),'Invalid description')
    d=r['document'];require(type(d) is str and len(d.encode('utf-8'))<=32768 and ('$'+'{') not in d and type(parse(d)) is dict,'Invalid inline document')
    rollout=r['jobExecutionsRolloutConfig'];require(type(rollout) is dict and set(rollout)=={'maximumPerMinute'} and integer(rollout['maximumPerMinute'],1,1000),'Invalid rollout')
    abort=r['abortConfig'];require(type(abort) is dict and set(abort)=={'criteriaList'} and type(abort['criteriaList']) is list and len(abort['criteriaList'])==1,'Invalid abort configuration')
    a=abort['criteriaList'][0];require(type(a) is dict and set(a)=={'failureType','action','thresholdPercentage','minNumberOfExecutedThings'},'Invalid abort criterion')
    p=a['thresholdPercentage'];require(type(p) in (int,float) and 0<p<=100 and abs(p*100-round(p*100))<1e-8 and a['failureType'] in ('FAILED','REJECTED','TIMED_OUT','ALL') and a['action']=='CANCEL' and integer(a['minNumberOfExecutedThings'],1,100),'Invalid abort bounds')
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
    r=c['request'];arn='arn:aws:iot:'+c['region']+':'+c['account']+':jobtemplate/'+r['jobTemplateId']
    try: template=iot.describe_job_template(jobTemplateId=r['jobTemplateId'])
    except ClientError as e:
        if mode=='preflight' and e.response['Error']['Code']=='ResourceNotFoundException':return {'preflight':'passed','templateId':r['jobTemplateId'],'readOnly':True,'deviceOperationPerformed':False}
        raise
    require(mode=='status','Template ID already exists; review a new ID instead of replacing it')
    require(template.get('jobTemplateId')==r['jobTemplateId'] and template.get('jobTemplateArn')==arn,'Template identity mismatch')
    for key in ('description','document','jobExecutionsRolloutConfig','abortConfig','jobExecutionsRetryConfig','timeoutConfig'):require(template.get(key)==r[key],'Template configuration drift: '+key)
    for key in ('documentSource','jobArn','presignedUrlConfig','maintenanceWindows','destinationPackageVersions'):require(key not in template,'Unexpected template feature: '+key)
    return {'templateId':r['jobTemplateId'],'templateArn':arn,'documentSha256':hashlib.sha256(r['document'].encode('utf-8')).hexdigest(),'readOnly':True,'deviceOperationPerformed':False,'effectiveArtifactPermissionsVerified':False,'deviceRecoveryVerified':False}

if __name__=='__main__':
    try:
        require(len(sys.argv)==2,'Usage: python INSPECT.py preflight|status')
        config=read_config(Path(__file__).with_name('IOT-JOB-TEMPLATE-SETUP.json'))
        print(json.dumps(inspect(config,sys.argv[1]),sort_keys=True))
    except Exception as e:
        print('Inspection failed: '+type(e).__name__+'; review approved configuration, credentials and read permissions.',file=sys.stderr);sys.exit(1)
`;
