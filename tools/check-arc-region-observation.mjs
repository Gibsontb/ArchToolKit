/** Actual SDK models and Stubber only: no AWS requests or plan actions. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_REGION_PLAN_SERVICE as b,ARC_PLAN_REGIONS} from '../src/cloud/aws-arc-region-plan-service.ts';import {arcRegionObservationProgram} from '../src/cloud/aws-arc-region-observation-files.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-region-observation-')),variants=[],account='123456789012';
for(const primary of ARC_PLAN_REGIONS)for(const secondary of ARC_PLAN_REGIONS.filter(region=>region!==primary)){
 const asg=(region,name)=>'arn:aws:autoscaling:'+region+':'+account+':autoScalingGroup:12345678-abcd-4bcd-8bcd-123456789abc:autoScalingGroupName/'+name;
 const r=b.build({...defaultValues(b),aws_region:primary,secondary,account,name:'approved-capacity',primaryAsg:asg(primary,'approved-primary'),secondaryAsg:asg(secondary,'approved-secondary'),executionRole:'arn:aws:iam::'+account+':role/ApprovedExecution',approvalRole:'arn:aws:iam::'+account+':role/ApprovedHuman',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'REGION-PLAN.py'),r.files['REGION-PLAN.py']);variants.push({c:JSON.parse(r.files['REGION-PLAN-CONFIG.json']),request:JSON.parse(r.files['PLAN-REQUEST.json'])});
}
writeFileSync(join(work,'OBSERVE-EXECUTION.py'),arcRegionObservationProgram);writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'OBSERVE-EXECUTION.py'));helper=runpy.run_path(str(root/'REGION-PLAN.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc);cache={};count=0;reports=0
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
    cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'});cache[region]={'sts':s.client('sts',config=cfg,endpoint_url='https://sts.'+region+'.amazonaws.com'),'plan':s.client('arc-region-switch',config=cfg,endpoint_url='https://arc-region-switch.'+region+'.api.aws')}
    api=cache[region]['plan'];operation=api.meta.service_model.operation_model('GetPlanExecution');assert not operation.static_context_parameters;assert api._ruleset_resolver.construct_endpoint(operation,{},{}).url=='https://arc-region-switch.'+region+'.api.aws'
assert set(m['EXECUTION_STATES'])==set(api.meta.service_model.shape_for('ExecutionState').metadata['enum'])
assert set(m['STEP_STATES'])==set(api.meta.service_model.shape_for('StepStatus').metadata['enum'])
class Session:
    def __init__(self,region_name):self.region=region_name
    def client(self,name,config,endpoint_url):
        assert name in ('sts','arc-region-switch') and config.region_name==self.region and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        assert endpoint_url==('https://sts.'+self.region+'.amazonaws.com' if name=='sts' else 'https://arc-region-switch.'+self.region+'.api.aws')
        return cache[self.region]['sts' if name=='sts' else 'plan']

def run(v,query=None,state='pendingManualApproval',mode='graceful',scenario='valid',cli=False,step_status='pendingApproval'):
    global count,reports
    count+=1;c=copy.deepcopy(v['c']);request=copy.deepcopy(v['request']);query=query or c['secondary'];execution=query+'/0123456789abcdef';arn='arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':abc123';binding=m['hashlib'].sha256(helper['encoded']({'config':c,'request':request})).hexdigest();receipt={'bindingSha256':binding,'plan':{'arn':arn,'version':'1'}};plan={**copy.deepcopy(request),'arn':arn,'owner':c['account'],'version':'1'}
    args=argparse.Namespace(query_region=query,execution_id=execution,approve_metadata_retention=True);output=root/('report-'+str(count));steps=[{'name':'approve-capacity-change','status':step_status,'stepMode':mode},{'name':'increase-asg-capacity','status':'notStarted'}]
    page={'planArn':arn,'executionId':execution,'executionRegion':query,'executionState':state,'executionAction':'activate','mode':mode,'version':'1','startTime':now-datetime.timedelta(minutes=10),'updatedAt':now,'plan':plan,'stepStates':steps,'comment':'SENSITIVE_COMMENT','actualRecoveryTime':'PT1S'}
    if scenario=='approval':args.approve_metadata_retention=False
    if scenario=='query':args.query_region='eu-west-1'
    if scenario=='execution-input':args.execution_id='eu-west-1/0123456789abcdef'
    if scenario=='receipt':receipt['bindingSha256']='wrong'
    if scenario=='receipt-owner':receipt['plan']['arn']=arn.replace(c['account'],'000000000000')
    if scenario=='edited-request':request['workflows'][0]['steps'].reverse()
    if scenario=='foreign-plan':page['planArn']=arn.replace(c['account'],'000000000000')
    if scenario=='foreign-execution':page['executionId']=query+'/fedcba9876543210'
    if scenario=='foreign-region':page['executionRegion']='eu-west-1'
    if scenario=='state':page['executionState']='INVALID'
    if scenario=='action':page['executionAction']='INVALID'
    if scenario=='mode':page['mode']='INVALID'
    if scenario=='plan-owner':plan['owner']='000000000000'
    if scenario=='plan-arn':plan['arn']=arn.replace(':abc123',':abc124')
    if scenario=='plan-drift':plan['workflows'][0]['steps'].reverse()
    if scenario=='plan-missing':del page['plan']
    if scenario=='version-missing':del page['version']
    if scenario=='version-mismatch':page['version']='2'
    if scenario in ('version-change','version-injection'):page['version']=plan['version']='2' if scenario=='version-change' else '2'+chr(96)*3+'\n[external](https://example.invalid)'
    if scenario=='start-naive':page['startTime']=now.replace(tzinfo=None)
    if scenario=='updated-before':page['updatedAt']=page['startTime']-datetime.timedelta(seconds=1)
    if scenario=='end-before':page['endTime']=page['startTime']-datetime.timedelta(seconds=1)
    if scenario=='step-name':steps[0]['name']='unknown-action'
    if scenario=='step-state':steps[0]['status']='INVALID'
    if scenario=='step-mode':steps[0]['stepMode']='INVALID'
    if scenario=='step-naive':steps[0]['startTime']=now.replace(tzinfo=None)
    if scenario=='step-before':steps[0]['startTime']=page['startTime']-datetime.timedelta(seconds=1)
    if scenario=='step-order':steps[0].update(startTime=now,endTime=now-datetime.timedelta(seconds=1))
    if scenario=='missing-steps':page['stepStates']=[]
    if scenario=='step-duplicate':page['stepStates'].append(copy.deepcopy(steps[0]))
    if scenario=='step-conflict':other=copy.deepcopy(steps[0]);other['status']='failed';page['stepStates'].append(other)
    if scenario in ('deactivate','postRecovery'):page['executionAction']=scenario;page['stepStates']=[]
    if scenario=='other-target':page['executionRegion']=c['primary']
    if scenario=='existing-output':output.mkdir();(output/'KEEP.txt').write_text('UNCHANGED')
    early=scenario in ('approval','query','execution-input','receipt','receipt-owner','edited-request') or cli and scenario=='existing-output'
    invalid_first=scenario in ('foreign-plan','foreign-execution','foreign-region','state','action','mode','plan-owner','plan-arn','plan-drift','plan-missing','version-missing','version-mismatch','start-naive','updated-before','end-before','step-name','step-state','step-mode','step-naive','step-before','step-order','step-conflict')
    success=scenario in ('valid','version-change','version-injection','missing-steps','step-duplicate','pagination','deactivate','postRecovery','other-target')
    a,b=Stubber(cache[query]['sts']),Stubber(cache[query]['plan']);identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'};params={'planArn':arn,'executionId':execution,'maxResults':100}
    if not early:
        a.add_response('get_caller_identity',identity,{})
        if scenario!='account':
            if scenario=='denied':b.add_client_error('get_plan_execution',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ERROR',expected_params=params)
            else:
                first=copy.deepcopy(page)
                if scenario in ('pagination','pagination-cycle','pagination-race'):first['stepStates']=steps[:1];first['nextToken']='page2'
                b.add_response('get_plan_execution',first,params)
                if scenario in ('pagination','pagination-cycle','pagination-race'):
                    second=copy.deepcopy(page);second['stepStates']=steps[1:]
                    if scenario=='pagination-cycle':second['nextToken']='page2'
                    if scenario=='pagination-race':second['updatedAt']=now+datetime.timedelta(seconds=1)
                    b.add_response('get_plan_execution',second,{**params,'nextToken':'page2'})
                if not invalid_first and scenario not in ('pagination-cycle','pagination-race'):
                    last=copy.deepcopy(first)
                    if scenario=='recheck-race':last['executionState']='failed'
                    if scenario=='recheck-step':last['stepStates'][0]['status']='failed'
                    b.add_response('get_plan_execution',last,params)
    a.activate();b.activate();failure=None;old_session=boto3.Session;argv=sys.argv
    try:
        try:
            if cli:
                (root/'REGION-PLAN-CONFIG.json').write_text(json.dumps(c));(root/'PLAN-REQUEST.json').write_text(json.dumps(request));path=root/('receipt-'+str(count)+'.json');path.write_text(json.dumps(receipt));boto3.Session=Session;sys.argv=['OBSERVE-EXECUTION.py','--receipt',str(path),'--query-region',args.query_region,'--execution-id',args.execution_id,'--output',str(output)]+(['--approve-metadata-retention'] if args.approve_metadata_retention else []);m['main']();report=json.loads((output/'EXECUTION.json').read_text())
            else:report=m['collect'](c,request,receipt,args,helper,Session(query),now=now);m['write_report'](output,report,helper)
        except Exception as exc:failure=exc
        assert (failure is None)==success,(scenario,state,mode,failure)
        if success:
            for key in ('applicationVerified','recoveryVerified','capacityGuaranteed','executionRequestedByClient','approvalRequestedByClient','atomicSnapshotGuaranteed','commentsAndGeneratedReportLocationsRetained'):assert report[key] is False
            assert report['executionState']==state and report['versionChangedSinceCreation']==(scenario in ('version-change','version-injection'))
            assert report['workflowMatched']==(scenario not in ('deactivate','postRecovery'))
            assert report['manualApprovalPendingObserved']==(state=='pendingManualApproval' or bool(report['steps']) and step_status=='pendingApproval')
            assert report['skippedOrUngracefulObserved']==(mode=='ungraceful' or bool(report['steps']) and step_status=='skipped')
            if scenario=='missing-steps':assert len(report['expectedStepsNotReturned'])==2
            raw=(output/'EXECUTION.json').read_text();markdown=(output/'EXECUTION.md').read_text();assert 'SENSITIVE_COMMENT' not in raw+markdown and 'actualRecoveryTime' not in raw+markdown and markdown.count(chr(96)*3)==2
            reports+=1
        else:
            if scenario=='existing-output':assert (output/'KEEP.txt').read_text()=='UNCHANGED'
            else:assert not output.exists()
            if scenario=='denied':assert 'SENSITIVE_SERVICE_ERROR' not in str(failure) and failure.__suppress_context__
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:boto3.Session=old_session;sys.argv=argv;a.deactivate();b.deactivate()
for v in variants:
    for query in (v['c']['primary'],v['c']['secondary']):
        for state in m['EXECUTION_STATES']:
            for mode in ('graceful','ungraceful'):run(v,query,state,mode)
for status in m['STEP_STATES']:run(variants[0],step_status=status)
for scenario in ('approval','query','execution-input','receipt','receipt-owner','edited-request','account','foreign-plan','foreign-execution','foreign-region','state','action','mode','plan-owner','plan-arn','plan-drift','plan-missing','version-missing','version-mismatch','version-change','version-injection','start-naive','updated-before','end-before','step-name','step-state','step-mode','step-naive','step-before','step-order','missing-steps','step-duplicate','step-conflict','pagination','pagination-cycle','pagination-race','recheck-race','recheck-step','deactivate','postRecovery','other-target','denied'):run(variants[0],scenario=scenario)
run(variants[0],scenario='existing-output',cli=True);run(variants[0],cli=True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'sourceConfigurations':len(variants),'writtenReports':reports,'work':str(root),'awsCalls':False}))
`);
const python=process.env.PYTHON||'python',result=spawnSync(python,[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('Region execution observation checks failed: '+work);
