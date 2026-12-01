/** Real SDK models with dummy credentials and Stubber only; no AWS operations. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SUSTAINABILITY_SERVICE as b} from '../src/cloud/aws-sustainability-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'sustainability-sdk-')),variants=[];
for(const method of ['both','lbm','mbm'])for(const group of ['none','service','region','service-region']){
 const r=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',start:'2025-01',end:'2025-04',method,group,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'SUSTAINABILITY-REPORT.py'),r.files['SUSTAINABILITY-REPORT.py']);variants.push(JSON.parse(r.files['SUSTAINABILITY-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,csv,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'SUSTAINABILITY-REPORT.py'));count=0;reports=[]
session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False);clients={n:session.client(n,config=cfg) for n in ('sts','sustainability')}
assert clients['sustainability'].meta.endpoint_url=='https://sustainability.us-east-1.amazonaws.com'
class Session:
    def client(self,name,config):
        assert config.region_name=='us-east-1' and config.use_fips_endpoint is False
        return clients[name]
def run(original,scenario):
    global count
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in clients.items()};early=scenario in ('bad-region','bad-approval','bad-period','bad-method','bad-group')
    if scenario=='bad-region':c['region']='us-gov-west-1'
    if scenario=='bad-approval':c['approved']=False
    if scenario=='bad-period':c['end']=c['start']
    if scenario=='bad-method':c['method']='sum'
    if scenario=='bad-group':c['group']='org'
    if not early:
        stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Reader/test','UserId':'MODELTEST'},{})
        if scenario not in ('owner','partition'):
            start=m['month'](c['start']);end=m['month'](c['end']);groups=['USAGE_ACCOUNT_ID']+(['SERVICE'] if c['group'] in ('service','service-region') else [])+(['REGION'] if c['group'] in ('region','service-region') else [])
            metrics=[name for key,name in [('lbm','TOTAL_LBM_CARBON_EMISSIONS'),('mbm','TOTAL_MBM_CARBON_EMISSIONS')] if c['method'] in ('both',key)]
            args={'TimePeriod':{'Start':start,'End':end},'GroupBy':groups,'FilterBy':{'Dimensions':{'USAGE_ACCOUNT_ID':[c['account']]}},'EmissionsTypes':metrics,'Granularity':'MONTHLY','MaxResults':1000}
            item={'TimePeriod':{'Start':start,'End':m['month']('2025-02')},'DimensionsValues':{k:({'USAGE_ACCOUNT_ID':c['account'],'SERVICE':'AmazonEC2','REGION':'us-west-2'})[k] for k in groups},'ModelVersion':'v3.0.0','EmissionsValues':{k:{'Value':2.5 if 'LBM' in k else 1.5,'Unit':'MTCO2e'} for k in metrics}}
            if scenario=='foreign-account':item['DimensionsValues']['USAGE_ACCOUNT_ID']='000000000000'
            if scenario=='missing-group':del item['DimensionsValues']['USAGE_ACCOUNT_ID']
            if scenario=='extra-group':item['DimensionsValues']['UNREQUESTED']='x'
            if scenario=='bad-unit':item['EmissionsValues'][metrics[0]]['Unit']='kg'
            if scenario=='negative':item['EmissionsValues'][metrics[0]]['Value']=-1
            if scenario=='nan':item['EmissionsValues'][metrics[0]]['Value']=float('nan')
            if scenario=='missing-method':del item['EmissionsValues'][metrics[0]]
            if scenario=='extra-method':item['EmissionsValues']['UNREQUESTED']={'Value':0,'Unit':'MTCO2e'}
            if scenario=='missing-version':item['ModelVersion']=''
            if scenario=='outside-period':item['TimePeriod']['Start']=m['month']('2024-12')
            if scenario=='partial-month':item['TimePeriod']['Start']=start+datetime.timedelta(days=1)
            if scenario=='multi-month':item['TimePeriod']['End']=m['month']('2025-03')
            if scenario=='denied':stubs['sustainability'].add_client_error('get_estimated_carbon_emissions',service_error_code='AccessDeniedException',expected_params=args)
            elif scenario in ('paged','duplicate','conflict','model-change','repeat-token'):
                stubs['sustainability'].add_response('get_estimated_carbon_emissions',{'Results':[] if scenario in ('paged','repeat-token') else [item],'NextToken':'next'},args)
                second=copy.deepcopy(item)
                if scenario=='conflict':second['EmissionsValues'][metrics[0]]['Value']=7
                if scenario=='model-change':second['ModelVersion']='v4.0.0'
                stubs['sustainability'].add_response('get_estimated_carbon_emissions',{'Results':[],'NextToken':'next'} if scenario=='repeat-token' else {'Results':[second]},{**args,'NextToken':'next'})
            else:stubs['sustainability'].add_response('get_estimated_carbon_emissions',{'Results':[] if scenario=='empty' else [item]},args)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','empty','paged','duplicate')
    try:
        try:r=m['collect'](c,Session())
        except Exception:
            if successful:raise
        else:
            assert successful,scenario+' should fail'
            assert r['rowCount']==(0 if scenario=='empty' else 1)
            assert r['duplicateRowsIgnored']==(1 if scenario=='duplicate' else 0)
            assert not r['migrationSavingsOrPriceProven'] and not r['completeCoverageOrZeroForMissingPeriodsProven']
            if r['results']:assert r['results'][0]['emissions'][metrics[0]]['Value']==2.5 if 'LBM' in metrics[0] else r['results'][0]['emissions'][metrics[0]]['Value']==1.5
            reports.append(r)
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    for scenario in ('valid','empty','paged','duplicate'):run(c,scenario)
for scenario in ('bad-region','bad-approval','bad-period','bad-method','bad-group','owner','partition','foreign-account','missing-group','extra-group','bad-unit','negative','nan','missing-method','extra-method','missing-version','outside-period','partial-month','multi-month','denied','conflict','model-change','repeat-token'):run(variants[0],scenario)
for index,r in enumerate(reports):
    path=root/('report-'+str(index));m['write_report'](r,path);stored=json.loads((path/'SUSTAINABILITY-REPORT.json').read_text());assert stored==r
    rows=list(csv.DictReader((path/'CARBON-ESTIMATES.csv').open()));assert len(rows)==sum(len(x['emissions']) for x in r['results'])
    assert all(row['account']==r['account'] and row['unit']=='MTCO2e' and row['retrievedAt']==r['retrievedAt'] for row in rows)
    assert '\n| Start |' in (path/'SUSTAINABILITY-REPORT.md').read_text()
    try:m['write_report'](r,path)
    except FileExistsError:pass
    else:raise AssertionError('Overwrite allowed')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'reportSets':len(reports),'work':str(root)}))
`);
const python=process.env.PYTHON??'python';const run=spawnSync(python,[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
