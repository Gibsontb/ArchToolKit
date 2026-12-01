/** Actual botocore models; synthetic meeting metadata only, sockets/DNS blocked. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_CHIME_MEETINGS_SERVICE as b}from'../src/cloud/aws-chime-meetings-service.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'chime-meetings-')),variants=[];
for(const region of ['us-east-1','us-west-2'])for(const media of ['us-east-1','us-east-2','us-west-1','us-west-2']){
 const result=b.build({...defaultValues(b),aws_region:region,account:'123456789012',meeting:'arn:aws:chime:'+region+':123456789012:meeting/12345678-abcd-abcd-abcd-123456789abc',media_region:media,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['MEETING-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def no_network(*args,**kwargs):raise RuntimeError('Network disabled for meeting checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
import boto3,botocore
RealSession=boto3.Session
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'INSPECT.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,30,tzinfo=datetime.timezone.utc);count=0;reports=0
def run(base,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(base);approved=True;requests=[];observed=now;output=root/('report-'+str(count))
    session=RealSession(aws_access_key_id='SYNTHETIC_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region']);cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    sts=session.client('sts',config=cfg,endpoint_url='https://sts.'+c['region']+'.amazonaws.com');meetings=session.client('chime-sdk-meetings',config=cfg,endpoint_url='https://meetings-chime.'+c['region']+'.amazonaws.com');meeting_id=c['meetingArn'].rsplit('/',1)[1]
    identity={'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Synthetic/Test','UserId':'TEST'}
    meeting={'MeetingArn':c['meetingArn'],'MeetingId':meeting_id,'MediaRegion':c['mediaRegion'],'ExternalMeetingId':'PRIVATE_EXTERNAL_ID_NEVER_SAVE','TenantIds':['PRIVATE_TENANT_NEVER_SAVE'],'PrimaryMeetingId':'PRIVATE_PRIMARY_NEVER_SAVE','MeetingHostId':'PRIVATE_HOST_NEVER_SAVE','MediaPlacement':{'AudioHostUrl':'PRIVATE_AUDIO_URL_NEVER_SAVE','SignalingUrl':'PRIVATE_SIGNAL_URL_NEVER_SAVE'},'MeetingFeatures':{'Attendee':{'MaxCount':250}}}
    early=scenario in ('approval','config-approval','config-account','config-control','config-media','config-arn','naive-time','existing-output','duplicate-config','nonfinite-config')
    if scenario=='approval':approved=False
    if scenario=='config-approval':c['approved']=False
    if scenario=='config-account':c['account']='123'
    if scenario=='config-control':c['region']='us-east-2'
    if scenario=='config-media':c['mediaRegion']='us-gov-east-1'
    if scenario=='config-arn':c['meetingArn']=c['meetingArn'].replace('meeting/','meeting:')
    if scenario=='naive-time':observed=now.replace(tzinfo=None)
    if scenario=='caller-owner':identity['Account']='999999999999'
    if scenario=='caller-arn-owner':identity['Arn']='arn:aws:sts::999999999999:assumed-role/Test/Test'
    if scenario=='caller-partition':identity['Arn']=identity['Arn'].replace('arn:aws:','arn:aws-us-gov:')
    if scenario=='missing-meeting':meeting=None
    if scenario=='returned-owner':meeting['MeetingArn']=meeting['MeetingArn'].replace(c['account'],'999999999999')
    if scenario=='returned-control':meeting['MeetingArn']=meeting['MeetingArn'].replace(c['region'],'us-east-2')
    if scenario=='returned-id':meeting['MeetingId']='99999999-abcd-abcd-abcd-123456789abc'
    if scenario=='returned-media':meeting['MediaRegion']='eu-central-1'
    class Session:
        def __init__(self,region_name=None):assert region_name is None or region_name==base['region']
        def client(self,name,config,endpoint_url):
            requests.append(name);assert not early
            assert config.region_name==base['region'] and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
            assert endpoint_url==('https://sts.'+base['region']+'.amazonaws.com' if name=='sts' else 'https://meetings-chime.'+base['region']+'.amazonaws.com')
            return sts if name=='sts' else meetings
    failure=scenario!='valid';identity_fails=scenario in ('caller-owner','caller-arn-owner','caller-partition','identity-denied')
    with Stubber(sts) as ss,Stubber(meetings) as ms:
        if not early:
            if scenario=='identity-denied':ss.add_client_error('get_caller_identity','AccessDenied')
            else:ss.add_response('get_caller_identity',identity,{})
            if not identity_fails:
                if scenario in ('not-found','denied','throttled','service-error'):ms.add_client_error('get_meeting',{'not-found':'NotFoundException','denied':'ForbiddenException','throttled':'ThrottlingException','service-error':'ServiceFailureException'}[scenario],service_message='PRIVATE_ERROR_NEVER_SAVE',expected_params={'MeetingId':meeting_id})
                else:ms.add_response('get_meeting',{} if meeting is None else {'Meeting':meeting},{'MeetingId':meeting_id})
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw=raw[:-1]+',"account":"999999999999"}'
                if scenario=='nonfinite-config':raw=raw[:-1]+',"extra":NaN}'
                if scenario=='existing-output':output.mkdir()
                (root/'MEETING-CONFIG.json').write_text(raw);boto3.Session=Session;sys.argv=['INSPECT.py','--output',str(output)]+(['--approve-metadata-retention'] if approved else []);m['main']();report=json.loads((output/'MEETING.json').read_text())
            else:report=m['collect'](c,approved,Session(),now=observed);m['write_report'](output,report)
            assert not failure,'Expected rejection: '+scenario
            serialized=(output/'MEETING.json').read_text()+(output/'MEETING.md').read_text();assert 'PRIVATE_' not in serialized
            assert report['meetingArn']==base['meetingArn'] and report['controlRegion']==base['region'] and report['mediaRegion']==base['mediaRegion']
            for key in ('externalIdsOrMediaUrlsRetained','attendeesOrJoinTokensRead','meetingLifecycleOrMediaOperationRequested','estateInventoryOrMigrationProven'):assert report[key] is False
            before=(output/'MEETING.json').read_bytes()
            try:m['write_report'](output,report);raise AssertionError('Existing output overwritten')
            except FileExistsError:pass
            assert (output/'MEETING.json').read_bytes()==before;reports+=1
        except (ValueError,RuntimeError):
            if not failure:raise
            assert not (output/'MEETING.json').exists()
        ss.assert_no_pending_responses();ms.assert_no_pending_responses()
for c in variants:run(c);run(c,cli=True)
for scenario in ('approval','config-approval','config-account','config-control','config-media','config-arn','naive-time','caller-owner','caller-arn-owner','caller-partition','identity-denied','missing-meeting','returned-owner','returned-control','returned-id','returned-media','not-found','denied','throttled','service-error'):run(variants[0],scenario)
for scenario in ('approval','config-approval','config-account','config-control','config-media','config-arn','existing-output','duplicate-config','nonfinite-config','not-found','denied','returned-owner','returned-media'):run(variants[0],scenario,True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'configurations':len(variants),'writtenReports':reports,'networkDisabled':True,'awsCalls':False,'work':str(root)}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://override.invalid'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('Chime Meetings SDK checks failed: '+work);
