export const a2iGuide=`# Existing private custom human-review task client

1. Verify exact existing A2I feature access, approved private recipients and the task owner. New customer access is closed; general SageMaker access is insufficient. Create/review the human task UI, Cognito workforce/workteam, flow role and output S3/KMS configuration through their separate setup forms and owner process. This client requires an existing Active CUSTOM flow, same-account/region private-crowd Cognito workteam and explicit output KMS key ARN. It excludes public/vendor/OIDC teams, built-in Textract/Rekognition activation, resource creation, invitations and workforce changes.
2. Record applicable civilian/DoD/State classification/handling, data owner, actual human recipients, source/worker/output boundary, SSP/ATO, internal DT product approval/exception, CDM/DoDIN applicability and approved crypto path. This east1/east2/west2 standard HTTPS lane is not qualified for FIPS/GovCloud or classified work. Review actual worker membership, identity controls, role trust/permissions, KMS policy/key state, S3 owner/location/encryption/public-access/network/retention controls and any image-input CORS requirements separately. A private ARN and a matching metadata hash do not prove these controls, member identity, consent or effective data access.
3. Use approved Python3/current boto3 and credentials with sts:GetCallerIdentity, sagemaker:DescribeFlowDefinition, sagemaker:DescribeWorkteam, sagemaker:DescribeHumanLoop and sagemaker:StartHumanLoop as applicable to the exact approved resources. Current Service Authorization lists StartHumanLoop on a flow-definition ARN; verify the actual effective policy with the identity owner rather than attaching blanket full access. SageMaker control uses api.sagemaker.REGION.amazonaws.com; A2I runtime uses a2i-runtime.sagemaker.REGION.amazonaws.com and signs as sagemaker. No policies are deployed here. Terraform only verifies caller identity.
4. Run python HUMAN-LOOP.py --check for configuration and read-only flow/team inspection. Describe calls return task titles/descriptions, group IDs, worker/notification metadata transiently; owner approval covers reading and retaining the selected configuration. The console summary does not print task descriptions/group lists. No worker records, contacts, input records, UI content, output objects or OIDC secrets are requested. The captured baseline retains approved task configuration and Cognito group identifiers, which can themselves be sensitive metadata.
5. Run python HUMAN-LOOP.py --capture-baseline approved-baseline.json. This exclusively creates a configuration-bound snapshot of flow creation/configuration, role, UI, task settings, output S3/KMS, private workforce/member groups and notification/access configuration. Review it with the responsible owner before execution. Baseline files are not signed approval records; protect them from unauthorized edits. Group membership and external S3/KMS/IAM settings can change without these metadata changing. Reads are not atomic and there is no compare-and-swap; use a coordinated change window and actual recipient/control evidence.
6. Prepare one approved JSON OBJECT input for the custom worker task UI (this client limits UTF8 to64KiB). It does not validate the application-specific task schema or referenced data destinations; the owner must review every embedded reference and the UI's behavior. No payload is collected in this form. Run python HUMAN-LOOP.py --start --baseline approved-baseline.json --input-json approved-task.json --confirm-account YOUR_12_DIGIT_ACCOUNT --output fresh-task-output. It validates JSON, owner/config/baseline and unchanged flow/team metadata, rejects any already-existing task name, reserves a fresh local directory and writes INTENT.json BEFORE the one billable/disclosure-causing StartHumanLoop. No DataAttributes are sent: it does not falsely declare data free of PII/adult content. Private recipients still require independent authorization.
7. Start retries are disabled. A timeout or lost response can still mean workers received a task; do not rerun automatically or choose another name to evade a conflict. Service errors are suppressed to avoid payload echoes. Reconcile the recorded task name/flow/input hash with the owner. ACCEPTED.json is written only after an exact expected human-loop ARN is returned; it proves the service accepted that request, not completion or review quality. The input is not copied locally, but the task and output can expose its content to workers and S3. Protect the intent/hash/receipt under the same handling policy.
8. Run python HUMAN-LOOP.py --status to read the configured task's current status, verified ARN and flow scope. This performs no new task or output-object read. InProgress/Completed/Failed/Stopped/Stopping are reported as returned; Completed is not review-quality proof. Coordinate the application's result retrieval, input/output reconciliation, validation, event handling and cutover/rollback separately. This client supplies no automatic StopHumanLoop/DeleteHumanLoop, cancellation, task deletion, worker removal or S3 disposal. Deleting a receipt does not recall a task already disclosed to workers.

Record actual human-review/workforce charges, S3/KMS requests/storage, runtime requests and expected task volume in TCO; do not infer prices or savings from task count or RVTools sizes. Use synthetic tasks and approved test workers first. Retain/dispose payload sources, outputs, baselines and receipts under the approved records schedule; a local write failure can leave partial state requiring reconciliation. No worker task has been sent or live AWS operation executed by generating this package.

https://docs.aws.amazon.com/sagemaker/latest/dg/a2i-api-references.html
https://docs.aws.amazon.com/augmented-ai/2019-11-07/APIReference/API_StartHumanLoop.html
https://docs.aws.amazon.com/sagemaker/latest/APIReference/API_DescribeFlowDefinition.html
https://docs.aws.amazon.com/sagemaker/latest/APIReference/API_DescribeWorkteam.html
https://docs.aws.amazon.com/general/latest/gr/a2i.html
https://docs.aws.amazon.com/service-authorization/latest/reference/list_sagemaker.html
`;
export const a2iProgram=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def require(condition,message):
    if not condition:raise ValueError(message)
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False)
def digest(value):return hashlib.sha256(canonical(value).encode('utf8')).hexdigest()
def unique_object(pairs):
    result={}
    for key,value in pairs:require(key not in result,'Duplicate input JSON key');result[key]=value
    return result
