/** Actual SDK shapes and local output validation, explicit dummy credentials and Stubber; no AWS. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CLOUDDIRECTORY_SERVICE as b} from '../src/cloud/aws-clouddirectory-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'clouddirectory-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const content of ['identity','names'])for(const states of ['ENABLED','DISABLED','DELETED','ENABLED,DISABLED,DELETED']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',service_existing_customer:true,approved:'true',content,states,names_approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'DIRECTORIES.py'),r.files['DIRECTORIES.py']);variants.push(JSON.parse(r.files['DIRECTORY-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,csv,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'DIRECTORIES.py'));count=0;reports=[];regional={}
for region in ('us-east-1','us-east-2','us-west-2'):
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False);regional[region]={n:session.client(n,config=cfg) for n in ('sts','clouddirectory')}
    assert regional[region]['clouddirectory'].meta.endpoint_url=='https://clouddirectory.'+region+'.amazonaws.com'
class Session:
    def client(self,name,config):
        assert config.region_name in regional and config.use_fips_endpoint is False
        return regional[config.region_name][name]
def run(original,scenario):
    global count
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};early=scenario in ('bad-region','bad-account','bad-approval','not-existing','no-states','bad-state','bad-content','names-not-approved')
    if scenario=='bad-region':c['region']='us-west-1'
    if scenario=='bad-account':c['account']='123'
    if scenario=='bad-approval':c['approved']=False
    if scenario=='not-existing':c['existingCustomer']=False
    if scenario=='no-states':c['states']=[]
    if scenario=='bad-state':c['states']=['enabled']
    if scenario=='bad-content':c['content']='all'
    if scenario=='names-not-approved':c['content']='names';c['namesApproved']=False
    if not early:
        stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Reader/test','UserId':'MODELTEST'},{})
        if scenario not in ('owner','partition'):
            for state in c['states']:
                args={'state':state,'MaxResults':100};arn='arn:aws:clouddirectory:'+c['region']+':'+c['account']+':directory/Id_'+state
                item={'DirectoryArn':arn,'State':state,'Name':'SENSITIVE_NAME','CreationDateTime':datetime.datetime(2025,1,1,tzinfo=datetime.timezone.utc)}
                if scenario=='foreign-account':item['DirectoryArn']=arn.replace(c['account'],'000000000000')
                if scenario=='foreign-region':item['DirectoryArn']=arn.replace(c['region'],'eu-west-1')
                if scenario=='foreign-partition':item['DirectoryArn']=arn.replace('arn:aws:','arn:aws-us-gov:')
                if scenario=='bad-arn':item['DirectoryArn']=arn+'/extra'
                if scenario=='wrong-state':item['State']='DISABLED' if state=='ENABLED' else 'ENABLED'
                if scenario=='missing-created':del item['CreationDateTime']
                if scenario=='missing-name':del item['Name']
                if scenario=='bad-name':item['Name']='not a valid name'
                if scenario=='denied':stubs['clouddirectory'].add_client_error('list_directories',service_error_code='AccessDeniedException',expected_params=args)
                elif scenario in ('paged','duplicate','conflict','name-change','repeat-token'):
                    stubs['clouddirectory'].add_response('list_directories',{'Directories':[] if scenario in ('paged','repeat-token') else [item],'NextToken':'next'},args)
                    second=copy.deepcopy(item)
                    if scenario=='conflict':second['CreationDateTime']+=datetime.timedelta(days=1)
                    if scenario=='name-change':second['Name']='RENAMED'
                    stubs['clouddirectory'].add_response('list_directories',{'Directories':[],'NextToken':'next'} if scenario=='repeat-token' else {'Directories':[second]},{**args,'NextToken':'next'})
                else:stubs['clouddirectory'].add_response('list_directories',{'Directories':[] if scenario=='empty' else [item]},args)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','empty','paged','duplicate') or (scenario in ('missing-name','bad-name','name-change') and c['content']=='identity')
    try:
        try:r=m['collect'](c,Session())
        except Exception:
            if successful:raise
        else:
            assert successful,scenario+' should fail';assert r['directoryCount']==(0 if scenario=='empty' else len(c['states']));assert sum(r['stateCounts'].values())==r['directoryCount']
            assert r['duplicateRowsIgnored']==(len(c['states']) if scenario in ('duplicate','name-change') else 0)
            assert not r['completeEstateOrDataBackupProven'] and not r['migrationOrPriceProven']
            if c['content']=='identity':assert 'SENSITIVE_NAME' not in json.dumps(r) and all('name' not in row for row in r['directories'])
            reports.append(r)
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    for scenario in ('valid','empty','paged','duplicate'):run(c,scenario)
for scenario in ('bad-region','bad-account','bad-approval','not-existing','no-states','bad-state','bad-content','names-not-approved','owner','partition','foreign-account','foreign-region','foreign-partition','bad-arn','wrong-state','missing-created','denied','conflict','repeat-token','missing-name','bad-name','name-change'):run(variants[0],scenario)
for scenario in ('missing-name','bad-name','name-change'):run(variants[4],scenario)
for index,r in enumerate(reports):
    path=root/('report-'+str(index));m['write_report'](r,path);assert json.loads((path/'DIRECTORIES.json').read_text())==r
    rows=list(csv.DictReader((path/'DIRECTORIES.csv').open()));assert len(rows)==r['directoryCount'];assert all(row['account']==r['account'] and row['retrievedAt']==r['retrievedAt'] for row in rows)
    md=(path/'DIRECTORIES.md').read_text();assert '\n| directoryArn |' in md
    if r['content']=='identity':assert 'SENSITIVE_NAME' not in (path/'DIRECTORIES.json').read_text()+(path/'DIRECTORIES.csv').read_text()+md
    try:m['write_report'](r,path)
    except FileExistsError:pass
    else:raise AssertionError('Overwrite allowed')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'reportSets':len(reports),'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
