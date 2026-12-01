/** Regional evaluation read/report with actual SDK models and dummy credentials; no AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_REGION_PLAN_SERVICE as b,ARC_PLAN_REGIONS} from '../src/cloud/aws-arc-region-plan-service.ts';import {arcRegionEvaluationProgram} from '../src/cloud/aws-arc-region-evaluation-files.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-region-evaluation-')),variants=[];const account='123456789012';
for(const primary of ARC_PLAN_REGIONS)for(const secondary of ARC_PLAN_REGIONS.filter(region=>region!==primary)){
 const asg=(region,name)=>'arn:aws:autoscaling:'+region+':'+account+':autoScalingGroup:12345678-abcd-4bcd-8bcd-123456789abc:autoScalingGroupName/'+name;
 const r=b.build({...defaultValues(b),aws_region:primary,secondary,account,name:'approved-capacity',primaryAsg:asg(primary,'approved-primary'),secondaryAsg:asg(secondary,'approved-secondary'),executionRole:'arn:aws:iam::'+account+':role/ApprovedExecution',approvalRole:'arn:aws:iam::'+account+':role/ApprovedHuman',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'REGION-PLAN.py'),r.files['REGION-PLAN.py']);variants.push({c:JSON.parse(r.files['REGION-PLAN-CONFIG.json']),request:JSON.parse(r.files['PLAN-REQUEST.json'])});
}
writeFileSync(join(work,'EVALUATE-REGION.py'),arcRegionEvaluationProgram);writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'EVALUATE-REGION.py'));helper=runpy.run_path(str(root/'REGION-PLAN.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc);cache={};count=0;reports=0
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
    cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    cache[region]={'sts':s.client('sts',config=cfg,endpoint_url='https://sts.'+region+'.amazonaws.com'),'plan':s.client('arc-region-switch',config=cfg,endpoint_url='https://arc-region-switch.'+region+'.api.aws')}
    for operation in ('GetPlanInRegion','GetPlanEvaluationStatus'):
        c=cache[region]['plan'];assert not c.meta.service_model.operation_model(operation).static_context_parameters;assert c._ruleset_resolver.construct_endpoint(c.meta.service_model.operation_model(operation),{},{}).url=='https://arc-region-switch.'+region+'.api.aws'
class Session:
    def __init__(self,region_name):self.region=region_name
    def client(self,name,config,endpoint_url):
        assert name in ('sts','arc-region-switch') and config.region_name==self.region and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        assert endpoint_url==('https://sts.'+self.region+'.amazonaws.com' if name=='sts' else 'https://arc-region-switch.'+self.region+'.api.aws')
        return cache[self.region]['sts' if name=='sts' else 'plan']
def run(v,target=None,state='passed',retain=False,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(v['c']);request=copy.deepcopy(v['request']);target=target or c['secondary'];binding=m['hashlib'].sha256(helper['encoded']({'config':c,'request':request})).hexdigest();arn='arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':abc123';receipt={'bindingSha256':binding,'plan':{'arn':arn,'version':'1'}};plan={**copy.deepcopy(request),'arn':arn,'owner':c['account'],'version':'1'};after=copy.deepcopy(plan)
    output=root/('report-'+str(count));args=argparse.Namespace(target_region=target,approve_metadata_retention=True,retain_warning_messages=retain,approve_warning_message_retention=retain,max_evaluation_age_minutes=60)
    if scenario=='approval':args.approve_metadata_retention=False
    if scenario=='message-approval':args.retain_warning_messages=True;args.approve_warning_message_retention=False
    if scenario=='target':args.target_region='eu-west-1'
    if scenario=='age-input':args.max_evaluation_age_minutes=0
    if scenario=='receipt':receipt['bindingSha256']='wrong'
    if scenario=='edited-request':request['workflows'][0]['steps'].reverse()
    if scenario=='plan-owner':plan['owner']='000000000000'
    if scenario=='plan-drift':plan['workflows'][0]['steps'].reverse()
    if scenario=='plan-change':after['version']='2'
    if scenario=='version-change':plan['version']='2';after['version']='2'
    if scenario=='version-injection':plan['version']=after['version']='2'+chr(96)*3+'\n[external](https://example.invalid)'
    identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    header={'planArn':arn,'region':target,'evaluationState':state}
    if state in ('passed','actionRequired'):header.update(lastEvaluatedVersion=plan['version'],lastEvaluationTime=now-datetime.timedelta(minutes=5))
    if scenario=='stale':header['lastEvaluationTime']=now-datetime.timedelta(hours=2)
    if scenario=='future':header['lastEvaluationTime']=now+datetime.timedelta(minutes=5)
    if scenario=='evaluation-version':header['lastEvaluatedVersion']='0'
    if scenario=='scope':header['planArn']=arn.replace(c['account'],'000000000000')
    if scenario=='region':header['region']='eu-west-1'
    if scenario=='state':header['evaluationState']='INVALID'
    if scenario=='missing-time':del header['lastEvaluationTime']
    if scenario=='naive-time':header['lastEvaluationTime']=now.replace(tzinfo=None)
    message='SENSITIVE_WARNING '+chr(96)*3+'\n</script>[external](https://example.invalid)'
    warnings=[] if state in ('pendingEvaluation','unknown') else [{'version':plan['version'],'warningStatus':'active' if state=='actionRequired' else 'resolved','warningUpdatedTime':now,'warningMessage':message,'resourceArn':c['secondaryAsg'],'stepName':'increase-asg-capacity','workflow':{'action':'activate','name':'target-workflow'}}]
    if scenario=='foreign-warning':warnings[0]['resourceArn']=c['secondaryAsg'].replace(c['account'],'000000000000')
    if scenario=='warning-status':warnings[0]['warningStatus']='INVALID'
    if scenario=='warning-version':warnings[0]['version']=''
    if scenario=='warning-naive':warnings[0]['warningUpdatedTime']=now.replace(tzinfo=None)
    if scenario=='existing-output':output.mkdir();(output/'KEEP.txt').write_text('UNCHANGED')
    early=scenario in ('approval','message-approval','target','age-input','receipt','edited-request','existing-output') and cli or scenario in ('approval','message-approval','target','age-input','receipt','edited-request')
    a,b=Stubber(cache[target]['sts']),Stubber(cache[target]['plan']);eval_fail=scenario in ('scope','region','state','missing-time','naive-time','foreign-warning','warning-status','warning-version','warning-naive','pagination-cycle','pagination-race','conflict','denied')
    if not early:
        a.add_response('get_caller_identity',identity,{})
        if scenario!='account':
            b.add_response('get_plan_in_region',{'plan':plan},{'arn':arn})
            if scenario not in ('plan-owner','plan-drift'):
                if scenario=='denied':b.add_client_error('get_plan_evaluation_status',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ERROR',expected_params={'planArn':arn})
                elif scenario in ('pagination','pagination-cycle','pagination-race'):
                    b.add_response('get_plan_evaluation_status',{**header,'warnings':warnings,'nextToken':'page2'},{'planArn':arn})
                    second={**header,'warnings':copy.deepcopy(warnings)}
                    if scenario=='pagination-cycle':second['nextToken']='page2'
                    if scenario=='pagination-race':second['lastEvaluatedVersion']='2'
                    b.add_response('get_plan_evaluation_status',second,{'planArn':arn,'nextToken':'page2'})
                elif scenario=='conflict':
                    other=copy.deepcopy(warnings[0]);other['warningStatus']='active' if other['warningStatus']=='resolved' else 'resolved';b.add_response('get_plan_evaluation_status',{**header,'warnings':warnings+[other]},{'planArn':arn})
                else:b.add_response('get_plan_evaluation_status',{**header,'warnings':warnings},{'planArn':arn})
                if not eval_fail:b.add_response('get_plan_in_region',{'plan':after},{'arn':arn})
    expected=scenario in ('valid','stale','future','evaluation-version','version-change','version-injection','pagination')
    a.activate();b.activate();failure=None;before=sys.argv;old_session=boto3.Session
    try:
        try:
            if cli:
                (root/'REGION-PLAN-CONFIG.json').write_text(json.dumps(c));(root/'PLAN-REQUEST.json').write_text(json.dumps(request));path=root/('receipt-'+str(count)+'.json');path.write_text(json.dumps(receipt));boto3.Session=Session;sys.argv=['EVALUATE-REGION.py','--receipt',str(path),'--target-region',args.target_region,'--output',str(output)]+(['--approve-metadata-retention'] if args.approve_metadata_retention else []);m['main']();report=json.loads((output/'EVALUATION.json').read_text())
            else:
                report=m['collect'](c,request,receipt,args,helper,Session(target),now=now);m['write_report'](output,report,helper)
        except Exception as exc:failure=exc
        assert (failure is None)==expected,(scenario,state,retain,failure)
        if expected:
            assert report['scope']=='REGIONAL_SERVICE_EVALUATION_ONLY' and report['applicationVerified'] is False and report['capacityGuaranteed'] is False and report['executionRequestedByClient'] is False
            assert report['evaluationMatchesCurrentVersion']==(state in ('passed','actionRequired') and scenario!='evaluation-version')
            if not cli:assert report['freshness']==('unknown' if state in ('pendingEvaluation','unknown') else 'stale' if scenario=='stale' else 'clock-skew' if scenario=='future' else 'recent')
            assert report['versionChangedSinceCreation']==(scenario in ('version-change','version-injection'))
            text=(output/'EVALUATION.json').read_text();markdown=(output/'EVALUATION.md').read_text();assert markdown.count(chr(96)*3)==2
            assert ('SENSITIVE_WARNING' in text)==(retain and bool(warnings));assert ('SENSITIVE_WARNING' in markdown)==(retain and bool(warnings));assert len(report['warnings'])==len(warnings)
            reports+=1
        else:
            if scenario=='existing-output':assert (output/'KEEP.txt').read_text()=='UNCHANGED'
            else:assert not output.exists()
            if scenario=='denied':assert 'SENSITIVE_SERVICE_ERROR' not in str(failure) and failure.__suppress_context__
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:boto3.Session=old_session;sys.argv=before;a.deactivate();b.deactivate()
for v in variants:
    for target in (v['c']['primary'],v['c']['secondary']):
        for state in ('passed','actionRequired','pendingEvaluation','unknown'):
            for retain in (False,True):run(v,target,state,retain)
for scenario in ('approval','message-approval','target','age-input','receipt','edited-request','account','plan-owner','plan-drift','plan-change','version-change','stale','future','evaluation-version','scope','region','state','missing-time','naive-time','foreign-warning','warning-status','warning-version','warning-naive','pagination','pagination-cycle','pagination-race','conflict','denied'):run(variants[0],scenario=scenario)
run(variants[0],scenario='existing-output',cli=True);run(variants[0],cli=True)
run(variants[0],scenario='version-injection')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'sourceConfigurations':len(variants),'writtenReports':reports,'work':str(root),'awsCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