def no_constant(value):raise ValueError('Nonfinite JSON constant')
def parse_input(text):
    require(isinstance(text,str) and 0<len(text.encode('utf8'))<=65536,'Input must be at most64KiB UTF8')
    value=json.loads(text,object_pairs_hook=unique_object,parse_constant=no_constant);require(isinstance(value,dict),'Custom task input must be a JSON object');canonical(value);return value
def validate(c):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-2') and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('existingCustomer') is True and c.get('approved') is True,'Invalid account/region/existing access/owner approval')
    prefix='arn:aws:sagemaker:'+c['region']+':'+c['account']+':'
    require(isinstance(c.get('flow'),str) and c['flow'].startswith(prefix+'flow-definition/') and re.fullmatch(r'[a-z0-9](-*[a-z0-9]){0,62}',c['flow'][len(prefix+'flow-definition/'):]),'Invalid/foreign flow ARN')
    require(isinstance(c.get('workteam'),str) and c['workteam'].startswith(prefix+'workteam/private-crowd/') and re.fullmatch(r'[A-Za-z0-9](-*[A-Za-z0-9]){0,62}',c['workteam'][len(prefix+'workteam/private-crowd/'):]),'Use an approved same-owner private workteam')
    key='arn:aws:kms:'+c['region']+':'+c['account']+':key/';require(isinstance(c.get('kms'),str) and c['kms'].startswith(key) and re.fullmatch(r'(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|mrk-[0-9a-f]{32})',c['kms'][len(key):]),'Invalid expected output KMS key ARN')
    require(isinstance(c.get('loop'),str) and 1<=len(c['loop'])<=63 and re.fullmatch(r'[a-z0-9](-*[a-z0-9])*',c['loop']),'Invalid new task name')
def config(c,write=False):return Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'} if write else {'max_attempts':3,'mode':'standard'})
def service_client(session,c,name,write=False):
    prefix={'sts':'sts.','sagemaker':'api.sagemaker.','sagemaker-a2i-runtime':'a2i-runtime.sagemaker.'}[name]
    return session.client(name,config=config(c,write),endpoint_url='https://'+prefix+c['region']+'.amazonaws.com')
def identity(c,session):
    validate(c);who=service_client(session,c,'sts').get_caller_identity();require(who.get('Account')==c['account'] and who.get('Arn','').startswith('arn:aws:'),'Wrong execution account/partition')
def stamp(value):
    require(isinstance(value,datetime.datetime) and value.tzinfo is not None,'Missing/invalid configuration timestamp');return value.astimezone(datetime.timezone.utc).isoformat()
