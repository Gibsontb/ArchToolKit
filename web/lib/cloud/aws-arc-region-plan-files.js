export const arcRegionPlanGuide=`# Reviewed ASG capacity recovery plan

1. This creates a NEW active/passive Region Switch plan for two existing same-account launch-template ASGs in qualified US commercial regions. Each activation workflow pauses for a separate human approval role, then increases ASG capacity and waits for associated ALB/NLB target health. It does not start a plan, approve a step, switch DNS/traffic, promote a database, scale down, delete an ASG or complete a workload migration. Terraform checks identity only. Run the exported SDK program separately after review. Existing raw Region Switch resource forms remain available for other designs.
2. Approve the actual classification/handling, civilian/DoD/State boundary, DT product approval/exception, SSP/ATO, CDM/DoDIN applicability, cryptographic path and retained role/ASG metadata. Commercial plan control uses us-east-1 even when both workload regions differ; plan ARNs are global and do not prove regional residency. The plan can be replicated to its configured regions. No GovCloud/FIPS/classified qualification is claimed by this recipe. APIs read role trust metadata and group tags, names, subnet/target/configuration metadata transiently; selected snapshots omit trust documents, tags, user data and instance identities. Review actual recipients, control plane and retention separately.
3. Prepare two approved existing roles: plan execution and distinct human approval. Verify actual service trust, scoped ASG permissions, approver access and operator iam:PassRole with the identity/security owners. GetRole identity checks do not prove effective trust, permissions, separation of people or an authorization boundary. Review the primary execution-block policies, restrict updates to the two ASGs and grant only needed read/metric/target-health actions; no role or IAM policy is created here. Do not attach broad administration to make a test pass.
4. Both ASGs must use existing literal launch templates and modern target groups, have compatible instance-count capacity units, regular multi-AZ placement, valid capacity bounds and no Classic Load Balancer or mixed-instance policy in this lane. Review images/patches, networking, identity, storage, secrets, dependencies, quotas, reserved capacity, target type/health and the target maximum against actual source peak before execution. The plan's percent uses the other region's measured source over24hours, not RVTools vCPU/RAM or a fixed instance quote. CloudWatch mode in this recipe requires GroupInServiceInstances and GroupDesiredCapacity metrics already enabled at1Minute; this proves configuration only, not24hours of usable metric history. It adds metric cost; the client does not enable metrics.
5. Run python REGION-PLAN.py --capture-baseline approved-capacity-plan.json. It validates exact caller/roles/ASGs, selected metadata and absent plan name using paginated control-plane listing. Review the config-bound baseline and PLAN-REQUEST.json with owners in a coordinated change window. Min/max/desired, target groups, launch template, placement, metrics or role identity drift blocks creation; reads/name checks are not atomic locks and do not prove IAM or future capacity. The request is reconstructed from validated config: arbitrary Lambda/SSM/traffic/database actions, automatic triggers, alarms, reports, ungraceful configuration and edited payloads are rejected.
6. Run python REGION-PLAN.py --create --baseline approved-capacity-plan.json --confirm-account YOUR_ACCOUNT --confirm-name YOUR_NEW_PLAN_NAME --output fresh-plan-directory. It rechecks prerequisites/name absence, writes INTENT.json to a fresh directory and makes ONE no-retry CreatePlan call through arc-region-switch-control-plane.us-east-1.api.aws with us-east-1 signing. No StartPlanExecution or approval API is called. ACCEPTED.json requires an exact owned global plan ARN/name and matching requested workflows/configuration/version. Creation alone is not capacity, role permission, plan evaluation or recovery proof. On a lost response or missing receipt, preserve intent and reconcile the name in the console/control API before retrying; do not create another name to evade uncertainty.
7. Run python REGION-PLAN.py --verify-plan --receipt fresh-plan-directory/ACCEPTED.json to independently re-read the exact plan configuration and surface version changes. This is a control-plane check, not execution/readiness acceptance. Review actual plan evaluation warnings and resource/role access before any separately approved graceful execution from the region being activated. The first workflow step then waits for a human using the configured approval role. This export does not start or approve execution. RTO is an objective, not a timeout or measured guarantee. Advisory quota checks/automatic triggers are not enabled by this recipe; perform real quota/capacity review separately.
8. On execution, this compute block can change ASG minimum/desired counts and increase billing; it does not reduce capacity. Target-health waiting does not validate application/data correctness and is skipped by AWS if no supported targets exist, so this recipe rejects empty/Classic target attachments at setup. Reconcile later IaC/scaling controllers to prevent unintended reversals. Complete replication, writer fencing, dependency, traffic/DNS, application/data validation and rollback/failback procedures as separate reviewed work. Price current Region Switch usage, EC2/EBS/network/target-group/monitoring, duplicate capacity and overlap using actual quotes/rates; no fixed price or guaranteed savings is supplied.

References verified November29,2026:
- https://docs.aws.amazon.com/arc-region-switch/latest/api/API_CreatePlan.html
- https://docs.aws.amazon.com/arc-region-switch/latest/api/API_Plan.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/data-and-control-planes-rs.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/aws-regions-rs.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/ec2-auto-scaling-block.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/manual-approval-block.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/security_iam_region_switch_ec2_autoscaling.html

## Regional evaluation report

After creation, run python EVALUATE-REGION.py --receipt fresh-plan-directory/ACCEPTED.json --target-region YOUR_CONFIGURED_WORKLOAD_REGION --approve-metadata-retention --output fresh-evaluation-directory. Use one of the plan's two exact regions. This companion calls regional STS, GetPlanInRegion and paginated GetPlanEvaluationStatus through the selected region's data endpoint, not the us-east-1 control endpoint. It does not require a live IAM/ASG/control-plane metadata scan and never starts or approves an execution. Obtain the approved identity's exact regional read permissions separately.

EVALUATION.json and EVALUATION.md contain current recipe/configuration match, vendor state, evaluated/current version, observation/evaluation timestamps, freshness display and selected active/resolved warning metadata. The default60minute freshness display can be changed with --max-evaluation-age-minutes (1–1440); this is not a government/agency policy decision or authorization. Pending/unknown, stale, future-clock or older-version evaluation is shown explicitly. A passed vendor evaluation does not prove application recovery, available capacity, effective permissions or data integrity. Plan/version changes across the read or inconsistent warning pages prevent a report rather than mixing observations.

Warnings can contain sensitive resource, step and free-text details. Explicitly approve retained selected metadata; free-text warning messages are omitted by default and represented by fingerprints. To retain them, add BOTH --retain-warning-messages and --approve-warning-message-retention after owner handling approval. They are written as literal fenced JSON in Markdown, not executable instructions or markup. The client reads messages transiently even when omitted. Unknown resource boundaries require separate approved service-console review. Protect the exclusively created report directory and review actual console messages when needed; a hash is not an explanation or a signed approval record.

https://docs.aws.amazon.com/arc-region-switch/latest/api/API_GetPlanInRegion.html
https://docs.aws.amazon.com/arc-region-switch/latest/api/API_GetPlanEvaluationStatus.html

## Observe an existing execution

After an authorized operator separately starts the plan through the approved AWS console or existing operating procedure, run python OBSERVE-EXECUTION.py --receipt fresh-plan-directory/ACCEPTED.json --query-region YOUR_EXECUTION_REGION --execution-id YOUR_REGION/EXACT_SIXTEEN_HEX_ID --approve-metadata-retention --output fresh-execution-report-directory. This qualified reader accepts an execution ID prefixed by one configured workload region and queries that same region's data endpoint. Other identifier formats or executions unavailable there require approved console review; a failed read is not evidence of absence. Use the approved identity and scoped regional arc-region-switch:GetPlanExecution access agreed with the identity owner. STS GetCallerIdentity requires no IAM permission and its identity result does not establish service access; no policy is created here.

EXECUTION.json and EXECUTION.md show the returned execution region, service action/mode/state, execution plan version, timestamps and each returned step's status/mode/times. The embedded execution plan must match this exact two-ASG recipe and global ARN. Historical recipe-matching versions are displayed with a changed-since-creation flag; this is not a claim about the current deployed plan version. The queried region, execution-ID prefix and returned execution region remain separate metadata fields. No assumption that every listed step ran is made; expected missing steps are explicit. Actions without a matching configured workflow are marked workflowMatched false. Unknown step/configuration/owner/version or inconsistent pages prevent a report. Initial-page recheck detects observed changes but is not an atomic snapshot.

Pending approval, failed, paused, canceled, timed out, completed-with-exceptions, skipped and ungraceful states remain visible. A completed vendor state is never application/traffic/data/capacity acceptance. This plan has no traffic/database migration or application health alarms. Verify actual capacity, target health, application transactions, dependent systems and integrity using the separate approved recovery checklist. No Start/Approve/Resume/Cancel/Update/Skip/Failback call is included. Approvals and any incident action remain with authorized operators; the reader never resolves a pending approval automatically. Raw execution comments, generated report URLs and vendor calculated recovery-time claims are omitted; protect retained plan/execution/step identifiers under approved handling and retention rules.

https://docs.aws.amazon.com/arc-region-switch/latest/api/API_GetPlanExecution.html
https://docs.aws.amazon.com/arc-region-switch/latest/api/API_StepState.html
`;
export const arcRegionPlanProgram=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config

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
    regions=('us-east-1','us-east-2','us-west-1','us-west-2')
    if c.get('approved') is not True or c.get('primary') not in regions or c.get('secondary') not in regions or c['primary']==c['secondary'] or not re.fullmatch(r'[0-9]{12}',c.get('account','')):raise ValueError('Approved exact owner/two qualified regions required')
    if not re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,30}[A-Za-z0-9])?',c.get('name','')):raise ValueError('Invalid new plan name')
    for key,region in [('primaryAsg',c['primary']),('secondaryAsg',c['secondary'])]:
        if not re.fullmatch(re.escape('arn:aws:autoscaling:'+region+':'+c['account']+':autoScalingGroup:')+r'[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:autoScalingGroupName/[A-Za-z0-9][A-Za-z0-9_.-]{0,127}',c.get(key,'')):raise ValueError('Exact owned regional simple-name ASG ARN required')
    for key in ('executionRole','approvalRole'):
        if not re.fullmatch(re.escape('arn:aws:iam::'+c['account']+':role/')+r'[A-Za-z0-9+=,.@_/-]*[A-Za-z0-9+=,.@_-]',c.get(key,'')):raise ValueError('Exact owned existing role ARN required')
    if c['executionRole']==c['approvalRole']:raise ValueError('Separate execution/approval roles required')
    if type(c.get('percent')) is not int or c['percent'] not in (50,75,100,125,150,200) or c.get('monitor') not in ('sampledMaxInLast24Hours','autoscalingMaxInLast24Hours'):raise ValueError('Unqualified capacity settings')
    for key,maximum in [('approvalTimeout',240),('scaleTimeout',240),('rto',10080)]:
        if type(c.get(key)) is not int or not 1<=c[key]<=maximum:raise ValueError('Invalid timeout/objective')

