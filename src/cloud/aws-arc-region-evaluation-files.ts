/** Regional read-only evaluation report. Never starts, approves or changes a plan. */
export const arcRegionEvaluationProgram=String.raw`import argparse,datetime,hashlib,json,re,runpy
from pathlib import Path
import boto3
from botocore.config import Config

def clients(target,session=None):
    session=session or boto3.Session(region_name=target);cfg=Config(region_name=target,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {'sts':session.client('sts',config=cfg,endpoint_url='https://sts.'+target+'.amazonaws.com'),'plan':session.client('arc-region-switch',config=cfg,endpoint_url='https://arc-region-switch.'+target+'.api.aws')}

def collect(c,request,receipt,args,helper,session=None,now=None):
    helper['validate'](c)
    if args.target_region not in (c['primary'],c['secondary']):raise ValueError('Use one of the exact configured workload regions')
    if not args.approve_metadata_retention or args.retain_warning_messages and not args.approve_warning_message_retention:raise ValueError('Approve selected metadata and separately approve any warning-message retention')
    if type(args.max_evaluation_age_minutes) is not int or not 1<=args.max_evaluation_age_minutes<=1440:raise ValueError('Use a display freshness threshold of1–1440minutes; it is not authorization')
    if helper['encoded'](request)!=helper['encoded'](helper['request_for'](c)):raise ValueError('Edited/unqualified plan request')
    binding=hashlib.sha256(helper['encoded']({'config':c,'request':request})).hexdigest()
    if receipt.get('bindingSha256')!=binding or not isinstance(receipt.get('plan'),dict):raise ValueError('Receipt/configuration mismatch')
    saved=receipt['plan'];arn=saved.get('arn','')
    if not re.fullmatch(re.escape('arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':')+r'[a-z0-9]{6}',arn):raise ValueError('Unexpected owned GLOBAL receipt ARN')
    api=clients(args.target_region,session)
    def read(method,**kwargs):
        try:return getattr(api['plan'],method)(**kwargs)
        except Exception:raise RuntimeError('Regional metadata read failed; no recovery/readiness conclusion can be made') from None
    try:helper['caller'](c,api)
    except Exception:raise RuntimeError('Caller metadata did not establish the approved owner; no report created') from None
    before=read('get_plan_in_region',arn=arn).get('plan',{});plan=helper['verify_plan'](c,request,before);version=plan['version'];tokens=set();token=None;header=None;warnings={};retained_bytes=0
    while True:
        page=read('get_plan_evaluation_status',planArn=arn,**({'nextToken':token} if token else {}))
        state=page.get('evaluationState');last_version=page.get('lastEvaluatedVersion');last_time=page.get('lastEvaluationTime')
        if page.get('planArn')!=arn or page.get('region')!=args.target_region or state not in ('passed','actionRequired','pendingEvaluation','unknown'):raise ValueError('Unexpected regional evaluation scope/state')
        if last_time is not None and (not isinstance(last_time,datetime.datetime) or last_time.tzinfo is None):raise ValueError('Unexpected evaluation timestamp')
        if state in ('passed','actionRequired') and (not isinstance(last_version,str) or not last_version.strip() or last_time is None):raise ValueError('Completed evaluation lacks version/time evidence')
        current={'state':state,'lastVersion':last_version,'lastTime':last_time}
        if header is not None and helper['encoded'](current)!=helper['encoded'](header):raise ValueError('Evaluation changed across pages; rerun for a consistent observation')
        header=current
        for item in page.get('warnings',[]):
            message=item.get('warningMessage');status=item.get('warningStatus');updated=item.get('warningUpdatedTime');warn_version=item.get('version');resource=item.get('resourceArn')
            if not isinstance(message,str) or status not in ('active','resolved') or not isinstance(warn_version,str) or not warn_version.strip() or not isinstance(updated,datetime.datetime) or updated.tzinfo is None:raise ValueError('Unexpected warning metadata')
            if resource:
                parts=resource.split(':',5)
                if len(parts)!=6 or parts[0:2]!=['arn','aws'] or parts[4]!=c['account'] or parts[3] not in ('',c['primary'],c['secondary'],'us-east-1'):raise ValueError('Warning references an unqualified resource boundary; review through the approved service console')
            message_hash=hashlib.sha256(message.encode('utf-8')).hexdigest();row={'version':warn_version,'status':status,'updated':updated,'step':item.get('stepName'),'resource':resource,'workflow':item.get('workflow'),'messageSha256':message_hash}
            if args.retain_warning_messages:row['message']=message
            identity=hashlib.sha256(helper['encoded']({key:row[key] for key in ('version','step','resource','workflow','messageSha256')})).hexdigest()
            if identity in warnings:
                if helper['encoded'](warnings[identity])!=helper['encoded'](row):raise ValueError('Conflicting duplicate warning; observation is not atomic')
            else:
                warnings[identity]=row;retained_bytes+=len(helper['encoded'](row))
            if len(warnings)>5000 or retained_bytes>4*1024*1024:raise ValueError('Bounded report limit reached; use an approved service-console review')
        token=page.get('nextToken')
        if not token:break
        if not isinstance(token,str) or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated/excessive evaluation pagination')
        tokens.add(token)
    after=helper['verify_plan'](c,request,read('get_plan_in_region',arn=arn).get('plan',{}))
    if after['version']!=version:raise ValueError('Plan version changed during evaluation read; no consistent report created')
    now=now or datetime.datetime.now(datetime.timezone.utc)
    if now.tzinfo is None:raise ValueError('Observation time must be timezone-aware')
    age=(now-header['lastTime']).total_seconds() if header['lastTime'] is not None else None
    freshness='unknown' if age is None else 'clock-skew' if age<0 else 'recent' if age<=args.max_evaluation_age_minutes*60 else 'stale'
    rows=sorted(warnings.values(),key=lambda row:(row['status'],str(row['step']),str(row['resource']),row['messageSha256']))
    return {'scope':'REGIONAL_SERVICE_EVALUATION_ONLY','planArn':arn,'queriedRegion':args.target_region,'observedAt':now,'planVersion':version,'versionChangedSinceCreation':version!=saved.get('version'),'evaluationState':header['state'],'lastEvaluatedVersion':header['lastVersion'],'lastEvaluationTime':header['lastTime'],'evaluationMatchesCurrentVersion':header['lastVersion']==version,'freshnessDisplayThresholdMinutes':args.max_evaluation_age_minutes,'freshness':freshness,'activeWarnings':sum(row['status']=='active' for row in rows),'resolvedWarnings':sum(row['status']=='resolved' for row in rows),'warnings':rows,'warningMessagesRetained':args.retain_warning_messages,'applicationVerified':False,'recoveryVerified':False,'effectiveRolePermissionsProven':False,'capacityGuaranteed':False,'executionRequestedByClient':False}

def markdown(report):
    fence=chr(96)*3
    summary='# Regional plan evaluation observation\n\nThis reports service metadata only. Application recovery, capacity, effective role permissions, traffic and data integrity remain independently unverified. No execution was requested. Freshness and passed evaluation are not an authorization or recovery guarantee.\n\n'
    # Versions and other service-derived fields are also untrusted display data, not Markdown.
    literal=json.dumps(report,sort_keys=True,indent=2,default=lambda value:value.isoformat()).replace(chr(96),'\\u0060')
    return summary+'## Selected evaluation and warning metadata\n\n'+fence+'json\n'+literal+'\n'+fence+'\n'

def write_report(path,report,helper):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'EVALUATION.json').open('xb') as target:target.write(helper['encoded'](report)+b'\n')
    with (directory/'EVALUATION.md').open('x',encoding='utf-8') as target:target.write(markdown(report))

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--receipt',required=True);parser.add_argument('--target-region',required=True);parser.add_argument('--output',required=True);parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--retain-warning-messages',action='store_true');parser.add_argument('--approve-warning-message-retention',action='store_true');parser.add_argument('--max-evaluation-age-minutes',type=int,default=60);args=parser.parse_args()
    if not args.approve_metadata_retention or args.retain_warning_messages and not args.approve_warning_message_retention:raise ValueError('Explicit metadata/message retention approval required')
    if Path(args.output).exists():raise FileExistsError('Use a fresh report directory')
    root=Path(__file__).resolve().parent;helper=runpy.run_path(str(root/'REGION-PLAN.py'));c=helper['load'](root/'REGION-PLAN-CONFIG.json');request=helper['load'](root/'PLAN-REQUEST.json');receipt=helper['load'](args.receipt)
    report=collect(c,request,receipt,args,helper);write_report(args.output,report,helper)
    print('Regional service evaluation report written. No execution, application recovery, capacity or authorization has been verified.')

if __name__=='__main__':main()
`;