def snapshot(c,session=None):
    session=session or boto3.Session();identity(c,session);client=service_client(session,c,'sagemaker');flow=client.describe_flow_definition(FlowDefinitionName=c['flow'].rsplit('/',1)[1]);prefix='arn:aws:sagemaker:'+c['region']+':'+c['account']+':'
    require(flow.get('FlowDefinitionArn')==c['flow'] and flow.get('FlowDefinitionStatus')=='Active','Flow must be exact/Active')
    require(not flow.get('HumanLoopRequestSource') and not flow.get('HumanLoopActivationConfig'),'Built-in/activation-driven flow is not this custom task lane')
    task=flow.get('HumanLoopConfig',{});output=flow.get('OutputConfig',{});role=flow.get('RoleArn','')
    require(task.get('WorkteamArn')==c['workteam'] and isinstance(task.get('HumanTaskUiArn'),str) and task['HumanTaskUiArn'].startswith(prefix+'human-task-ui/'),'Foreign/unapproved task recipients or UI')
    require(not task.get('PublicWorkforceTaskPrice') and isinstance(task.get('TaskCount'),int) and 1<=task['TaskCount']<=3,'Unexpected public workforce or task count')
    require(isinstance(role,str) and role.startswith('arn:aws:iam::'+c['account']+':role/'),'Foreign task execution role')
    require(output.get('KmsKeyId')==c['kms'] and isinstance(output.get('S3OutputPath'),str) and re.fullmatch(r's3://[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]/[^\s]*',output['S3OutputPath']),'Unapproved KMS key or output S3 path')
    team=client.describe_workteam(WorkteamName=c['workteam'].rsplit('/',1)[1]).get('Workteam',{});members=team.get('MemberDefinitions');workforce=team.get('WorkforceArn','')
    require(team.get('WorkteamArn')==c['workteam'] and isinstance(workforce,str) and workforce.startswith(prefix+'workforce/') and not team.get('ProductListingIds'),'Wrong private workforce/marketplace team')
    require(isinstance(members,list) and 1<=len(members)<=10,'Missing private member groups')
    for member in members:
        require(isinstance(member,dict) and set(member)=={'CognitoMemberDefinition'},'Only approved Cognito private groups are supported')
        item=member['CognitoMemberDefinition'];require(isinstance(item,dict) and set(item)=={'UserPool','UserGroup','ClientId'} and all(isinstance(v,str) and v for v in item.values()) and item['UserPool'].startswith(c['region']+'_'),'Invalid/foreign Cognito group metadata')
    notice=team.get('NotificationConfiguration',{});topic=notice.get('NotificationTopicArn')
    require(not topic or topic.startswith('arn:aws:sns:'+c['region']+':'+c['account']+':'),'Foreign worker notification topic')
    return {'flowArn':c['flow'],'createdAt':stamp(flow.get('CreationTime')),'roleArn':role,'task':task,'output':output,'workteamArn':c['workteam'],'workforceArn':workforce,'memberDefinitions':sorted(members,key=canonical),'notification':notice,'workerAccess':team.get('WorkerAccessConfiguration',{}),'teamCreatedAt':stamp(team['CreateDate']) if team.get('CreateDate') else None,'teamUpdatedAt':stamp(team['LastUpdatedDate']) if team.get('LastUpdatedDate') else None}
