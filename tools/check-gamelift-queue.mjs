/** Exported GameLift SDK program against real SDK models/Stubber; dummy credentials, no AWS calls. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_GAMELIFT_QUEUE_SERVICE as b,GAMELIFT_QUEUE_REGIONS as regions}from'../src/cloud/aws-gamelift-queue-service.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'gamelift-queue-')),variants=[],account='123456789012',fleet=(region,n)=>'arn:aws:gamelift:'+region+':'+account+':fleet/fleet-12345678-abcd-4bcd-8bcd-'+String(n).padStart(12,'0');
for(const region of regions)for(const timeout of ['60','120','300','600'])for(const latency of ['50','100','150','200'])for(const priority of ['LATENCY','COST']){
 const r=b.build({...defaultValues(b),aws_region:region,account,name:'approved-queue',fleets:regions.map((r,i)=>fleet(r,i+1)).join(','),topic:'arn:aws:sns:'+region+':'+account+':approved-events',key:'arn:aws:kms:'+region+':'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',timeout,latency,priority,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'QUEUE.py'),r.files['QUEUE.py']);variants.push(JSON.parse(r.files['QUEUE-CONFIG.json']));
}
for(const region of regions){const c=variants.find(value=>value.region===region);variants.push({...c,fleets:[fleet('us-west-2',1)]},{...c,fleets:[...c.fleets,fleet(region,5)]});}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'QUEUE.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc);cache={};cases=0;accepted=0
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
for region in m['REGIONS']:
    cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'});cache[region]={service:s.client(service,config=cfg,endpoint_url='https://'+service+'.'+region+'.amazonaws.com') for service in ('sts','sns','kms','gamelift')}
    assert cache[region]['gamelift'].meta.endpoint_url=='https://gamelift.'+region+'.amazonaws.com'
class Session:
    def client(self,service,config,endpoint_url):
        region=config.region_name;assert service in ('sts','sns','kms','gamelift') and region in m['REGIONS'] and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        assert endpoint_url=='https://'+service+'.'+region+'.amazonaws.com';return cache[region][service]
def fixture(c):
    fleets=[{'FleetArn':arn,'FleetId':arn.rsplit('/',1)[1],'CreationTime':now,'Status':'ACTIVE','ComputeType':'EC2','FleetType':'ON_DEMAND' if i%2==0 else 'SPOT','InstanceType':'c5.large','OperatingSystem':'AMAZON_LINUX_2023','Name':'SENSITIVE_FLEET_NAME','ServerLaunchParameters':'SENSITIVE_ARGUMENTS'} for i,arn in enumerate(c['fleets'])]
    topic={'TopicArn':c['topic'],'Owner':c['account'],'KmsMasterKeyId':c['key'],'FifoTopic':'false','Policy':'SENSITIVE_TOPIC_POLICY'}
    key={'Arn':c['key'],'KeyId':c['key'].rsplit('/',1)[1],'AWSAccountId':c['account'],'Enabled':True,'KeyState':'Enabled','KeyManager':'CUSTOMER','KeySpec':'SYMMETRIC_DEFAULT','KeyUsage':'ENCRYPT_DECRYPT'}
    locations=list(dict.fromkeys(arn.split(':')[3] for arn in c['fleets']));order=['LATENCY','COST','DESTINATION','LOCATION'] if c['priority']=='LATENCY' else ['COST','LATENCY','DESTINATION','LOCATION']
    request={'Name':c['name'],'Destinations':[{'DestinationArn':arn} for arn in c['fleets']],'FilterConfiguration':{'AllowedLocations':locations},'PriorityConfiguration':{'PriorityOrder':order,'LocationOrder':locations},'TimeoutInSeconds':c['timeout'],'PlayerLatencyPolicies':[{'MaximumIndividualPlayerLatencyMilliseconds':c['latency']}],'NotificationTarget':c['topic']}
    queue={**copy.deepcopy(request),'GameSessionQueueArn':'arn:aws:gamelift:'+c['region']+':'+c['account']+':gamesessionqueue/'+c['name']}
    return fleets,topic,key,request,queue
def invoke(c,mode='capture',scenario='valid',baseline=None,receipt=None,cli=False):
    global cases,accepted
    cases+=1;c=copy.deepcopy(c);region=c['region'];fleets,topic,key,request,queue=fixture(c);out=root/('output-'+str(cases));capture=root/('baseline-'+str(cases)+'.json');args=argparse.Namespace(capture_baseline=str(capture) if mode=='capture' else None,create=mode=='create',verify=mode=='verify',baseline=str(baseline) if baseline else None,receipt=str(receipt) if receipt else None,confirm_account=c['account'],confirm_name=c['name'],output=str(out))
    if scenario=='approval':c['approved']=False
    if scenario=='coercion':c['timeout']=True
    if scenario=='foreign-config':c['fleets'][0]=c['fleets'][0].replace(c['account'],'000000000000')
    if scenario=='confirm':args.confirm_account='000000000000'
    if scenario=='account':identity_account='000000000000'
    else:identity_account=c['account']
    if scenario=='fleet-owner':fleets[0]['FleetArn']=fleets[0]['FleetArn'].replace(c['account'],'000000000000')
    if scenario=='fleet-id':fleets[0]['FleetId']='fleet-00000000-abcd-4bcd-8bcd-123456789abc'
    if scenario=='fleet-state':fleets[0]['Status']='ACTIVATING'
    if scenario=='fleet-type':fleets[0]['ComputeType']='ANYWHERE'
    if scenario=='fleet-time':fleets[0]['CreationTime']=now.replace(tzinfo=None)
    if scenario=='fleet-drift':fleets[0]['FleetType']='SPOT'
    if scenario=='topic-owner':topic['Owner']='000000000000'
    if scenario=='topic-key':topic['KmsMasterKeyId']='alias/aws/sns'
    if scenario=='topic-fifo':topic['FifoTopic']='true'
    if scenario=='key-owner':key['AWSAccountId']='000000000000'
    if scenario=='key-disabled':key['Enabled']=False;key['KeyState']='Disabled'
    if scenario=='key-manager':key['KeyManager']='AWS'
    if scenario=='key-spec':key['KeySpec']='RSA_2048'
    if scenario=='key-multiregion':key['MultiRegion']=True
    if scenario=='response-owner':queue['GameSessionQueueArn']=queue['GameSessionQueueArn'].replace(c['account'],'000000000000')
    if scenario=='response-filter':queue['FilterConfiguration']['AllowedLocations'].append('eu-west-1')
    if scenario=='response-order':queue['Destinations'].reverse()
    if scenario=='response-priority':queue['PriorityConfiguration']['PriorityOrder'].reverse()
    if scenario=='response-latency':queue['PlayerLatencyPolicies'][0]['PolicyDurationSeconds']=1
    if scenario=='response-event':queue['CustomEventData']='SENSITIVE_UNAPPROVED'
    if scenario=='response-topic':queue['NotificationTarget']=queue['NotificationTarget'].replace(c['account'],'000000000000')
    if scenario=='existing-output':out.mkdir();(out/'KEEP.txt').write_text('UNCHANGED')
    if scenario=='existing-capture':capture.write_text('UNCHANGED')
    if scenario=='baseline-request':
        edited=json.loads(Path(baseline).read_text());edited['request']['FilterConfiguration']['AllowedLocations'].append('eu-west-1');path=root/('edited-baseline-'+str(cases)+'.json');path.write_text(json.dumps(edited));args.baseline=str(path)
    if scenario in ('receipt-binding','receipt-owner','receipt-request'):
        edited=json.loads(Path(receipt).read_text())
        if scenario=='receipt-binding':edited['bindingSha256']='wrong'
        if scenario=='receipt-owner':edited['queue']['arn']=edited['queue']['arn'].replace(c['account'],'000000000000')
        if scenario=='receipt-request':edited['queue']['requestSha256']='wrong'
        path=root/('edited-receipt-'+str(cases)+'.json');path.write_text(json.dumps(edited));args.receipt=str(path)
    stubs={(r,service):Stubber(client) for r,services in cache.items() for service,client in services.items()};api=m['clients'](c,Session());early=scenario in ('approval','coercion','foreign-config','confirm') or cli and scenario=='existing-output'
    fleet_fail=scenario in ('fleet-owner','fleet-id','fleet-state','fleet-type','fleet-time','fleet-missing','fleet-pagination')
    topic_fail=scenario in ('topic-owner','topic-key','topic-fifo');key_fail=scenario in ('key-owner','key-disabled','key-manager','key-spec','key-multiregion')
    absence_fail=scenario in ('existing-name','foreign-list','missing-list','pagination-cycle','denied-list')
    if not early:
        stubs[region,'sts'].add_response('get_caller_identity',{'Account':identity_account,'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'},{})
        if scenario!='account':
            if mode=='verify':
                if not scenario.startswith('receipt-'):stubs[region,'gamelift'].add_response('describe_game_session_queues',{'GameSessionQueues':[queue]},{'Names':['arn:aws:gamelift:'+region+':'+c['account']+':gamesessionqueue/'+c['name']]})
            else:
                for i,f in enumerate(fleets):
                    page={'FleetAttributes':[] if scenario=='fleet-missing' and i==0 else [f]}
                    if scenario=='fleet-pagination' and i==0:page['NextToken']='unexpected'
                    stubs[c['fleets'][i].split(':')[3],'gamelift'].add_response('describe_fleet_attributes',page,{'FleetIds':[c['fleets'][i]]})
                    if fleet_fail:break
                if not fleet_fail:
                    stubs[region,'sns'].add_response('get_topic_attributes',{'Attributes':topic},{'TopicArn':c['topic']})
                    if not topic_fail:
                        stubs[region,'kms'].add_response('describe_key',{'KeyMetadata':key},{'KeyId':c['key']})
                        if not key_fail:
                            other={'Name':'other-queue','GameSessionQueueArn':'arn:aws:gamelift:'+region+':'+c['account']+':gamesessionqueue/other-queue'}
                            if scenario=='existing-name':other=queue
                            if scenario=='foreign-list':other['GameSessionQueueArn']=other['GameSessionQueueArn'].replace(c['account'],'000000000000')
                            if scenario=='denied-list':stubs[region,'gamelift'].add_client_error('describe_game_session_queues',service_error_code='UnauthorizedException',service_message='SENSITIVE_SERVICE_ERROR',expected_params={})
                            else:
                                page={} if scenario=='missing-list' else {'GameSessionQueues':[other]}
                                if scenario in ('pagination','pagination-cycle'):page['NextToken']='page2'
                                stubs[region,'gamelift'].add_response('describe_game_session_queues',page,{})
                                if scenario in ('pagination','pagination-cycle'):stubs[region,'gamelift'].add_response('describe_game_session_queues',{'GameSessionQueues':[] ,**({'NextToken':'page2'} if scenario=='pagination-cycle' else {})},{'NextToken':'page2'})
                            if mode=='create' and not absence_fail and scenario not in ('fleet-drift','existing-output','baseline-request'):
                                if scenario=='create-denied':stubs[region,'gamelift'].add_client_error('create_game_session_queue',service_error_code='UnauthorizedException',service_message='SENSITIVE_SERVICE_ERROR',expected_params=request)
                                else:stubs[region,'gamelift'].add_response('create_game_session_queue',{'GameSessionQueue':queue,'ResponseMetadata':{'HTTPStatusCode':500 if scenario=='http' else 200}},request)
    for stub in stubs.values():stub.activate()
    success=scenario in ('valid','pagination');failure=None;old_session=boto3.Session;argv=sys.argv
    try:
        try:
            if cli:
                (root/'QUEUE-CONFIG.json').write_text(json.dumps(c));boto3.Session=lambda **kwargs:Session();sys.argv=['QUEUE.py']+(['--capture-baseline',str(capture)] if mode=='capture' else ['--create','--baseline',str(baseline),'--confirm-account',args.confirm_account,'--confirm-name',args.confirm_name,'--output',str(out)] if mode=='create' else ['--verify','--receipt',str(receipt)]);m['main']();result=None
            else:result=m['run'](c,args,api)
        except Exception as exc:failure=exc
        assert (failure is None)==success,(mode,scenario,failure)
        if success:
            if mode=='capture':assert 'SENSITIVE_' not in capture.read_text()
            if mode=='create':
                accepted+=1;data=json.loads((out/'ACCEPTED.json').read_text());assert data['queue']['placementRequestedByClient'] is False and data['queue']['applicationVerified'] is False;assert json.loads((out/'INTENT.json').read_text())['request']==request
            if result is not None and mode=='verify':assert result['state']=='QUEUE_CONFIGURATION_ONLY' and not result['placementRequestedByClient']
        else:
            if mode=='create' and (scenario.startswith('response-') or scenario in ('create-denied','http')):assert (out/'INTENT.json').exists() and not (out/'ACCEPTED.json').exists()
            elif scenario=='existing-output':assert (out/'KEEP.txt').read_text()=='UNCHANGED'
            else:assert not out.exists()
            if scenario=='existing-capture':assert capture.read_text()=='UNCHANGED'
            if scenario in ('denied-list','create-denied'):assert 'SENSITIVE_SERVICE_ERROR' not in str(failure) and failure.__suppress_context__
        for stub in stubs.values():stub.assert_no_pending_responses()
        return capture if mode=='capture' else out/'ACCEPTED.json'
    finally:
        for stub in stubs.values():stub.deactivate()
        boto3.Session=old_session;sys.argv=argv
for c in variants:
    baseline=invoke(c);receipt=invoke(c,'create',baseline=baseline);invoke(c,'verify',receipt=receipt)
c=variants[0];baseline=invoke(c);receipt=invoke(c,'create',baseline=baseline)
for scenario in ('approval','coercion','foreign-config','confirm','account','fleet-owner','fleet-id','fleet-state','fleet-type','fleet-time','fleet-missing','fleet-pagination','fleet-drift','topic-owner','topic-key','topic-fifo','key-owner','key-disabled','key-manager','key-spec','existing-name','foreign-list','missing-list','pagination-cycle','denied-list','create-denied','http','response-owner','response-filter','response-order','response-priority','response-latency','response-event','response-topic','existing-output'):invoke(c,'create',scenario,baseline=baseline)
invoke(c,scenario='pagination');invoke(c,scenario='existing-capture');invoke(c,cli=True);invoke(c,'create',baseline=baseline,cli=True);invoke(c,'verify',receipt=receipt,cli=True)
invoke(c,'create','baseline-request',baseline=baseline)
invoke(c,'create','key-multiregion',baseline=baseline);invoke(c,'create','create-denied',baseline=baseline,cli=True)
for scenario in ('receipt-binding','receipt-owner','receipt-request','response-owner','response-filter','response-order','response-priority','response-latency','response-event','response-topic'):invoke(c,'verify',scenario,receipt=receipt)
print(json.dumps({'sdk':botocore.__version__,'modelCases':cases,'configurations':len(variants),'fakeCreatedQueues':accepted,'work':str(root),'awsCalls':False}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('GameLift queue SDK checks failed: '+work);
