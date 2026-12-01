/** RDS processor report: real SDK models, dummy credentials/Stubber only; no AWS or SQL calls. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{sqlServerCpuReportProgram}from'../src/cloud/aws-rds-sqlserver-cpu-files.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'rds-sqlserver-cpu-'));writeFileSync(join(work,'PROCESSORS.py'),sqlServerCpuReportProgram);writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'PROCESSORS.py'));now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc);account='123456789012';cache={};count=0;reports=0
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1')
for region in m['REGIONS']:
    cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'});cache[region]={name:s.client(name,config=cfg,endpoint_url='https://'+name+'.'+region+'.amazonaws.com') for name in ('sts','rds')}
class Session:
    def __init__(self,region_name):self.region=region_name
    def client(self,name,config,endpoint_url):
        assert name in ('sts','rds') and config.region_name==self.region and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'};assert endpoint_url=='https://'+name+'.'+self.region+'.amazonaws.com';return cache[self.region][name]
def run(region='us-east-1',engine='sqlserver-se',configured=False,scenario='valid',cli=False):
    global count,reports
    count+=1;c={'region':region,'name':'approved-db','engine':engine,'instance':'auto','version':''};approved=True;owner=account;output=root/('report-'+str(count));arn='arn:aws:rds:'+region+':'+account+':db:approved-db'
    db={'DBInstanceIdentifier':c['name'],'DBInstanceArn':arn,'DbiResourceId':'db-APPROVEDIMMUTABLEIDENTITY','InstanceCreateTime':now-datetime.timedelta(days=20),'Engine':engine,'EngineVersion':'16.00.4215.2.v1','DBInstanceClass':'db.r7i.4xlarge','LicenseModel':'license-included','StorageType':'gp3','DBInstanceStatus':'available','MultiAZ':False,'DBSubnetGroup':{'VpcId':'vpc-0123456789abcdef0'},'MasterUsername':'SENSITIVE_USER','Endpoint':{'Address':'SENSITIVE_HOST','Port':1433},'PendingModifiedValues':{'MasterUserPassword':'SENSITIVE_PASSWORD'}}
    if configured:db['ProcessorFeatures']=[{'Name':'coreCount','Value':'2'},{'Name':'threadsPerCore','Value':'2'}]
    row={'Engine':engine,'EngineVersion':db['EngineVersion'],'DBInstanceClass':db['DBInstanceClass'],'LicenseModel':'license-included','Vpc':True,'StorageType':'gp3','MultiAZCapable':True,'AvailableProcessorFeatures':[{'Name':'coreCount','DefaultValue':'8','AllowedValues':'1,2,4,8'},{'Name':'threadsPerCore','DefaultValue':'2','AllowedValues':'1,2'}]};rows=[row];after=copy.deepcopy(db)
    if scenario=='approval':approved=False
    if scenario=='account-input':owner='123'
    if scenario=='region-input':c['region']='us-gov-west-1'
    if scenario=='engine-input':c['engine']='postgres'
    if scenario=='foreign-db':db['DBInstanceArn']=arn.replace(account,'000000000000')
    if scenario=='db-engine':db['Engine']='sqlserver-ee' if engine!='sqlserver-ee' else 'sqlserver-se'
    if scenario=='license':db['LicenseModel']='bring-your-own-media'
    if scenario=='db-resource':del db['DbiResourceId']
    if scenario=='db-time':db['InstanceCreateTime']=now.replace(tzinfo=None)
    if scenario=='db-vpc':db['DBSubnetGroup']={}
    if scenario=='db-feature':db['ProcessorFeatures']=[{'Name':'UNKNOWN','Value':'4'}]
    if scenario=='db-feature-duplicate':db['ProcessorFeatures']=[{'Name':'coreCount','Value':'4'},{'Name':'coreCount','Value':'8'}]
    if scenario=='defaults-missing':row['AvailableProcessorFeatures']=[]
    if scenario=='unknown-values':row['AvailableProcessorFeatures'][0]['DefaultValue']='not-disclosed'
    if scenario=='inconsistent':other=copy.deepcopy(row);other['AvailableProcessorFeatures'][0]['DefaultValue']='16';rows.append(other)
    if scenario=='foreign-offer':row['Engine']='postgres'
    if scenario=='offer-feature':row['AvailableProcessorFeatures'][0]['Name']='UNKNOWN'
    if scenario=='offer-duplicate':row['AvailableProcessorFeatures'].append(copy.deepcopy(row['AvailableProcessorFeatures'][0]))
    if scenario=='different-storage':row['StorageType']='io2'
    if scenario=='no-offers':rows=[]
    if scenario=='defaults-markup':row['AvailableProcessorFeatures'][0]['AllowedValues']=chr(96)*3+'\n[external](https://example.invalid)'
    if scenario=='expected-version':c['version']='15.00.expected'
    if scenario=='expected-class':c['instance']='db.r7i.8xlarge'
    if scenario=='db-change':after['DBInstanceClass']='db.r7i.8xlarge'
    if scenario=='db-current-unknown':db['ProcessorFeatures']=[{'Name':'coreCount','Value':'unknown'},{'Name':'threadsPerCore','Value':'2'}];after=copy.deepcopy(db)
    if scenario=='existing-output':output.mkdir();(output/'KEEP.txt').write_text('UNCHANGED')
    early=scenario in ('approval','account-input','region-input','engine-input','duplicate-config','nonfinite-config') or cli and scenario=='existing-output';db_bad=scenario in ('foreign-db','db-engine','license','db-resource','db-time','db-vpc','db-feature','db-feature-duplicate','db-missing','db-many');offer_bad=scenario in ('foreign-offer','offer-feature','offer-duplicate','missing-offers','pagination-cycle','denied')
    a,b=Stubber(cache[region]['sts']),Stubber(cache[region]['rds']);identity={'Account':'000000000000' if scenario=='caller' else account,'Arn':'arn:aws:iam::'+account+':role/Approved','UserId':'TESTUSER'};params={'Engine':engine,'EngineVersion':db['EngineVersion'],'DBInstanceClass':db['DBInstanceClass'],'LicenseModel':'license-included','Vpc':True,'MaxRecords':100}
    if not early:
        a.add_response('get_caller_identity',identity,{})
        if scenario!='caller':
            b.add_response('describe_db_instances',{'DBInstances':[] if scenario=='db-missing' else [db,copy.deepcopy(db)] if scenario=='db-many' else [db]},{'DBInstanceIdentifier':c['name']})
            if not db_bad:
                if scenario=='denied':b.add_client_error('describe_orderable_db_instance_options',service_error_code='AccessDenied',service_message='SENSITIVE_SERVICE_ERROR',expected_params=params)
                else:
                    page={} if scenario=='missing-offers' else {'OrderableDBInstanceOptions':rows}
                    if scenario in ('pagination','pagination-cycle'):page['Marker']='page2'
                    b.add_response('describe_orderable_db_instance_options',page,params)
                    if scenario in ('pagination','pagination-cycle'):b.add_response('describe_orderable_db_instance_options',{'OrderableDBInstanceOptions':copy.deepcopy(rows),**({'Marker':'page2'} if scenario=='pagination-cycle' else {})},{**params,'Marker':'page2'})
                if not offer_bad:b.add_response('describe_db_instances',{'DBInstances':[after]},{'DBInstanceIdentifier':c['name']})
    success=scenario in ('valid','defaults-missing','unknown-values','inconsistent','different-storage','no-offers','defaults-markup','expected-version','expected-class','db-current-unknown','pagination');a.activate();b.activate();failure=None;argv=sys.argv;old_session=boto3.Session
    try:
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw=raw[:-1]+',"name":"approved-db"}'
                if scenario=='nonfinite-config':raw=raw[:-1]+',"extra":NaN}'
                (root/'SQLSERVER-CPU-CONFIG.json').write_text(raw);boto3.Session=Session;sys.argv=['PROCESSORS.py','--account',owner,'--output',str(output)]+(['--approve-metadata-retention'] if approved else []);m['main']();report=json.loads((output/'PROCESSORS.json').read_text())
            else:report=m['collect'](c,owner,approved,Session(region),now=now);m['write_report'](output,report)
        except Exception as exc:failure=exc
        assert (failure is None)==success,(scenario,engine,configured,failure)
        if success:
            expected=4 if configured else None if scenario in ('defaults-missing','unknown-values','inconsistent','different-storage','no-offers','db-current-unknown') else 16
            assert report['derivedActiveVcpus']==expected,(scenario,report['derivedActiveVcpus'],expected)
            for key in ('processorChangesApplied','cpuConfigurationValidityProven','licensingEntitlementProven','savingsGuaranteed','applicationVerified','atomicSnapshotGuaranteed'):assert report[key] is False
            assert report['expectedVersionMatches']==(scenario!='expected-version') and report['expectedClassMatches']==(scenario!='expected-class')
            text=(output/'PROCESSORS.json').read_text()+(output/'PROCESSORS.md').read_text();assert 'SENSITIVE_' not in text;assert (output/'PROCESSORS.md').read_text().count(chr(96)*3)==2;reports+=1
        else:
            if scenario=='existing-output':assert (output/'KEEP.txt').read_text()=='UNCHANGED'
            else:assert not output.exists()
            if scenario=='denied':assert 'SENSITIVE_SERVICE_ERROR' not in str(failure) and failure.__suppress_context__
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:a.deactivate();b.deactivate();sys.argv=argv;boto3.Session=old_session
for region in m['REGIONS']:
    for engine in ('sqlserver-ex','sqlserver-web','sqlserver-se','sqlserver-ee'):
        for configured in (False,True):run(region,engine,configured)
for scenario in ('approval','account-input','region-input','engine-input','caller','foreign-db','db-engine','license','db-resource','db-time','db-vpc','db-feature','db-feature-duplicate','db-missing','db-many','defaults-missing','unknown-values','inconsistent','foreign-offer','offer-feature','offer-duplicate','different-storage','no-offers','defaults-markup','expected-version','expected-class','db-change','db-current-unknown','pagination','missing-offers','pagination-cycle','denied'):run(scenario=scenario)
run(cli=True);run(scenario='existing-output',cli=True)
run(scenario='duplicate-config',cli=True);run(scenario='nonfinite-config',cli=True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'writtenReports':reports,'work':str(root),'awsCalls':False,'sqlConnections':False}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');if(r.status!==0)throw Error('RDS processor report SDK checks failed: '+work);