def capture(c,path,session=None):
    path=Path(path);require(not path.exists(),'Baseline already exists; use a fresh approved path');value={'configSha256':digest(c),'capturedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'snapshot':snapshot(c,session)}
    with path.open('x',encoding='utf8') as stream:stream.write(json.dumps(value,indent=2,ensure_ascii=False,allow_nan=False))
    return value
def status(c,session=None):
    session=session or boto3.Session();identity(c,session);reply=service_client(session,c,'sagemaker-a2i-runtime').describe_human_loop(HumanLoopName=c['loop']);expected='arn:aws:sagemaker:'+c['region']+':'+c['account']+':human-loop/'+c['loop']
    require(reply.get('HumanLoopArn')==expected and reply.get('HumanLoopName')==c['loop'] and reply.get('FlowDefinitionArn')==c['flow'] and reply.get('HumanLoopStatus') in ('InProgress','Completed','Failed','Stopped','Stopping'),'Unexpected task/flow/status scope')
    return {'humanLoopArn':expected,'flowArn':c['flow'],'status':reply['HumanLoopStatus'],'completionQualityOrAuthorizationProven':False}
def start(c,text,baseline,confirmation,directory,session=None):
    validate(c);parse_input(text);require(confirmation==c['account'],'Explicit execution account confirmation required')
    require(isinstance(baseline,dict) and baseline.get('configSha256')==digest(c) and isinstance(baseline.get('snapshot'),dict),'Foreign/stale configuration baseline')
    directory=Path(directory);require(not directory.exists(),'Use a fresh output directory');session=session or boto3.Session();require(snapshot(c,session)==baseline['snapshot'],'Flow/team metadata changed since owner baseline review')
    reader=service_client(session,c,'sagemaker-a2i-runtime')
    try:reader.describe_human_loop(HumanLoopName=c['loop'])
    except ClientError as error:
        require(error.response.get('Error',{}).get('Code')=='ResourceNotFoundException','Could not establish new task name; no start attempted')
    else:raise ValueError('Task name already exists; no start attempted')
    directory.mkdir(parents=True,exist_ok=False);intent={'account':c['account'],'region':c['region'],'flowArn':c['flow'],'workteamArn':c['workteam'],'loopName':c['loop'],'inputSha256':hashlib.sha256(text.encode('utf8')).hexdigest(),'configSha256':digest(c),'requestedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'acceptanceOrCompletionProven':False}
    (directory/'INTENT.json').write_text(json.dumps(intent,indent=2),encoding='utf8')
    try:reply=service_client(session,c,'sagemaker-a2i-runtime',True).start_human_loop(HumanLoopName=c['loop'],FlowDefinitionArn=c['flow'],HumanLoopInput={'InputContent':text})
    except Exception:raise RuntimeError('Task start failed or outcome is unknown. Service error context suppressed; workers may have received data. Reconcile recorded task name before any further action; no automatic retry.') from None
    expected='arn:aws:sagemaker:'+c['region']+':'+c['account']+':human-loop/'+c['loop'];require(reply.get('HumanLoopArn')==expected,'Unexpected returned human-loop ARN; reconcile intent, do not retry')
    accepted={**intent,'humanLoopArn':expected,'serviceAccepted':True,'completionOrReviewQualityProven':False}
    (directory/'ACCEPTED.json').write_text(json.dumps(accepted,indent=2),encoding='utf8');return accepted
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Existing/private custom A2I task; start explicitly discloses data to approved workers');mode=parser.add_mutually_exclusive_group();mode.add_argument('--check',action='store_true');mode.add_argument('--capture-baseline',metavar='PATH');mode.add_argument('--start',action='store_true');mode.add_argument('--status',action='store_true');parser.add_argument('--baseline');parser.add_argument('--input-json');parser.add_argument('--confirm-account');parser.add_argument('--output',default='human-task-output');args=parser.parse_args();c=json.loads((Path(__file__).resolve().parent/'A2I-CONFIG.json').read_text())
    if args.start:
        require(args.baseline and args.input_json,'Approved baseline and input JSON file required')
        with Path(args.input_json).open('rb') as source:raw=source.read(65537)
        require(len(raw)<=65536,'Input exceeds qualified64KiB limit');baseline=json.loads(Path(args.baseline).read_text());result=start(c,raw.decode('utf8'),baseline,args.confirm_account,args.output)
    else:
        require(not args.baseline and not args.input_json and not args.confirm_account,'Payload/baseline/confirmation require --start')
        if args.capture_baseline:capture(c,args.capture_baseline);result={'baseline':args.capture_baseline,'taskStarted':False}
        elif args.status:result=status(c)
        else:
            snapshot(c);result={'flowArn':c['flow'],'workteamArn':c['workteam'],'metadataInspected':True,'recipientMembershipOrAuthorizationProven':False,'taskStarted':False}
    print(json.dumps(result,indent=2))
`;
