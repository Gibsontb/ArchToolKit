/** Existing exported Keyspaces preflight/check programs, actual SDK Stubber shapes; no AWS/CQL calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {spawnSync} from 'node:child_process';
import {AWS_KEYSPACES_SERVICE as b} from '../src/cloud/aws-keyspaces-service.ts';import {defaultValues} from '../src/kit/blueprint.ts';import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'keyspaces-sdk-')),variants=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const create of ['NEW','EXISTING'])for(const capacity of ['PAY_PER_REQUEST','PROVISIONED']){
 const r=b.build({...defaultValues(b),aws_region:region,name:'records',keyspace:'application',role:'arn:aws:iam::123456789012:role/CassandraApplication',kms:'arn:aws:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',create,capacity,reads:100,writes:50,...(capacity==='PROVISIONED'?{ttl:3600,timestamps:'YES'}:{})});if(r.findings.length)throw Error(JSON.stringify(r.findings));const id=variants.length;
 for(const name of ['CHECK.py','PREFLIGHT.py'])writeFileSync(join(work,id+'-'+name),r.files[name]);variants.push({id,create,config:JSON.parse(r.files['CLIENT-CONFIG.json'])});
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());original=boto3.Session;count=0
def run(v,scenario='valid',program='CHECK.py'):
    global count
    count+=1;c=copy.deepcopy(v['config']);(root/'CLIENT-CONFIG.json').write_text(json.dumps(c))
    session=original(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region']);sts=session.client('sts');api=session.client('keyspaces');a,b=Stubber(sts),Stubber(api)
    class Session:
        def __init__(self,region_name):assert region_name==c['region']
        def client(self,name):return sts if name=='sts' else api
    identity={'Account':'000000000000' if scenario=='account' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'}
    a.add_response('get_caller_identity',identity,{})
    if scenario!='account':
        if program=='PREFLIGHT.py' and v['create']=='EXISTING':
            response={'keyspaceName':c['keyspace'],'resourceArn':c['arn'].split('/table/')[0]+'/','replicationStrategy':'MULTI_REGION' if scenario=='multi-region' else 'SINGLE_REGION'}
            if scenario=='keyspace-arn':response['resourceArn']=response['resourceArn'].replace(c['account'],'000000000000')
            if scenario=='denied':b.add_client_error('get_keyspace',service_error_code='AccessDeniedException',expected_params={'keyspaceName':c['keyspace']})
            else:b.add_response('get_keyspace',response,{'keyspaceName':c['keyspace']})
        if program=='CHECK.py':
            table={'keyspaceName':c['keyspace'],'tableName':c['table'],'resourceArn':c['arn'],'status':'ACTIVE','schemaDefinition':copy.deepcopy(c['schema']),'capacitySpecification':{'throughputMode':c['capacity']},'encryptionSpecification':{'type':'CUSTOMER_MANAGED_KMS_KEY','kmsKeyIdentifier':c['kms']},'pointInTimeRecovery':{'status':'ENABLED'},'defaultTimeToLive':c['ttl']}
            if c['capacity']=='PROVISIONED':table['capacitySpecification'].update(readCapacityUnits=c['reads'],writeCapacityUnits=c['writes'])
            if c['ttl']:table['ttl']={'status':'ENABLED'}
            if c['timestamps']:table['clientSideTimestamps']={'status':'ENABLED'}
            if scenario=='arn':table['resourceArn']=c['arn'].replace(c['account'],'000000000000')
            if scenario=='state':table['status']='CREATING'
            if scenario=='replica':table['replicaSpecifications']=[{'region':'eu-west-1','status':'ACTIVE'}]
            if scenario=='columns':table['schemaDefinition']['allColumns'][0]['type']='int'
            if scenario=='key-order':table['schemaDefinition']['partitionKeys']=[{'name':'payload'}]
            if scenario=='capacity':table['capacitySpecification']['readCapacityUnits']=99
            if scenario=='capacity-mode':table['capacitySpecification']['throughputMode']='PAY_PER_REQUEST'
            if scenario=='kms':table['encryptionSpecification']['kmsKeyIdentifier']=c['kms'].replace(c['account'],'000000000000')
            if scenario=='pitr':table['pointInTimeRecovery']['status']='DISABLED'
            if scenario=='ttl':table['defaultTimeToLive']=42
            if scenario=='ttl-feature':table['ttl']={'status':'DISABLED'}
            if scenario=='timestamps':table['clientSideTimestamps']={'status':'DISABLED'}
            if scenario=='denied':b.add_client_error('get_table',service_error_code='AccessDeniedException',expected_params={'keyspaceName':c['keyspace'],'tableName':c['table']})
            else:b.add_response('get_table',table,{'keyspaceName':c['keyspace'],'tableName':c['table']})
    a.activate();b.activate();boto3.Session=Session;failure=None
    try:
        with contextlib.redirect_stdout(io.StringIO()) as output:
            try:runpy.run_path(str(root/(str(v['id'])+'-'+program)),run_name='__main__')
            except Exception as exc:failure=exc
        assert (failure is None)==(scenario=='valid'),(scenario,failure)
        if scenario=='valid' and program=='CHECK.py':assert json.loads(output.getvalue())['cql_or_rows_tested'] is False
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:boto3.Session=original;a.deactivate();b.deactivate()
for v in variants:
    for program in ('CHECK.py','PREFLIGHT.py'):run(v,program=program)
for scenario in ('account','denied','arn','state','replica','columns','key-order','capacity','capacity-mode','kms','pitr','ttl','ttl-feature','timestamps'):run(variants[1],scenario)
for scenario in ('account','denied','keyspace-arn','multi-region'):run(variants[2],scenario,'PREFLIGHT.py')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'work':str(root),'awsOrCqlCalls':False}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
