/** Actual botocore models for pair safety/state/batch operations; foundation verifier separately model-tested. No AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {arcPairSwitch} from '../src/cloud/aws-arc-switch-files.ts';import {arcFoundationCheck} from '../src/cloud/aws-arc-foundation-files.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-switch-'));writeFileSync(join(work,'SWITCH-PAIR.py'),arcPairSwitch);
writeFileSync(join(work,'VERIFY-FOUNDATION.py'),arcFoundationCheck);
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'SWITCH-PAIR.py'));count=0;accepted=0
account='123456789012';prefix='arn:aws:route53-recovery-control::'+account+':';panel=prefix+'controlpanel/'+'a'*32;cluster=prefix+'cluster/12345678-abcd-4bcd-8bcd-123456789abc';primary=panel+'/routingcontrol/'+'b'*32;secondary=panel+'/routingcontrol/'+'c'*32
values={'cluster_arn':cluster,'control_panel_arn':panel,'primary_control_arn':primary,'secondary_control_arn':secondary,'primary_health_check_id':'12345678-abcd-4bcd-8bcd-123456789abc','secondary_health_check_id':'12345678-abcd-4bcd-8bcd-abcdef123456'}
endpoints=[{'Region':region,'Endpoint':'https://fixture.route53-recovery-cluster.'+region+'.amazonaws.com/v1'} for region in ('us-east-1','us-west-2','eu-west-1','ap-northeast-1','ap-southeast-2')];endpoints.sort(key=lambda item:item['Region'])
def run(mode='switch',scenario='valid',active='primary',cluster_mode='EXISTING'):
    global count,accepted
    count+=1;c={'region':'us-west-2','account':account,'mode':cluster_mode,'cluster':cluster};target='secondary' if active=='primary' else 'primary';source={active:'On',target:'Off'};desired={active:'Off',target:'On'}
    config1={'Type':'ATLEAST','Threshold':1,'Inverted':False};config2={'Type':'ATLEAST','Threshold':2,'Inverted':True}
    rules=[{'ASSERTION':{'Name':'at-least-one' if i==0 else 'at-most-one','Status':'DEPLOYED','Owner':account,'ControlPanelArn':panel,'SafetyRuleArn':panel+'/safetyrule/'+letter*32,'AssertedControls':[primary,secondary],'RuleConfig':copy.deepcopy(config),'WaitPeriodMs':5000}} for i,(letter,config) in enumerate([('d',config1),('e',config2)])]
    normalized=[{'arn':r['ASSERTION']['SafetyRuleArn'],'controls':sorted([primary,secondary]),'config':r['ASSERTION']['RuleConfig'],'waitPeriodMs':5000} for r in rules]
    binding={'config':c,'resources':values,'endpoints':endpoints,'rules':copy.deepcopy(normalized),'active':active,'endpointRegion':'us-west-2'}
    baseline=root/('baseline-'+str(count)+'.json');m['write'](baseline,{'bindingSha256':m['hashlib'].sha256(m['canonical'](binding)).hexdigest(),'metadata':binding,'sourceStates':source})
    capture=root/('capture-'+str(count)+'.json');out=root/('output-'+str(count));args=argparse.Namespace(active=active,approve_metadata_retention=True,switch=mode=='switch',status=mode=='status',capture_baseline=str(capture) if mode=='capture' else None,baseline=str(baseline),confirm_account=account,confirm_target=target,approve_target_ready=True,endpoint_region='us-west-2',output=str(out))
    if scenario=='account-confirmation':args.confirm_account='000000000000'
    if scenario=='target-confirmation':args.confirm_target=active
    if scenario=='target-approval':args.approve_target_ready=False
    if scenario=='metadata-approval':args.approve_metadata_retention=False
    if scenario=='wrong-region':args.endpoint_region='us-east-1'
    if scenario=='bad-rule-owner':rules[0]['ASSERTION']['Owner']='000000000000'
    if scenario=='bad-rule-scope':rules[0]['ASSERTION']['AssertedControls']=[primary,primary]
    if scenario=='pending-rule':rules[0]['ASSERTION']['Status']='PENDING'
    if scenario=='bad-rule-config':rules[0]['ASSERTION']['RuleConfig']['Threshold']=2
    if scenario=='rule-delay':rules[0]['ASSERTION']['WaitPeriodMs']=0
    if scenario=='missing-rule':rules=rules[:1]
    if scenario=='extra-rule':
        extra=copy.deepcopy(rules[1]);extra['ASSERTION']['SafetyRuleArn']=panel+'/safetyrule/'+'f'*32;rules.append(extra)
    if scenario=='gating-rule':
        gating=copy.deepcopy(rules[0]['ASSERTION']);del gating['AssertedControls'];gating.update(GatingControls=[primary],TargetControls=[secondary]);rules[0]={'GATING':gating}
    if scenario=='foreign-baseline':baseline.write_text('{}')
    if scenario=='existing-output':out.mkdir()
    if scenario=='existing-capture':capture.write_text('DO NOT OVERWRITE')
    current=desired if scenario=='already-target' else {'primary':'Off','secondary':'Off'} if scenario=='both-off' else {'primary':'On','secondary':'On'} if scenario=='both-on' else source
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-west-2');api=session.client('route53-recovery-control-config');data=session.client('route53-recovery-cluster',endpoint_url=endpoints[-1]['Endpoint'],config=Config(region_name='us-west-2',retries={'total_max_attempts':1,'mode':'standard'}));a,b=Stubber(api),Stubber(data)
    class Session:
        def client(self,name,config,endpoint_url):
            assert config.region_name=='us-west-2' and config.use_fips_endpoint is False
            if name=='route53-recovery-control-config':assert endpoint_url=='https://route53-recovery-control-config.us-west-2.amazonaws.com';return api
            assert name=='route53-recovery-cluster' and endpoint_url==next(item['Endpoint'] for item in endpoints if item['Region']=='us-west-2')
            assert config.retries=={'total_max_attempts':1,'mode':'standard'};return data
    verifier={'clients':lambda s:(), 'check':lambda c,o,*unused:{'resources':values,'clusterEndpoints':endpoints,'panelRoutingControlCount':3 if scenario=='panel-count' else 2},'load':lambda path:json.loads(Path(path).read_text())}
    early=scenario in ('account-confirmation','target-confirmation','target-approval','metadata-approval','panel-count')
    bad_rule=scenario in ('bad-rule-owner','bad-rule-scope','pending-rule','bad-rule-config','rule-delay','missing-rule','extra-rule','gating-rule','pagination-cycle')
    if not early:
        if scenario=='pagination-cycle':
            a.add_response('list_safety_rules',{'SafetyRules':rules[:1],'NextToken':'page2'},{'ControlPanelArn':panel})
            a.add_response('list_safety_rules',{'SafetyRules':rules[1:],'NextToken':'page2'},{'ControlPanelArn':panel,'NextToken':'page2'})
        elif scenario=='pagination':
            a.add_response('list_safety_rules',{'SafetyRules':rules[:1],'NextToken':'page2'},{'ControlPanelArn':panel})
            a.add_response('list_safety_rules',{'SafetyRules':[],'NextToken':'page3'},{'ControlPanelArn':panel,'NextToken':'page2'})
            a.add_response('list_safety_rules',{'SafetyRules':rules[1:]},{'ControlPanelArn':panel,'NextToken':'page3'})
        else:a.add_response('list_safety_rules',{'SafetyRules':rules},{'ControlPanelArn':panel})
        if not bad_rule and scenario!='wrong-region':
            for index in range(4):
                cell=('primary','secondary')[index%2];state='On' if scenario=='state-drift' and index==3 and current[cell]=='Off' else 'Off' if scenario=='state-drift' and index==3 else current[cell]
                b.add_response('get_routing_control_state',{'RoutingControlArn':secondary if scenario=='wrong-state-arn' and index==0 else values[cell+'_control_arn'],'RoutingControlState':'UNKNOWN' if scenario=='unknown-state' and index==0 else state},{'RoutingControlArn':values[cell+'_control_arn']})
                if scenario in ('wrong-state-arn','unknown-state'):break
            if mode=='switch' and scenario in ('valid','pagination','denied-update','missing-receipt'):
                request={'UpdateRoutingControlStateEntries':[{'RoutingControlArn':values[cell+'_control_arn'],'RoutingControlState':desired[cell]} for cell in ('primary','secondary')]}
                if scenario=='denied-update':b.add_client_error('update_routing_control_states',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=request)
                else:b.add_response('update_routing_control_states',{'ResponseMetadata':{'HTTPStatusCode':200}} if scenario!='missing-receipt' else {},request)
    expected=scenario in ('valid','pagination') or mode=='status' and scenario in ('already-target','both-off','both-on')
    a.activate();b.activate();failure=None
    try:
        try:result=m['run'](c,{},args,verifier,Session())
        except Exception as exc:failure=exc
        assert (failure is None)==expected,(mode,scenario,failure)
        if expected:
            if mode=='switch':assert result['state']=='ACCEPTED_NOT_APPLICATION_VERIFIED' and (out/'INTENT.json').exists() and (out/'ACCEPTED.json').exists();accepted+=1
            elif mode=='capture':assert json.loads(capture.read_text())['metadata']==binding
            else:assert result['state']==('TARGET_STATES_ONLY' if scenario=='already-target' else 'UNEXPECTED_STATES' if scenario in ('both-off','both-on') else 'SOURCE_STATES_ONLY')
            assert result['applicationVerified'] is False
        else:
            assert 'SENSITIVE_SERVICE_ECHO' not in str(failure) and not (out/'ACCEPTED.json').exists()
            if scenario in ('denied-update','missing-receipt'):assert (out/'INTENT.json').exists()
            elif scenario!='existing-output':assert not out.exists()
            if scenario=='existing-capture':assert capture.read_text()=='DO NOT OVERWRITE'
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:a.deactivate();b.deactivate()
for active in ('primary','secondary'):
    for cluster_mode in ('NEW','EXISTING'):
        for mode in ('capture','switch','status'):run(mode,active=active,cluster_mode=cluster_mode)
for scenario in ('account-confirmation','target-confirmation','target-approval','metadata-approval','panel-count','wrong-region','bad-rule-owner','bad-rule-scope','pending-rule','bad-rule-config','rule-delay','missing-rule','extra-rule','gating-rule','pagination-cycle','foreign-baseline','existing-output','already-target','both-off','both-on','state-drift','wrong-state-arn','unknown-state','denied-update','missing-receipt','pagination'):run(scenario=scenario)
for scenario in ('already-target','both-off','both-on'):run('status',scenario)
run('capture','existing-capture')
c={'region':'us-west-2','account':account,'mode':'EXISTING','cluster':cluster};(root/'ARC-CONFIG.json').write_text(json.dumps(c));outputs={key:{'value':value,'sensitive':False,'type':'string'} for key,value in values.items()};(root/'foundation-outputs.json').write_text(json.dumps(outputs));actual_session=boto3.Session
for operation in ('capture','switch'):
    count+=1;s=actual_session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-west-2');clients={'sts':s.client('sts'),'api':s.client('route53-recovery-control-config'),'dns':s.client('route53'),'data':s.client('route53-recovery-cluster',endpoint_url=next(item['Endpoint'] for item in endpoints if item['Region']=='us-west-2'))};stubs={key:Stubber(client) for key,client in clients.items()}
    stubs['sts'].add_response('get_caller_identity',{'Account':account,'Arn':'arn:aws:iam::'+account+':role/Approved','UserId':'TESTUSER'},{})
    stubs['api'].add_response('describe_cluster',{'Cluster':{'ClusterArn':cluster,'Owner':account,'Status':'DEPLOYED','ClusterEndpoints':endpoints}},{'ClusterArn':cluster})
    stubs['api'].add_response('describe_control_panel',{'ControlPanel':{'ControlPanelArn':panel,'ClusterArn':cluster,'Owner':account,'Status':'DEPLOYED','RoutingControlCount':2}},{'ControlPanelArn':panel})
    for cell in ('primary','secondary'):
        stubs['api'].add_response('describe_routing_control',{'RoutingControl':{'RoutingControlArn':values[cell+'_control_arn'],'ControlPanelArn':panel,'Owner':account,'Status':'DEPLOYED'}},{'RoutingControlArn':values[cell+'_control_arn']})
        stubs['dns'].add_response('get_health_check',{'HealthCheck':{'Id':values[cell+'_health_check_id'],'CallerReference':'NOT_RETAINED','HealthCheckVersion':1,'HealthCheckConfig':{'Type':'RECOVERY_CONTROL','RoutingControlArn':values[cell+'_control_arn']}}},{'HealthCheckId':values[cell+'_health_check_id']})
    stubs['api'].add_response('list_safety_rules',{'SafetyRules':[{'ASSERTION':{'Name':'fixture','Status':'DEPLOYED','Owner':account,'ControlPanelArn':panel,'SafetyRuleArn':panel+'/safetyrule/'+letter*32,'AssertedControls':[primary,secondary],'RuleConfig':{'Type':'ATLEAST','Threshold':threshold,'Inverted':inverted},'WaitPeriodMs':5000}} for letter,threshold,inverted in [('d',1,False),('e',2,True)]]},{'ControlPanelArn':panel})
    for index in range(4):
        cell=('primary','secondary')[index%2];stubs['data'].add_response('get_routing_control_state',{'RoutingControlArn':values[cell+'_control_arn'],'RoutingControlState':'On' if cell=='primary' else 'Off'},{'RoutingControlArn':values[cell+'_control_arn']})
    if operation=='switch':stubs['data'].add_response('update_routing_control_states',{'ResponseMetadata':{'HTTPStatusCode':200}},{'UpdateRoutingControlStateEntries':[{'RoutingControlArn':primary,'RoutingControlState':'Off'},{'RoutingControlArn':secondary,'RoutingControlState':'On'}]})
    class Session:
        def __init__(self,region_name):assert region_name=='us-west-2'
        def client(self,name,config,endpoint_url):
            assert config.use_fips_endpoint is False
            key={'sts':'sts','route53-recovery-control-config':'api','route53':'dns','route53-recovery-cluster':'data'}[name]
            assert config.region_name==('us-east-1' if key=='dns' else 'us-west-2')
            expected={'sts':'https://sts.us-west-2.amazonaws.com','api':'https://route53-recovery-control-config.us-west-2.amazonaws.com','dns':'https://route53.amazonaws.com','data':next(item['Endpoint'] for item in endpoints if item['Region']=='us-west-2')}[key]
            assert endpoint_url==expected
            if key=='data':assert config.retries=={'total_max_attempts':1,'mode':'standard'}
            return clients[key]
    before=sys.argv;sys.argv=['SWITCH-PAIR.py','--terraform-outputs',str(root/'foundation-outputs.json'),'--active','primary','--approve-metadata-retention']+(['--capture-baseline',str(root/'composed-baseline.json')] if operation=='capture' else ['--switch','--baseline',str(root/'composed-baseline.json'),'--confirm-account',account,'--confirm-target','secondary','--approve-target-ready','--output',str(root/'composed-switch')]);boto3.Session=Session
    for stub in stubs.values():stub.activate()
    try:
        m['main']()
        for stub in stubs.values():stub.assert_no_pending_responses()
        if operation=='switch':assert (root/'composed-switch'/'ACCEPTED.json').exists();accepted+=1
    finally:
        boto3.Session=actual_session;sys.argv=before
        for stub in stubs.values():stub.deactivate()
class NoClient:
    def client(self,*args,**kwargs):raise AssertionError('Invalid endpoint must fail before creating a client')
endpoint_cases=0
for url in ('http://fixture.amazonaws.com','https://user:password@fixture.amazonaws.com','https://fixture.amazonaws.com:443','https://fixture.amazonaws.com?other=1','https://fixture.amazonaws.com#fragment','https://fixture.example.com','https://fixture.amazonaws.com.attacker.example','https://'):
    metadata={'clusterEndpoints':[{'Region':'us-west-2','Endpoint':url}]};failure=None
    try:m['endpoint_client'](NoClient(),metadata,'us-west-2')
    except ValueError as exc:failure=exc
    assert failure is not None,url
    endpoint_cases+=1
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'endpointRejectionCases':endpoint_cases,'fakeAcceptedSwitches':accepted,'work':str(root),'awsCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
