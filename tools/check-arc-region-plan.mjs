/** Actual SDK Create/Get/List/role/ASG models with explicit dummy credentials and Stubber; no AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_REGION_PLAN_SERVICE as b,ARC_PLAN_REGIONS} from '../src/cloud/aws-arc-region-plan-service.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-region-plan-')),variants=[];const account='123456789012';
for(const primary of ARC_PLAN_REGIONS)for(const secondary of ARC_PLAN_REGIONS.filter(region=>region!==primary))for(const percent of [50,75,100,125,150,200])for(const monitor of ['sampledMaxInLast24Hours','autoscalingMaxInLast24Hours']){
 const asg=(region,name)=>'arn:aws:autoscaling:'+region+':'+account+':autoScalingGroup:12345678-abcd-4bcd-8bcd-123456789abc:autoScalingGroupName/'+name;
 const r=b.build({...defaultValues(b),aws_region:primary,secondary,account,name:'approved-capacity',primaryAsg:asg(primary,'approved-primary'),secondaryAsg:asg(secondary,'approved-secondary'),executionRole:'arn:aws:iam::'+account+':role/ApprovedExecution',approvalRole:'arn:aws:iam::'+account+':role/ApprovedHuman',percent:String(percent),monitor,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'REGION-PLAN.py'),r.files['REGION-PLAN.py']);variants.push({c:JSON.parse(r.files['REGION-PLAN-CONFIG.json']),request:JSON.parse(r.files['PLAN-REQUEST.json'])});
}
for(const limits of [{approvalTimeout:1,scaleTimeout:1,rto:1},{approvalTimeout:240,scaleTimeout:240,rto:10080}]){
 const base=variants[0].c;const r=b.build({...defaultValues(b),...base,aws_region:base.primary,approved:'true',...limits});if(r.findings.length)throw Error(JSON.stringify(r.findings));variants.push({c:JSON.parse(r.files['REGION-PLAN-CONFIG.json']),request:JSON.parse(r.files['PLAN-REQUEST.json'])});
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'REGION-PLAN.py'));variants=json.loads((root/'VARIANTS.json').read_text());count=0;accepted=0;baselines={};receipts={};now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc)
session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cache={}
for name in ('iam','arc-region-switch'):
    endpoint='https://iam.amazonaws.com' if name=='iam' else 'https://arc-region-switch-control-plane.us-east-1.api.aws'
    cache[(name,'us-east-1')]=session.client(name,config=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}),endpoint_url=endpoint)
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
    for name in ('sts','autoscaling'):cache[(name,region)]=session.client(name,config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}),endpoint_url='https://'+name+'.'+region+'.amazonaws.com')
plan_client=cache[('arc-region-switch','us-east-1')]
for operation in ('CreatePlan','GetPlan','ListPlans'):
    resolved=plan_client._ruleset_resolver.construct_endpoint(plan_client.meta.service_model.operation_model(operation),{},{})
    assert resolved.url=='https://arc-region-switch-control-plane.us-east-1.api.aws'
assert plan_client.meta.service_model.metadata['signingName']=='arc-region-switch'
class Session:
    def __init__(self,region_name):self.primary=region_name
    def client(self,name,config,endpoint_url):
        assert config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        region=config.region_name
        expected='https://iam.amazonaws.com' if name=='iam' else 'https://arc-region-switch-control-plane.us-east-1.api.aws' if name=='arc-region-switch' else 'https://'+name+'.'+region+'.amazonaws.com'
        assert endpoint_url==expected
        if name in ('iam','arc-region-switch'):assert region=='us-east-1'
        return cache[(name,region)]
def fixtures(c,request):
    roles=[{'Path':'/','RoleName':c[key].rsplit('/',1)[1],'RoleId':'AROA'+'A'*16+str(i),'Arn':c[key],'CreateDate':now,'Description':'SENSITIVE_ROLE_DESCRIPTION'} for i,key in enumerate(('executionRole','approvalRole'))]
    groups=[]
    for i,(key,region) in enumerate([('primaryAsg',c['primary']),('secondaryAsg',c['secondary'])]):
        groups.append({'AutoScalingGroupName':c[key].split(':autoScalingGroupName/')[1],'AutoScalingGroupARN':c[key],'MinSize':0,'MaxSize':20,'DesiredCapacity':4 if i==0 else 0,'DefaultCooldown':300,'AvailabilityZones':[region+'a',region+'b'],'HealthCheckType':'ELB','CreatedTime':now,'LaunchTemplate':{'LaunchTemplateId':'lt-0123456789abcdef0','Version':'1'},'TargetGroupARNs':['arn:aws:elasticloadbalancing:'+region+':'+c['account']+':targetgroup/approved-target/0123456789abcdef'],'VPCZoneIdentifier':'subnet-0123456789abcdef0,subnet-0123456789abcdef1','EnabledMetrics':[{'Metric':'GroupInServiceInstances','Granularity':'1Minute'},{'Metric':'GroupDesiredCapacity','Granularity':'1Minute'}],'Tags':[{'Key':'PRIVATE_TAG','Value':'DO_NOT_RETAIN','PropagateAtLaunch':False}]})
    plan={**copy.deepcopy(request),'arn':'arn:aws:arc-region-switch::'+c['account']+':plan/'+c['name']+':abc123','owner':c['account'],'version':'1','updatedAt':now}
    return roles,groups,plan
def run(v,scenario='valid',mode='create',cli=False):
    global count,accepted
    count+=1;c=copy.deepcopy(v['c']);request=copy.deepcopy(v['request']);binding=m['hashlib'].sha256(m['encoded']({'config':c,'request':request})).hexdigest();assert m['encoded'](request)==m['encoded'](m['request_for'](c))
    api=m['clients'](c,Session(c['primary']));sts,iam,plan_api=api['sts'],api['iam'],api['plan'];stubs={'sts':Stubber(sts),'iam':Stubber(iam),'plan':Stubber(plan_api),'primary':Stubber(api['asgs'][c['primary']]),'secondary':Stubber(api['asgs'][c['secondary']])}
    roles,groups,plan=fixtures(c,request);out=root/('output-'+str(count));capture=root/('baseline-'+str(count)+'.json');args=argparse.Namespace(create=mode=='create',verify_plan=mode=='verify',capture_baseline=str(capture) if mode=='capture' else None,baseline=baselines.get(binding),receipt=receipts.get(binding),confirm_account=c['account'],confirm_name=c['name'],output=str(out))
    identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':('arn:aws-us-gov:' if scenario=='partition' else 'arn:aws:')+'iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    if scenario=='account-confirmation':args.confirm_account='000000000000'
    if scenario=='name-confirmation':args.confirm_name='different'
    if scenario=='edited-request':request['triggers']=[{'action':'activate','conditions':[{'associatedAlarmName':'approved-alarm','condition':'red'}],'targetRegion':c['secondary'],'minDelayMinutesBetweenExecutions':30}]
    if scenario=='role-arn':roles[0]['Arn']=roles[0]['Arn'].replace(c['account'],'000000000000')
    if scenario=='role-naive':roles[0]['CreateDate']=now.replace(tzinfo=None)
    if scenario=='group-arn':groups[0]['AutoScalingGroupARN']=c['primaryAsg'].replace(c['account'],'000000000000')
    if scenario=='group-name':groups[0]['AutoScalingGroupName']='different'
    if scenario=='group-naive':groups[0]['CreatedTime']=now.replace(tzinfo=None)
    if scenario=='mixed-units':groups[0]['DesiredCapacityType']='vcpu'
    if scenario=='legacy-launch':groups[0]['LaunchConfigurationName']='legacy'
    if scenario=='classic-lb':groups[0]['LoadBalancerNames']=['classic']
    if scenario=='template-version':groups[0]['LaunchTemplate']['Version']='$Latest'
    if scenario=='single-az':groups[0]['AvailabilityZones']=groups[0]['AvailabilityZones'][:1]
    if scenario=='no-targets':groups[0]['TargetGroupARNs']=[]
    if scenario=='foreign-target':groups[0]['TargetGroupARNs'][0]=groups[0]['TargetGroupARNs'][0].replace(c['account'],'000000000000')
    if scenario=='one-subnet':groups[0]['VPCZoneIdentifier']='subnet-0123456789abcdef0'
    if scenario=='bounds':groups[0]['DesiredCapacity']=21
    if scenario=='empty-primary':groups[0]['DesiredCapacity']=0
    if scenario=='metrics':groups[0]['EnabledMetrics']=[]
    if scenario=='capacity-drift':groups[0]['DesiredCapacity']=5
    if scenario=='role-drift':roles[0]['RoleId']='AROA'+'B'*17
    if scenario=='foreign-baseline':
        path=root/('foreign-'+str(count)+'.json');path.write_text('{}');args.baseline=str(path)
    if scenario=='existing-output':out.mkdir()
    if scenario=='existing-baseline':capture.write_text('DO NOT OVERWRITE')
    if scenario=='foreign-receipt':
        path=root/('foreign-receipt-'+str(count)+'.json');path.write_text('{}');args.receipt=str(path)
    if scenario=='wrong-plan-owner':plan['owner']='000000000000'
    if scenario=='regional-plan-arn':plan['arn']=plan['arn'].replace('arc-region-switch::','arc-region-switch:us-east-1:')
    if scenario=='wrong-workflow':plan['workflows'][0]['steps'].reverse()
    if scenario=='missing-health':del plan['workflows'][0]['steps'][1]['executionBlockConfiguration']['ec2AsgCapacityIncreaseConfig']['waitELBTargetGroupHealthy']
    if scenario=='auto-trigger':plan['triggers']=[{'action':'activate','conditions':[{'associatedAlarmName':'approved-alarm','condition':'red'}],'targetRegion':c['secondary'],'minDelayMinutesBetweenExecutions':30}]
    if scenario=='empty-version':plan['version']=''
    if scenario=='version-change':plan['version']='2'
    if scenario=='normalized-order':
        plan['regions'].reverse();plan['workflows'].reverse()
        for workflow in plan['workflows']:workflow['steps'][1]['executionBlockConfiguration']['ec2AsgCapacityIncreaseConfig']['asgs'].reverse()
    early=scenario in ('account-confirmation','name-confirmation','edited-request')
    stop=0 if scenario in ('account','partition') else 1 if scenario in ('role-arn','role-naive') else 3 if scenario in ('group-arn','group-name','group-naive','mixed-units','legacy-launch','classic-lb','template-version','single-az','no-targets','foreign-target','one-subnet','bounds','metrics') else 4
    if not early:
        stubs['sts'].add_response('get_caller_identity',identity,{})
        if mode=='verify':
            if scenario not in ('account','partition','foreign-receipt'):stubs['plan'].add_response('get_plan',{'plan':plan},{'arn':fixtures(c,request)[2]['arn']})
        elif stop>0:
            for i,role in enumerate(roles):
                if stop>=i+1:stubs['iam'].add_response('get_role',{'Role':role},{'RoleName':c[('executionRole','approvalRole')[i]].rsplit('/',1)[1]})
            for i,group in enumerate(groups):
                if stop>=i+3:stubs[('primary','secondary')[i]].add_response('describe_auto_scaling_groups',{'AutoScalingGroups':[group]},{'AutoScalingGroupNames':c[('primaryAsg','secondaryAsg')[i]].split(':autoScalingGroupName/')[1:]})
            if stop==4 and scenario!='empty-primary':
                other={'arn':'arn:aws:arc-region-switch::'+c['account']+':plan/'+('different-plan' if scenario!='existing-name' else c['name'])+':xyz789','owner':c['account'],'name':'different-plan' if scenario!='existing-name' else c['name'],'regions':[c['primary'],c['secondary']],'recoveryApproach':'activePassive'}
                if scenario=='malformed-list':other['owner']='invalid'
                if scenario in ('pagination','pagination-cycle'):
                    stubs['plan'].add_response('list_plans',{'plans':[],'nextToken':'page2'},{})
                    stubs['plan'].add_response('list_plans',{'plans':[other],**({'nextToken':'page2'} if scenario=='pagination-cycle' else {})},{'nextToken':'page2'})
                else:stubs['plan'].add_response('list_plans',{'plans':[other]},{})
            if mode=='create' and scenario in ('valid','pagination','normalized-order','wrong-plan-owner','regional-plan-arn','wrong-workflow','missing-health','auto-trigger','empty-version','wrong-http','denied-create'):
                if scenario=='denied-create':stubs['plan'].add_client_error('create_plan',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=request)
                else:stubs['plan'].add_response('create_plan',{'plan':plan,'ResponseMetadata':{'HTTPStatusCode':201 if scenario=='wrong-http' else 200}},request)
    expected=scenario in ('valid','pagination','normalized-order','version-change')
    for stub in stubs.values():stub.activate()
    failure=None;before=sys.argv;old_session=boto3.Session
    try:
        try:
            if cli:
                (root/'REGION-PLAN-CONFIG.json').write_text(json.dumps(c));(root/'PLAN-REQUEST.json').write_text(json.dumps(request));boto3.Session=Session;sys.argv=['REGION-PLAN.py','--capture-baseline',str(capture)];m['main']();result={'state':'BASELINE_CAPTURED'}
            else:result=m['run'](c,request,args,api)
        except Exception as exc:failure=exc
        assert (failure is None)==expected,(mode,scenario,failure)
        if expected:
            if mode=='capture':
                assert 'SENSITIVE_' not in capture.read_text() and 'DO_NOT_RETAIN' not in capture.read_text();baselines[binding]=str(capture)
            elif mode=='create':
                assert result['state']=='PLAN_CREATED_NOT_EXECUTED_OR_RECOVERY_VERIFIED' and result['executionRequestedByClient'] is False and result['applicationVerified'] is False;assert (out/'INTENT.json').exists();receipts[binding]=str(out/'ACCEPTED.json');accepted+=1
            else:assert result['state']=='PLAN_CONFIGURATION_ONLY' and result['versionChangedSinceCreation']==(scenario=='version-change') and result['applicationVerified'] is False
        else:
            assert not (out/'ACCEPTED.json').exists()
            if scenario in ('wrong-plan-owner','regional-plan-arn','wrong-workflow','missing-health','auto-trigger','empty-version','wrong-http','denied-create') and mode=='create':assert (out/'INTENT.json').exists()
            elif scenario!='existing-output':assert not out.exists()
            if scenario=='denied-create':assert 'SENSITIVE_SERVICE_ECHO' not in str(failure) and failure.__suppress_context__
            if scenario=='existing-baseline':assert capture.read_text()=='DO NOT OVERWRITE'
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        boto3.Session=old_session;sys.argv=before
        for stub in stubs.values():stub.deactivate()
for v in variants:run(v,mode='capture');run(v);run(v,mode='verify')
for scenario in ('account-confirmation','name-confirmation','edited-request','account','partition','role-arn','role-naive','group-arn','group-name','group-naive','mixed-units','legacy-launch','classic-lb','template-version','single-az','no-targets','foreign-target','one-subnet','bounds','empty-primary','capacity-drift','role-drift','foreign-baseline','existing-output','existing-name','malformed-list','pagination','pagination-cycle','normalized-order','wrong-plan-owner','regional-plan-arn','wrong-workflow','missing-health','auto-trigger','empty-version','wrong-http','denied-create'):run(variants[0],scenario)
run(variants[1],'metrics')
for scenario in ('foreign-receipt','wrong-plan-owner','regional-plan-arn','wrong-workflow','missing-health','auto-trigger','empty-version','version-change','normalized-order'):run(variants[0],scenario,mode='verify')
run(variants[0],'existing-baseline',mode='capture');run(variants[0],mode='capture',cli=True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'fakeCreatedPlans':accepted,'work':str(root),'awsCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
