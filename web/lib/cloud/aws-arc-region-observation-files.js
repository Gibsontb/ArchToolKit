/** Reads an explicitly selected existing execution; never starts or approves one. */
export const arcRegionObservationProgram=String.raw`import argparse,datetime,hashlib,json,re,runpy
from pathlib import Path
import boto3
from botocore.config import Config

EXECUTION_STATES=('inProgress','pausedByFailedStep','pausedByOperator','completed','completedWithExceptions','canceled','planExecutionTimedOut','pendingManualApproval','failed','pending','completedMonitoringApplicationHealth')
STEP_STATES=('notStarted','running','failed','completed','canceled','skipped','pendingApproval')

def clients(region,session=None):
    session=session or boto3.Session(region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {'sts':session.client('sts',config=cfg,endpoint_url='https://sts.'+region+'.amazonaws.com'),'plan':session.client('arc-region-switch',config=cfg,endpoint_url='https://arc-region-switch.'+region+'.api.aws')}

def collect(c,request,receipt,args,helper,session=None,now=None):
    helper['validate'](c)
    if not args.approve_metadata_retention:raise ValueError('Explicit execution/step metadata retention approval required')
    if args.query_region not in (c['primary'],c['secondary']):raise ValueError('Choose an exact configured workload region')
    if not re.fullmatch(re.escape(args.query_region)+r'/[0-9a-fA-F]{16}',args.execution_id):raise ValueError('Use the exact regional execution ID and matching query region; other execution formats require console review')
    if helper['encoded'](request)!=helper['encoded'](helper['request_for'](c)):raise ValueError('Edited/unqualified plan request')
    binding=hashlib.sha256(helper['encoded']({'config':c,'request':request})).hexdigest()
    if receipt.get('bindingSha256')!=binding or not isinstance(receipt.get('plan'),dict):raise ValueError('Original plan receipt/configuration mismatch')
    saved=receipt['plan'];arn=saved.get('arn','')
    if not re.fullmatch(re.escape('arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':')+r'[a-z0-9]{6}',arn):raise ValueError('Unexpected owned GLOBAL receipt ARN')
    api=clients(args.query_region,session)
    try:helper['caller'](c,api)
    except Exception:raise RuntimeError('Caller did not establish approved owner; no report created') from None
    def read(token=None):
        try:return api['plan'].get_plan_execution(planArn=arn,executionId=args.execution_id,maxResults=100,**({'nextToken':token} if token else {}))
        except Exception:raise RuntimeError('Execution metadata read failed; use the approved console to reconcile the exact plan/execution') from None
    def time(value,required=False):
        if value is None and not required:return None
        if not isinstance(value,datetime.datetime) or value.tzinfo is None:raise ValueError('Unexpected execution timestamp')
        return value
    def selected(page):
        if page.get('planArn')!=arn or page.get('executionId')!=args.execution_id or page.get('executionRegion') not in (c['primary'],c['secondary']):raise ValueError('Unexpected execution owner/identifier/region')
        if page.get('executionState') not in EXECUTION_STATES or page.get('executionAction') not in ('activate','deactivate','postRecovery') or page.get('mode') not in ('graceful','ungraceful'):raise ValueError('Unknown execution state/action/mode')
        plan=helper['verify_plan'](c,request,page.get('plan',{}))
        if plan['arn']!=arn or page.get('version')!=plan['version']:raise ValueError('Execution snapshot/version does not match the qualified plan recipe')
        start=time(page.get('startTime'),True);end=time(page.get('endTime'));updated=time(page.get('updatedAt'))
        if end is not None and end<start or updated is not None and updated<start:raise ValueError('Contradictory execution timestamps')
        head={key:page.get(key) for key in ('planArn','executionId','executionRegion','executionState','executionAction','mode','version')};head.update(startTime=start,endTime=end,updatedAt=updated)
        # Never retain raw plan contents, comments, generated-report URLs or vendor recovery-time claims.
        workflows=[flow for flow in request['workflows'] if flow['workflowTargetRegion']==page['executionRegion'] and flow['workflowTargetAction']==page['executionAction']]
        expected={step['name'] for flow in workflows for step in flow['steps']}
        rows=[]
        for item in page.get('stepStates',[]):
            name=item.get('name');status=item.get('status');mode=item.get('stepMode');begin=time(item.get('startTime'));finish=time(item.get('endTime'))
            if name not in expected or status not in STEP_STATES or mode not in (None,'graceful','ungraceful'):raise ValueError('Unknown step outside the qualified execution workflow')
            if begin is not None and begin<start or finish is not None and finish<start or begin is not None and finish is not None and finish<begin:raise ValueError('Contradictory step timestamps')
            rows.append({'name':name,'status':status,'mode':mode,'startTime':begin,'endTime':finish})
        return head,rows,expected
    tokens=set();token=None;header=None;steps={};first=None;expected=set()
    while True:
        page=read(token);head,rows,names=selected(page)
        if header is not None and helper['encoded'](head)!=helper['encoded'](header):raise ValueError('Execution changed during pagination; rerun observation')
        if first is None:first=helper['encoded']({'header':head,'steps':rows})
        header=head;expected=names
        for row in rows:
            name=row['name']
            if name in steps and helper['encoded'](steps[name])!=helper['encoded'](row):raise ValueError('Conflicting duplicate step; rerun observation')
            steps[name]=row
        token=page.get('nextToken')
        if not token:break
        if not isinstance(token,str) or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated/excessive execution pagination')
        tokens.add(token)
    # Recheck the first page after collecting steps. This detects observed drift, not an atomic service snapshot.
    final_head,final_rows,_=selected(read())
    if helper['encoded']({'header':final_head,'steps':final_rows})!=first:raise ValueError('Execution changed during observation; no mixed-state report created')
    now=now or datetime.datetime.now(datetime.timezone.utc);time(now,True)
    rows=sorted(steps.values(),key=lambda row:row['name'])
    return {'scope':'EXISTING_EXECUTION_METADATA_ONLY','queriedRegion':args.query_region,'observedAt':now,**header,'versionChangedSinceCreation':header['version']!=saved.get('version'),'steps':rows,'expectedStepsNotReturned':sorted(expected-set(steps)),'workflowMatched':bool(expected),'manualApprovalPendingObserved':header['executionState']=='pendingManualApproval' or any(row['status']=='pendingApproval' for row in rows),'skippedOrUngracefulObserved':header['mode']=='ungraceful' or any(row['status']=='skipped' or row['mode']=='ungraceful' for row in rows),'commentsAndGeneratedReportLocationsRetained':False,'applicationVerified':False,'recoveryVerified':False,'capacityGuaranteed':False,'executionRequestedByClient':False,'approvalRequestedByClient':False,'atomicSnapshotGuaranteed':False}

def write_report(path,report,helper):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'EXECUTION.json').open('xb') as target:target.write(helper['encoded'](report)+b'\n')
    # All service-derived text is literal JSON, including version values and step metadata.
    literal=json.dumps(report,sort_keys=True,indent=2,default=lambda value:value.isoformat()).replace(chr(96),'\\u0060');fence=chr(96)*3
    text='# Existing plan execution observation\n\nService status and step metadata only. Completion does not prove application recovery, traffic, data integrity, capacity or authorization. Missing steps are not completed steps. Reads are not atomic. No execution, approval, resume, cancellation, skip, failback or other change was requested.\n\n'+fence+'json\n'+literal+'\n'+fence+'\n'
    with (directory/'EXECUTION.md').open('x',encoding='utf-8') as target:target.write(text)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--receipt',required=True);parser.add_argument('--query-region',required=True);parser.add_argument('--execution-id',required=True);parser.add_argument('--output',required=True);parser.add_argument('--approve-metadata-retention',action='store_true');args=parser.parse_args()
    if not args.approve_metadata_retention:raise ValueError('Explicit metadata retention approval required')
    if Path(args.output).exists():raise FileExistsError('Use a fresh report directory')
    root=Path(__file__).resolve().parent;helper=runpy.run_path(str(root/'REGION-PLAN.py'));c=helper['load'](root/'REGION-PLAN-CONFIG.json');request=helper['load'](root/'PLAN-REQUEST.json');receipt=helper['load'](args.receipt)
    report=collect(c,request,receipt,args,helper);write_report(args.output,report,helper);print(json.dumps({'state':'EXECUTION_OBSERVATION_WRITTEN','executionState':report['executionState'],'executionRequestedByClient':False}))

if __name__=='__main__':main()
`;