def request_for(c):
    validate(c)
    return {'name':c['name'],'regions':[c['primary'],c['secondary']],'primaryRegion':c['primary'],'recoveryApproach':'activePassive','executionRole':c['executionRole'],'recoveryTimeObjectiveMinutes':c['rto'],'serviceQuotaChecksEnabled':False,'workflows':[{'workflowTargetAction':'activate','workflowTargetRegion':region,'steps':[{'name':'approve-capacity-change','executionBlockType':'ManualApproval','executionBlockConfiguration':{'executionApprovalConfig':{'approvalRole':c['approvalRole'],'timeoutMinutes':c['approvalTimeout']}}},{'name':'increase-asg-capacity','executionBlockType':'EC2AutoScaling','executionBlockConfiguration':{'ec2AsgCapacityIncreaseConfig':{'asgs':[{'arn':c['primaryAsg']},{'arn':c['secondaryAsg']}],'targetPercent':c['percent'],'capacityMonitoringApproach':c['monitor'],'timeoutMinutes':c['scaleTimeout'],'waitELBTargetGroupHealthy':'enabled'}}}]} for region in (c['primary'],c['secondary'])]}

def clients(c,session=None):
    validate(c);session=session or boto3.Session(region_name=c['primary'])
    def client(name,region,endpoint):return session.client(name,config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}),endpoint_url=endpoint)
    return {'sts':client('sts',c['primary'],'https://sts.'+c['primary']+'.amazonaws.com'),'iam':client('iam','us-east-1','https://iam.amazonaws.com'),'plan':client('arc-region-switch','us-east-1','https://arc-region-switch-control-plane.us-east-1.api.aws'),'asgs':{region:client('autoscaling',region,'https://autoscaling.'+region+'.amazonaws.com') for region in (c['primary'],c['secondary'])}}

