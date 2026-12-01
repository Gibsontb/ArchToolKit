/** Actual SDK response/request shapes; synthetic metadata, sockets/DNS blocked. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_LEGACY_ML_SERVICE as b}from'../src/cloud/aws-legacy-ml-service.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'legacy-ml-')),variants=[];
for(const region of ['us-east-1','eu-west-1']){const result=b.build({...defaultValues(b),aws_region:region,account:'123456789012',service_existing_customer:true,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'INVENTORY.py'),result.files['INVENTORY.py']);variants.push(JSON.parse(result.files['ML-CONFIG.json']));}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def no_network(*args,**kwargs):raise RuntimeError('Network disabled for legacy ML model checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
import boto3,botocore
RealSession=boto3.Session
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'INVENTORY.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,30,tzinfo=datetime.timezone.utc);count=0;reports=0
def run(base,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(base);approved=True;observed=now;output=root/('report-'+str(count))
    session=RealSession(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region']);cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    sts=session.client('sts',config=cfg,endpoint_url='https://sts.'+c['region']+'.amazonaws.com');ml=session.client('machinelearning',config=cfg,endpoint_url='https://machinelearning.'+c['region']+'.amazonaws.com')
    identity={'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Synthetic/Test','UserId':'TEST'}
    row={'MLModelId':'ml-synthetic','MLModelType':'BINARY','Status':'COMPLETED','SizeInBytes':1024,'Name':'PRIVATE_NAME_NOT_SAVED','InputDataLocationS3':'s3://PRIVATE_TRAINING_LOCATION','CreatedByIamUser':'arn:aws:iam::123456789012:user/PRIVATE_USER','TrainingParameters':{'algorithm':'PRIVATE_TRAINING_PARAMETER'},'Message':'PRIVATE_ERROR_NOT_SAVED','EndpointInfo':{'EndpointStatus':'READY','EndpointUrl':'https://PRIVATE_ENDPOINT_NOT_SAVED'}}
    pages=[{'Results':[row]}];early=scenario in ('approval','existing','config-approval','account','region','naive-time','duplicate-config','nonfinite-config','existing-output')
    if scenario=='approval':approved=False
    if scenario=='existing':c['existingCustomer']=False
    if scenario=='config-approval':c['approved']=False
    if scenario=='account':c['account']='123'
    if scenario=='region':c['region']='us-west-2'
    if scenario=='naive-time':observed=now.replace(tzinfo=None)
    if scenario=='caller-owner':identity['Account']='999999999999'
    if scenario=='caller-arn':identity['Arn']='arn:aws:sts::999999999999:assumed-role/Test/Test'
    if scenario=='caller-partition':identity['Arn']=identity['Arn'].replace('arn:aws:','arn:aws-us-gov:')
    if scenario=='empty':pages=[{'Results':[]}]
    if scenario=='missing-results':pages=[{}]
    if scenario=='missing-id':row.pop('MLModelId')
    if scenario=='invalid-id':row['MLModelId']='bad;identifier'
    if scenario=='unknown-status':row['Status']='FUTURE_UNKNOWN'
    if scenario=='unknown-type':row['MLModelType']='UNKNOWN'
    if scenario=='negative-size':row['SizeInBytes']=-1
    if scenario=='unknown-size':row.pop('SizeInBytes')
    if scenario=='no-endpoint':row.pop('EndpointInfo')
    if scenario=='unknown-endpoint':row['EndpointInfo']['EndpointStatus']='UNKNOWN'
    if scenario=='duplicate-row':pages=[{'Results':[row,copy.deepcopy(row)]}]
    if scenario in ('pagination','sparse-page','duplicate-page','conflict','cycle','empty-token'):
        second=copy.deepcopy(row)
        if scenario=='pagination':second['MLModelId']='ml-second'
        if scenario=='conflict':second['SizeInBytes']=2048
        pages=[{'Results':[] if scenario=='sparse-page' else [row],'NextToken':'NEXT1'},{'Results':[second]}]
        if scenario=='cycle':pages[1]['NextToken']='NEXT1'
        if scenario=='empty-token':pages=[{'Results':[row],'NextToken':''}]
    if scenario=='all-status-types':pages=[{'Results':[{**row,'MLModelId':'ml-'+str(i)+'-'+str(j),'MLModelType':kind,'Status':status} for i,kind in enumerate(('BINARY','MULTICLASS','REGRESSION')) for j,status in enumerate(('PENDING','INPROGRESS','FAILED','COMPLETED','DELETED'))]}]
    success=scenario in ('valid','empty','unknown-size','no-endpoint','duplicate-row','pagination','sparse-page','duplicate-page','all-status-types');identity_fails=scenario in ('caller-owner','caller-arn','caller-partition','identity-denied')
    class Session:
        def __init__(self,region_name=None):assert region_name is None or region_name==base['region']
        def client(self,name,config,endpoint_url):
            assert not early;assert name in ('sts','machinelearning');assert config.region_name==base['region'] and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'};assert endpoint_url=='https://'+name+'.'+base['region']+'.amazonaws.com';return sts if name=='sts' else ml
    with Stubber(sts) as ss,Stubber(ml) as ms:
        if not early:
            if scenario=='identity-denied':ss.add_client_error('get_caller_identity','AccessDenied')
            else:ss.add_response('get_caller_identity',identity,{})
            if not identity_fails:
                if scenario in ('denied','internal-error'):ms.add_client_error('describe_ml_models','InvalidInputException' if scenario=='denied' else 'InternalServerException',service_message='PRIVATE_ERROR_NOT_PRINTED',expected_params={'Limit':100})
                else:
                    token=None
                    for page in pages:ms.add_response('describe_ml_models',page,{'Limit':100,**({'NextToken':token} if token else {})});token=page.get('NextToken')
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw=raw[:-1]+',"account":"999999999999"}'
                if scenario=='nonfinite-config':raw=raw[:-1]+',"extra":NaN}'
                if scenario=='existing-output':output.mkdir()
                (root/'ML-CONFIG.json').write_text(raw);boto3.Session=Session;sys.argv=['INVENTORY.py','--output',str(output)]+(['--approve-metadata-retention'] if approved else []);m['main']();report=json.loads((output/'MODELS.json').read_text())
            else:report=m['collect'](c,approved,Session(),now=observed);m['write_report'](output,report)
            assert success,'Expected rejection: '+scenario
            expected=0 if scenario=='empty' else 2 if scenario=='pagination' else 15 if scenario=='all-status-types' else 1;assert report['modelCount']==expected;assert len({item['modelId'] for item in report['models']})==expected
            text=(output/'MODELS.json').read_text()+(output/'MODELS.md').read_text();assert 'PRIVATE_' not in text
            for key in ('modelNamesTrainingLocationsAndUrlsRetained','trainingDataOrPredictionsRead','trainingDeploymentOrDeletionRequested','atomicSnapshotOrFullMigrationProven'):assert report[key] is False
            if scenario in ('duplicate-row','duplicate-page'):assert report['duplicateProjectedRows']==1
            if scenario=='unknown-size':assert report['unknownModelSizeCount']==1 and report['knownModelBytes']==0
            before=(output/'MODELS.json').read_bytes()
            try:m['write_report'](output,report);raise AssertionError('Existing report overwritten')
            except FileExistsError:pass
            assert (output/'MODELS.json').read_bytes()==before;reports+=1
        except (ValueError,RuntimeError):
            if success:raise
            assert not (output/'MODELS.json').exists()
        ss.assert_no_pending_responses();ms.assert_no_pending_responses()
for c in variants:
    for scenario in ('valid','empty','unknown-size','no-endpoint','duplicate-row','pagination','sparse-page','duplicate-page','all-status-types'):run(c,scenario);run(c,scenario,True)
for scenario in ('approval','existing','config-approval','account','region','naive-time','caller-owner','caller-arn','caller-partition','identity-denied','missing-results','missing-id','invalid-id','unknown-status','unknown-type','negative-size','unknown-endpoint','conflict','cycle','empty-token','denied','internal-error'):run(variants[0],scenario)
for scenario in ('approval','existing','config-approval','duplicate-config','nonfinite-config','existing-output','denied','conflict','cycle'):run(variants[0],scenario,True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'configurations':len(variants),'writtenReports':reports,'networkDisabled':True,'awsCalls':False,'work':str(root)}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://override.invalid'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('Legacy ML SDK checks failed: '+work);
