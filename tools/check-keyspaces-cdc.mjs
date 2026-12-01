/** Generated client exercised with actual botocore models and explicit dummy credentials; no AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
import {AWS_KEYSPACES_CDC_SERVICE as b} from '../src/cloud/aws-keyspaces-cdc-service.ts';import {defaultValues} from '../src/kit/blueprint.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'keyspaces-cdc-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const view of ['KEYS_ONLY','NEW_IMAGE','OLD_IMAGE','NEW_AND_OLD_IMAGES']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',keyspace:'application',table:'records',view,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'CDC.py'),r.files['CDC.py']);variants.push(JSON.parse(r.files['CDC-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import argparse,copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'CDC.py'));variants=json.loads((root/'VARIANTS.json').read_text());count=0;receipts=0
now=datetime.datetime(2026,1,1,tzinfo=datetime.timezone.utc)
def run(c,scenario='valid',mode='enable'):
    global count,receipts
    c=copy.deepcopy(c);count+=1;arn=m['validate'](c)
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region'])
    cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    sts=session.client('sts',config=cfg);api=session.client('keyspaces',config=cfg)
    assert api.meta.endpoint_url=='https://cassandra.'+c['region']+'.amazonaws.com'
    class Factory:
        def client(self,name,config,endpoint_url):
            assert config.retries['total_max_attempts']==1 and config.region_name==c['region'] and config.use_fips_endpoint is False
            assert endpoint_url=='https://'+('sts.' if name=='sts' else 'cassandra.')+c['region']+'.amazonaws.com'
            return sts if name=='sts' else api
    assert m['clients'](c,Factory())==(sts,api)
    a,b=Stubber(sts),Stubber(api)
    identity={'Account':c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    ks={'keyspaceName':c['keyspace'],'resourceArn':arn.split('/table/')[0]+'/','replicationStrategy':'SINGLE_REGION'}
    table={'keyspaceName':c['keyspace'],'tableName':c['table'],'resourceArn':arn,'creationTimestamp':now,'status':'ACTIVE','schemaDefinition':{'allColumns':[{'name':'id','type':'text'}],'partitionKeys':[{'name':'id'}]},'capacitySpecification':{'throughputMode':'PAY_PER_REQUEST'},'encryptionSpecification':{'type':'AWS_OWNED_KMS_KEY'},'pointInTimeRecovery':{'status':'ENABLED','earliestRestorableTimestamp':now},'ttl':{'status':'ENABLED'},'defaultTimeToLive':3600,'clientSideTimestamps':{'status':'ENABLED'},'comment':{'message':'SENSITIVE_COMMENT_DO_NOT_RETAIN'}}
    saved={key:value for key,value in table.items() if key not in ('keyspaceName','tableName','status','comment')};saved['pointInTimeRecovery']={'status':'ENABLED'};saved=json.loads(m['encoded'](saved))
    baseline=root/('baseline-'+str(count)+'.json');m['write'](baseline,{'configSha256':m['hashlib'].sha256(m['encoded'](c)).hexdigest(),'settings':saved})
    output=root/('output-'+str(count));capture=root/('capture-'+str(count)+'.json')
    args=argparse.Namespace(enable=mode=='enable',status=mode=='status',capture_baseline=str(capture) if mode=='capture' else None,baseline=str(baseline),confirm_account=c['account'],output=str(output))
    if scenario=='confirmation':args.confirm_account='000000000000'
    if scenario=='owner':identity['Account']='000000000000'
    if scenario=='partition':identity['Arn']=identity['Arn'].replace('arn:aws:','arn:aws-us-gov:')
    if scenario=='multi':ks['replicationStrategy']='MULTI_REGION'
    if scenario=='foreign-keyspace':ks['resourceArn']=ks['resourceArn'].replace(c['account'],'000000000000')
    if scenario=='foreign-table':table['resourceArn']=arn.replace(c['account'],'000000000000')
    if scenario=='inactive':table['status']='CREATING'
    if scenario=='prior-cdc':table['cdcSpecification']={'status':'DISABLED','viewType':c['view']}
    if scenario=='prior-stream':table['latestStreamArn']=arn+'/stream/previous'
    if scenario=='replicas':table['replicaSpecifications']=[{'region':'us-west-2','status':'ACTIVE'}]
    if scenario=='incomplete':del table['schemaDefinition']
    if scenario=='schema-drift':table['schemaDefinition']['allColumns'][0]['type']='int'
    if scenario=='capacity-drift':table['capacitySpecification']={'throughputMode':'PROVISIONED','readCapacityUnits':10,'writeCapacityUnits':10}
    if scenario=='key-drift':table['encryptionSpecification']={'type':'CUSTOMER_MANAGED_KMS_KEY','kmsKeyIdentifier':'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}
    if scenario=='ttl-drift':table['defaultTimeToLive']=7200
    if scenario=='pitr-drift':table['pointInTimeRecovery']['status']='DISABLED'
    if scenario=='timestamp-drift':table['clientSideTimestamps']['status']='DISABLED'
    if scenario=='existing-output':output.mkdir()
    if scenario=='existing-baseline':capture.write_text('DO NOT OVERWRITE')
    if scenario=='foreign-baseline':baseline.write_text('{}')
    if mode=='status':
        table['cdcSpecification']={'status':'ENABLING' if scenario=='pending' else 'ENABLED','viewType':'INVALID' if scenario=='bad-view' else c['view']}
        table['latestStreamArn']=arn+'/stream/2026-11-29T01:02:03.456'
        if scenario=='foreign-stream':table['latestStreamArn']=table['latestStreamArn'].replace(c['account'],'000000000000')
        if scenario=='missing-stream':del table['latestStreamArn']
        if scenario=='updating':table['status']='UPDATING'
        if scenario=='disabled':table['cdcSpecification']['status']='DISABLED'
    req={'keyspaceName':c['keyspace'],'tableName':c['table']}
    if scenario!='confirmation':
        a.add_response('get_caller_identity',identity,{})
        if scenario not in ('owner','partition'):
            b.add_response('get_keyspace',ks,{'keyspaceName':c['keyspace']})
            if scenario not in ('multi','foreign-keyspace'):
                b.add_response('get_table',table,req)
                if mode=='enable' and scenario in ('valid','denied-update','wrong-receipt'):
                    request={**req,'cdcSpecification':{'status':'ENABLED','viewType':c['view'],'propagateTags':'NONE'}}
                    if scenario=='denied-update':b.add_client_error('update_table',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=request)
                    else:b.add_response('update_table',{'resourceArn':arn if scenario=='valid' else arn.replace(c['account'],'000000000000')},request)
    expected=scenario in ('valid','pending','missing-stream','updating')
    a.activate();b.activate()
    try:
        result=m['run'](c,args,sts,api)
        assert expected,(scenario,result)
        if mode=='enable':
            assert result['state']=='ACCEPTED_NOT_VERIFIED';assert json.loads((output/'ACCEPTED.json').read_text())['tableArn']==arn;receipts+=1
        elif mode=='capture':
            assert 'SENSITIVE_COMMENT' not in capture.read_text();assert json.loads(capture.read_text())['settings']==saved
        else:assert result['state']==('PENDING' if scenario in ('pending','missing-stream','updating') else 'TABLE_CDC_ENABLED') and result['consumerVerified'] is False
    except Exception as exc:
        if expected:raise
        if isinstance(exc,AssertionError):raise
        assert 'SENSITIVE_SERVICE_ECHO' not in str(exc)
        assert not (output/'ACCEPTED.json').exists()
        if scenario in ('denied-update','wrong-receipt'):assert (output/'INTENT.json').exists()
        elif scenario!='existing-output':assert not output.exists()
        if scenario=='existing-baseline':assert capture.read_text()=='DO NOT OVERWRITE'
    a.assert_no_pending_responses();b.assert_no_pending_responses();a.deactivate();b.deactivate()
for c in variants:
    for mode in ('capture','enable','status'):run(c,mode=mode)
for scenario in ('confirmation','owner','partition','multi','foreign-keyspace','foreign-table','inactive','prior-cdc','prior-stream','replicas','incomplete','schema-drift','capacity-drift','key-drift','ttl-drift','pitr-drift','timestamp-drift','foreign-baseline','existing-output','denied-update','wrong-receipt'):run(variants[0],scenario)
for scenario in ('pending','missing-stream','updating','foreign-stream','bad-view','disabled','schema-drift'):run(variants[0],scenario,'status')
run(variants[0],'existing-baseline','capture')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'fakeAcceptedUpdates':receipts,'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