def caller(c,api):
    identity=api['sts'].get_caller_identity()
    if identity.get('Account')!=c['account'] or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Unexpected caller account/partition')

def absent_name(c,api):
    tokens=set();token=None
    while True:
        page=api['plan'].list_plans(**({'nextToken':token} if token else {}))
        for item in page.get('plans',[]):
            if not re.fullmatch(r'[A-Za-z0-9](?:[A-Za-z0-9-]{0,30}[A-Za-z0-9])?',item.get('name','')) or not re.fullmatch(r'[0-9]{12}',item.get('owner','')) or not re.fullmatch(re.escape('arn:aws:arc-region-switch::'+item['owner']+':plan/'+item['name']+':')+r'[a-z0-9]{6}',item.get('arn','')):raise ValueError('Incomplete plan listing; cannot establish name availability')
            if item['name']==c['name']:raise ValueError('Plan name already visible; use separate existing-plan management')
        token=page.get('nextToken')
        if not token:break
        if not isinstance(token,str) or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated plan pagination')
        tokens.add(token)

def inspect(c,api):
    validate(c);caller(c,api);roles=[];groups=[]
    for key in ('executionRole','approvalRole'):
        role=api['iam'].get_role(RoleName=c[key].rsplit('/',1)[1]).get('Role',{})
        if role.get('Arn')!=c[key] or not isinstance(role.get('RoleId'),str) or not role['RoleId'] or not isinstance(role.get('CreateDate'),datetime.datetime) or role['CreateDate'].tzinfo is None:raise ValueError('Unexpected owned role identity')
        roles.append({'arn':role['Arn'],'id':role['RoleId'],'created':role['CreateDate']})
    for key,region in [('primaryAsg',c['primary']),('secondaryAsg',c['secondary'])]:
        name=c[key].split(':autoScalingGroupName/')[1];rows=api['asgs'][region].describe_auto_scaling_groups(AutoScalingGroupNames=[name]).get('AutoScalingGroups',[])
        if len(rows)!=1:raise ValueError('Require one exact existing ASG')
        group=rows[0];template=group.get('LaunchTemplate',{});targets=group.get('TargetGroupARNs',[]);zones=group.get('AvailabilityZones',[])
        if group.get('AutoScalingGroupARN')!=c[key] or group.get('AutoScalingGroupName')!=name or not isinstance(group.get('CreatedTime'),datetime.datetime) or group['CreatedTime'].tzinfo is None:raise ValueError('Unexpected ASG creation identity')
        if group.get('MixedInstancesPolicy') or group.get('LaunchConfigurationName') or group.get('LoadBalancerNames') or group.get('DesiredCapacityType','units')!='units':raise ValueError('Only launch-template instance-unit ASGs with modern target groups are qualified')
        if not re.fullmatch(r'lt-(?:[0-9a-f]{8}|[0-9a-f]{17})',template.get('LaunchTemplateId','')) or not re.fullmatch(r'[1-9][0-9]*',template.get('Version','')):raise ValueError('Pin an existing numeric launch-template version')
        if len(zones)<2 or len(set(zones))!=len(zones) or any(not re.fullmatch(re.escape(region)+r'[a-z]',zone) for zone in zones):raise ValueError('Require regular multi-AZ ASGs')
        if not targets or len(set(targets))!=len(targets) or any(not re.fullmatch(re.escape('arn:aws:elasticloadbalancing:'+region+':'+c['account']+':targetgroup/')+r'[A-Za-z0-9-]{1,32}/[0-9a-f]{16}',arn) for arn in targets):raise ValueError('Require exact same-account/region modern target groups')
        subnets=group.get('VPCZoneIdentifier','').split(',')
        if len(subnets)<2 or len(set(subnets))!=len(subnets) or any(not re.fullmatch(r'subnet-(?:[0-9a-f]{8}|[0-9a-f]{17})',subnet) for subnet in subnets):raise ValueError('Require literal multi-subnet VPC placement')
        bounds=[group.get(field) for field in ('MinSize','DesiredCapacity','MaxSize')]
        if any(type(n) is not int for n in bounds) or not 0<=bounds[0]<=bounds[1]<=bounds[2] or bounds[2]<1:raise ValueError('Invalid capacity bounds')
        metrics=sorted([{'name':item.get('Metric'),'granularity':item.get('Granularity')} for item in group.get('EnabledMetrics',[])],key=lambda item:str(item['name']))
        if c['monitor']=='autoscalingMaxInLast24Hours' and not all({'name':name,'granularity':'1Minute'} in metrics for name in ('GroupInServiceInstances','GroupDesiredCapacity')):raise ValueError('Recipe requires existing one-minute in-service/desired group metrics')
        groups.append({'arn':c[key],'created':group['CreatedTime'],'region':region,'bounds':bounds,'template':{'id':template['LaunchTemplateId'],'version':template['Version']},'targets':sorted(targets),'zones':sorted(zones),'subnets':sorted(subnets),'metrics':metrics})
    if groups[0]['bounds'][1]<1:raise ValueError('Primary ASG must currently have nonzero desired capacity; future measured source peak still requires separate review')
    absent_name(c,api)
    return json.loads(encoded({'roles':roles,'groups':groups}))

