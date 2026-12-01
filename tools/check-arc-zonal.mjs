/** Actual SDK models, explicit dummy credentials and Stubber only; no AWS or traffic operations. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';import {defaultValues} from '../src/kit/blueprint.ts';import {AWS_ARC_ZONAL_SERVICE as b,ARC_ZONAL_DURATIONS} from '../src/cloud/aws-arc-zonal-service.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'arc-zonal-')),variants=[];
for(const [region,zone]of [['us-east-1','use1'],['us-east-2','use2'],['us-west-1','usw1'],['us-west-2','usw2']])for(const type of ['app','net'])for(const duration of ARC_ZONAL_DURATIONS){const r=b.build({...defaultValues(b),aws_region:region,account:'123456789012',resource:'arn:aws:elasticloadbalancing:'+region+':123456789012:loadbalancer/'+type+'/approved-lb/0123456789abcdef',away:zone+'-az1',duration,change:'CHG_12345',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'ZONAL.py'),r.files['ZONAL.py']);variants.push(JSON.parse(r.files['ZONAL-CONFIG.json']));}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'ZONAL.py'));variants=json.loads((root/'VARIANTS.json').read_text());regional={};count=0;accepted=0;baselines={};receipts={};now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc)
for region in sorted(set(c['region'] for c in variants)):
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'});regional[region]={name:session.client(name,config=cfg) for name in ('sts','elbv2','ec2','arc-zonal-shift')}
class Session:
    def __init__(self,region_name):self.region=region_name
    def client(self,name,config,endpoint_url):
        assert config.region_name==self.region and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        prefix={'sts':'sts','elbv2':'elasticloadbalancing','ec2':'ec2','arc-zonal-shift':'arc-zonal-shift'}[name]
        assert endpoint_url=='https://'+prefix+'.'+self.region+'.amazonaws.com'
        return regional[self.region][name]
def fixture(c):
    prefix=c['away'].split('-az')[0];zone2=prefix+'-az2';kind='application' if ':loadbalancer/app/' in c['resource'] else 'network'
    lb={'LoadBalancerArn':c['resource'],'LoadBalancerName':'SENSITIVE_NAME','DNSName':'DO_NOT_RETAIN.example.com','CreatedTime':now,'Scheme':'internal','VpcId':'vpc-0123456789abcdef0','State':{'Code':'active'},'Type':kind,'IpAddressType':'ipv4','AvailabilityZones':[{'ZoneName':c['region']+'a','SubnetId':'subnet-0123456789abcdef0'},{'ZoneName':c['region']+'b','SubnetId':'subnet-0123456789abcdef1'}]}
    attrs=[{'Key':'zonal_shift.config.enabled','Value':'true'},{'Key':'load_balancing.cross_zone.enabled','Value':'true'},{'Key':'client_keep_alive.seconds','Value':'300'},{'Key':'access_logs.s3.bucket','Value':'SENSITIVE_BUCKET'}]
    zones=[{'RegionName':c['region'],'ZoneName':c['region']+letter,'ZoneId':identifier,'ZoneType':'availability-zone','State':'available'} for letter,identifier in [('a',c['away']),('b',zone2)]]
    managed={'arn':c['resource'],'name':'SENSITIVE_NAME','appliedWeights':{c['away']:1.0,zone2:1.0},'zonalShifts':[],'autoshifts':[],'zonalAutoshiftStatus':'DISABLED'}
    seconds=int(c['duration'][:-1])*(60 if c['duration'].endswith('m') else 3600)
    response={'zonalShiftId':'12345678-abcd-4bcd-8bcd-123456789abc','resourceIdentifier':c['resource'],'awayFrom':c['away'],'startTime':now,'expiryTime':now+datetime.timedelta(seconds=seconds),'status':'ACTIVE','comment':'Approved change '+c['change']}
    return lb,attrs,zones,managed,response
def run(c,scenario='valid',mode='start',terminal='ACTIVE',cli=False):
    global count,accepted
    count+=1;c=copy.deepcopy(c);key=m['hashlib'].sha256(m['encoded'](c)).hexdigest();api=m['clients'](c,Session(c['region']));stubs={name:Stubber(client) for name,client in api.items()};lb,attrs,zones,managed,response=fixture(c)
    out=root/('output-'+str(count));capture=root/('baseline-'+str(count)+'.json');args=argparse.Namespace(start=mode=='start',status=mode=='status',capture_baseline=str(capture) if mode=='capture' else None,baseline=baselines.get(key),receipt=receipts.get(key) if mode=='status' else None,confirm_account=c['account'],confirm_away=c['away'],approve_capacity_and_restoration=True,output=str(out))
    identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':('arn:aws-us-gov:' if scenario=='partition' else 'arn:aws:')+'iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    if scenario=='account-confirmation':args.confirm_account='000000000000'
    if scenario=='away-confirmation':args.confirm_away='use1-az9'
    if scenario=='approval':args.approve_capacity_and_restoration=False
    if scenario=='lb-arn':lb['LoadBalancerArn']=c['resource'].replace(c['account'],'000000000000')
    if scenario=='lb-type':lb['Type']='network' if lb['Type']=='application' else 'application'
    if scenario=='lb-state':lb['State']['Code']='provisioning'
    if scenario=='lb-created':del lb['CreatedTime']
    if scenario=='lb-vpc':lb['VpcId']='invalid'
    if scenario=='single-az':lb['AvailabilityZones']=lb['AvailabilityZones'][:1]
    if scenario=='duplicate-az':lb['AvailabilityZones'][1]=copy.deepcopy(lb['AvailabilityZones'][0])
    if scenario=='outpost':lb['AvailabilityZones'][0]['OutpostId']='op-0123456789abcdef0'
    if scenario=='missing-subnet':del lb['AvailabilityZones'][0]['SubnetId']
    if scenario=='integration-off':attrs[0]['Value']='false'
    if scenario=='crosszone-unknown':attrs[1]['Value']='unknown'
    if scenario=='conflicting-attrs':attrs.append({'Key':attrs[0]['Key'],'Value':'false'})
    if scenario=='mapping-region':zones[0]['RegionName']='eu-west-1'
    if scenario=='mapping-type':zones[0]['ZoneType']='local-zone'
    if scenario=='mapping-state':zones[0]['State']='unavailable'
    if scenario=='mapping-duplicate':zones[1]=copy.deepcopy(zones[0])
    if scenario=='mapping-id':zones[0]['ZoneId']=c['away'].split('-az')[0]+'-az9'
    if scenario=='mapping-missing':zones=zones[:1]
    if scenario=='managed-arn':managed['arn']=c['resource'].replace(c['account'],'000000000000')
    if scenario=='active-shift':managed['zonalShifts']=[{**{key:value for key,value in response.items() if key!='status'},'appliedStatus':'NOT_APPLIED'}]
    if scenario=='autoshift':managed['autoshifts']=[{'appliedStatus':'APPLIED','awayFrom':c['away'],'startTime':now}]
    if scenario=='autoshift-enabled':managed['zonalAutoshiftStatus']='ENABLED'
    if scenario=='practice':managed['practiceRunConfiguration']={'outcomeAlarms':[{'type':'CLOUDWATCH','alarmIdentifier':'arn:aws:cloudwatch:'+c['region']+':'+c['account']+':alarm:Approved'}]}
    if scenario=='missing-autoshifts':del managed['autoshifts']
    if scenario=='weight':managed['appliedWeights'][c['away']]=0.0
    if scenario=='weight-foreign':managed['appliedWeights']['use1-az99']=1.0
    if scenario=='topology-drift':lb['CreatedTime']=now+datetime.timedelta(days=1)
    if scenario=='crosszone-drift':attrs[1]['Value']='false'
    if scenario=='missing-baseline':args.baseline=None
    if scenario=='foreign-baseline':
        foreign=root/('foreign-'+str(count)+'.json');foreign.write_text('{}');args.baseline=str(foreign)
    if scenario=='existing-output':out.mkdir()
    if scenario=='existing-baseline':capture.write_text('DO NOT OVERWRITE')
    if scenario=='no-receipt':args.receipt=None
    if scenario=='foreign-receipt':
        foreign=root/('foreign-receipt-'+str(count)+'.json');foreign.write_text('{}');args.receipt=str(foreign)
    early=scenario in ('account-confirmation','away-confirmation','approval')
    fail_stage=0 if scenario in ('account','partition') else 1 if scenario in ('lb-arn','lb-type','lb-state','lb-created','lb-vpc','single-az','duplicate-az','outpost','missing-subnet') else 2 if scenario in ('integration-off','crosszone-unknown','conflicting-attrs') else 3 if scenario.startswith('mapping-') else 4
    if not early:
        stubs['sts'].add_response('get_caller_identity',identity,{})
        if mode!='status' and fail_stage>0:
            stubs['elbv2'].add_response('describe_load_balancers',{'LoadBalancers':[lb]},{'LoadBalancerArns':[c['resource']]})
            if fail_stage>1:
                stubs['elbv2'].add_response('describe_load_balancer_attributes',{'Attributes':attrs},{'LoadBalancerArn':c['resource']})
                if fail_stage>2:
                    stubs['ec2'].add_response('describe_availability_zones',{'AvailabilityZones':zones},{'ZoneNames':sorted([c['region']+'a',c['region']+'b'])})
                    if fail_stage>3:
                        if scenario=='denied-read':stubs['arc-zonal-shift'].add_client_error('get_managed_resource',service_error_code='AccessDeniedException',expected_params={'resourceIdentifier':c['resource']})
                        else:stubs['arc-zonal-shift'].add_response('get_managed_resource',managed,{'resourceIdentifier':c['resource']})
        if mode=='start' and scenario in ('valid','denied-start','wrong-receipt-arn','wrong-receipt-az','wrong-receipt-status','wrong-duration','wrong-comment','wrong-http','naive-time'):
            if scenario=='wrong-receipt-arn':response['resourceIdentifier']=c['resource'].replace(c['account'],'000000000000')
            if scenario=='wrong-receipt-az':response['awayFrom']=c['away'].split('-az')[0]+'-az9'
            if scenario=='wrong-receipt-status':response['status']='EXPIRED'
            if scenario=='wrong-duration':response['expiryTime']+=datetime.timedelta(minutes=5)
            if scenario=='wrong-comment':response['comment']='DIFFERENT_REFERENCE'
            if scenario=='naive-time':response['startTime']=now.replace(tzinfo=None)
            response['ResponseMetadata']={'HTTPStatusCode':200 if scenario=='wrong-http' else 201}
            request={'resourceIdentifier':c['resource'],'awayFrom':c['away'],'expiresIn':c['duration'],'comment':'Approved change '+c['change']}
            if scenario=='denied-start':stubs['arc-zonal-shift'].add_client_error('start_zonal_shift',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=request)
            else:stubs['arc-zonal-shift'].add_response('start_zonal_shift',response,request)
        if mode=='status' and scenario not in ('account','partition','foreign-receipt'):
            response['status']=terminal
            if scenario=='expiry-change':response['expiryTime']+=datetime.timedelta(minutes=5)
            if scenario=='foreign-list':response['resourceIdentifier']=c['resource'].replace(c['account'],'000000000000')
            request={'resourceIdentifier':c['resource']}
            if scenario in ('pagination','pagination-cycle'):
                stubs['arc-zonal-shift'].add_response('list_zonal_shifts',{'items':[],'nextToken':'page2'},request)
                stubs['arc-zonal-shift'].add_response('list_zonal_shifts',{'items':[response],**({'nextToken':'page2'} if scenario=='pagination-cycle' else {})},{**request,'nextToken':'page2'})
            elif scenario=='duplicate':stubs['arc-zonal-shift'].add_response('list_zonal_shifts',{'items':[response,copy.deepcopy(response)]},request)
            elif scenario=='conflict':
                other=copy.deepcopy(response);other['status']='CANCELED';stubs['arc-zonal-shift'].add_response('list_zonal_shifts',{'items':[response,other]},request)
            else:stubs['arc-zonal-shift'].add_response('list_zonal_shifts',{'items':[] if scenario=='missing-receipt-id' else [response]},request)
    expected=scenario in ('valid','no-receipt','pagination','duplicate','expiry-change')
    for stub in stubs.values():stub.activate()
    failure=None;before=sys.argv;session_before=boto3.Session
    try:
        try:
            if cli:
                (root/'ZONAL-CONFIG.json').write_text(json.dumps(c));boto3.Session=Session;sys.argv=['ZONAL.py','--capture-baseline',str(capture)];m['main']();result={'state':'BASELINE_CAPTURED','applicationVerified':False}
            else:result=m['run'](c,args,api)
        except Exception as exc:failure=exc
        assert (failure is None)==expected,(mode,scenario,failure)
        if expected:
            assert result['applicationVerified'] is False
            if mode=='capture':
                text=capture.read_text();assert 'SENSITIVE_' not in text and 'DO_NOT_RETAIN' not in text;assert json.loads(text)['snapshot']['weights'][c['away']]==1;baselines[key]=str(capture)
            elif mode=='start':
                assert result['state']=='ACTIVE_RECEIPT_ONLY' and result['trafficDrainedVerified'] is False;assert json.loads((out/'ACCEPTED.json').read_text())['shift']['away']==c['away'];receipts[key]=str(out/'ACCEPTED.json');accepted+=1
            elif scenario=='no-receipt':assert result['state'].startswith('VISIBLE_SHIFTS_ONLY')
            else:assert result['shift']['status']==terminal and result['expiryChangedSinceAcceptance']==(scenario=='expiry-change')
        else:
            assert not (out/'ACCEPTED.json').exists()
            if scenario in ('denied-start','wrong-receipt-arn','wrong-receipt-az','wrong-receipt-status','wrong-duration','wrong-comment','wrong-http','naive-time'):assert (out/'INTENT.json').exists()
            elif scenario!='existing-output':assert not out.exists()
            if scenario=='denied-start':assert 'SENSITIVE_SERVICE_ECHO' not in str(failure) and failure.__suppress_context__
            if scenario=='existing-baseline':assert capture.read_text()=='DO NOT OVERWRITE'
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        boto3.Session=session_before;sys.argv=before
        for stub in stubs.values():stub.deactivate()
for c in variants:
    run(c,mode='capture');run(c);run(c,mode='status')
for scenario in ('account-confirmation','away-confirmation','approval','account','partition','lb-arn','lb-type','lb-state','lb-created','lb-vpc','single-az','duplicate-az','outpost','missing-subnet','integration-off','crosszone-unknown','conflicting-attrs','mapping-region','mapping-type','mapping-state','mapping-duplicate','mapping-id','mapping-missing','managed-arn','active-shift','autoshift','autoshift-enabled','practice','missing-autoshifts','weight','weight-foreign','topology-drift','crosszone-drift','missing-baseline','foreign-baseline','existing-output','denied-read','denied-start','wrong-receipt-arn','wrong-receipt-az','wrong-receipt-status','wrong-duration','wrong-comment','wrong-http','naive-time'):run(variants[0],scenario)
for terminal in ('EXPIRED','CANCELED'):run(variants[0],mode='status',terminal=terminal)
for scenario in ('no-receipt','foreign-receipt','foreign-list','missing-receipt-id','pagination','pagination-cycle','duplicate','conflict','expiry-change'):run(variants[0],scenario,mode='status')
run(variants[0],'existing-baseline',mode='capture');run(variants[0],mode='capture',cli=True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'fakeAcceptedShifts':accepted,'work':str(root),'awsCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