def normalize(value):
    if isinstance(value,dict):
        return {key:sorted([normalize(item) for item in child],key=lambda item:item['arn']) if key=='asgs' else sorted([normalize(item) for item in child],key=lambda item:item['workflowTargetRegion']) if key=='workflows' else sorted(child) if key=='regions' else normalize(child) for key,child in value.items() if child is not None}
    if isinstance(value,list):return [normalize(item) for item in value]
    return value

def verify_plan(c,request,plan):
    if plan.get('owner')!=c['account'] or not re.fullmatch(re.escape('arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':')+r'[a-z0-9]{6}',plan.get('arn','')):raise ValueError('Unexpected owned GLOBAL plan ARN/name')
    if any(plan.get(key) for key in ('triggers','associatedAlarms','reportConfiguration')):raise ValueError('Unexpected automatic triggers/alarms/report configuration')
    observed={key:plan.get(key) for key in request}
    if encoded(normalize(observed))!=encoded(normalize(request)) or not isinstance(plan.get('version'),str) or not plan['version'].strip():raise ValueError('Returned plan differs or has no usable version')
    return {'arn':plan['arn'],'version':plan['version'],'executionRequestedByClient':False,'applicationVerified':False}

def write(path,value):
    with Path(path).open('xb') as target:target.write(encoded(value)+b'\n')

def run(c,request,args,api):
    validate(c)
    if encoded(request)!=encoded(request_for(c)):raise ValueError('Edited/unqualified plan request; regenerate and review config')
    binding=hashlib.sha256(encoded({'config':c,'request':request})).hexdigest()
    if args.verify_plan:
        caller(c,api)
        if not args.receipt:raise ValueError('Original accepted receipt required')
        receipt=load(args.receipt)
        if receipt.get('bindingSha256')!=binding or not isinstance(receipt.get('plan'),dict):raise ValueError('Receipt/config mismatch')
        arn=receipt['plan'].get('arn','')
        if not re.fullmatch(re.escape('arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':')+r'[a-z0-9]{6}',arn):raise ValueError('Unexpected receipt plan scope')
        plan=api['plan'].get_plan(arn=arn).get('plan',{});result=verify_plan(c,request,plan)
        return {**result,'state':'PLAN_CONFIGURATION_ONLY','versionChangedSinceCreation':result['version']!=receipt['plan'].get('version')}
    if args.create and (args.confirm_account!=c['account'] or args.confirm_name!=c['name']):raise ValueError('Exact account/new-name confirmation required')
    snapshot=inspect(c,api)
    if args.capture_baseline:
        write(args.capture_baseline,{'bindingSha256':binding,'snapshot':snapshot});return {'state':'BASELINE_CAPTURED','executionRequestedByClient':False}
    if not args.create or not args.baseline or not args.output:raise ValueError('Explicit create, reviewed baseline and fresh output required')
    baseline=load(args.baseline)
    if baseline.get('bindingSha256')!=binding or baseline.get('snapshot')!=snapshot:raise ValueError('Observed config/prerequisite drift')
    out=Path(args.output);out.mkdir(parents=False,exist_ok=False);write(out/'INTENT.json',{'bindingSha256':binding,'request':request,'snapshotSha256':hashlib.sha256(encoded(snapshot)).hexdigest(),'executionRequestedByClient':False})
    try:response=api['plan'].create_plan(**request)
    except Exception:raise RuntimeError('Plan creation outcome uncertain. Reconcile recorded name/intent before any retry.') from None
    if response.get('ResponseMetadata',{}).get('HTTPStatusCode')!=200:raise ValueError('Missing successful plan-creation transport receipt; reconcile actual state')
    result=verify_plan(c,request,response.get('plan',{}));write(out/'ACCEPTED.json',{'bindingSha256':binding,'plan':result})
    return {**result,'state':'PLAN_CREATED_NOT_EXECUTED_OR_RECOVERY_VERIFIED'}

def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group(required=True);mode.add_argument('--capture-baseline');mode.add_argument('--create',action='store_true');mode.add_argument('--verify-plan',action='store_true')
    parser.add_argument('--baseline');parser.add_argument('--receipt');parser.add_argument('--confirm-account');parser.add_argument('--confirm-name');parser.add_argument('--output');args=parser.parse_args();root=Path(__file__).resolve().parent
    c=load(root/'REGION-PLAN-CONFIG.json');request=load(root/'PLAN-REQUEST.json');print(json.dumps(run(c,request,args,clients(c)),sort_keys=True))

if __name__=='__main__':main()
`;
