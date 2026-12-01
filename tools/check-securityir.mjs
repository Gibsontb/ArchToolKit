/** Actual SDK shapes, local reports, explicit dummy credentials and Stubber. No AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SECURITYIR_SERVICE as b} from '../src/cloud/aws-securityir-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'securityir-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'MEMBERSHIPS.py'),r.files['MEMBERSHIPS.py']);variants.push(JSON.parse(r.files['SECURITYIR-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,csv,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'MEMBERSHIPS.py'));count=0;reports=[];regional={}
for c in variants:
    region=c['region'];session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False);regional[region]={n:session.client(n,config=cfg,**({'endpoint_url':'https://security-ir.'+region+'.api.aws'} if n=='security-ir' else {})) for n in ('sts','security-ir')}
    assert regional[region]['security-ir'].meta.endpoint_url=='https://security-ir.'+region+'.api.aws'
class Session:
    def client(self,name,config,**kwargs):
        assert config.region_name in regional and config.use_fips_endpoint is False
        assert kwargs==({'endpoint_url':'https://security-ir.'+config.region_name+'.api.aws'} if name=='security-ir' else {})
        assert regional[config.region_name][name].meta.region_name==config.region_name
        return regional[config.region_name][name]
def run(original,scenario):
    global count
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};early=scenario in ('bad-region','bad-account','bad-approval')
    if scenario=='bad-region':c['region']='us-west-1'
    if scenario=='bad-account':c['account']='123'
    if scenario=='bad-approval':c['approved']=False
    if not early:
        stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Reader/test','UserId':'MODELTEST'},{})
        if scenario not in ('owner','partition'):
            args={'maxResults':25};owner='210987654321' if scenario=='other-owner' else c['account'];home='eu-west-1' if scenario=='other-home' else c['region'];identifier='m-abcdefghij'
            item={'accountId':owner,'region':home,'membershipId':identifier,'membershipArn':'arn:aws:security-ir:'+home+':'+owner+':membership/'+identifier,'membershipStatus':'Cancelled' if scenario=='cancelled' else 'Terminated' if scenario=='terminated' else 'Active'}
            if scenario=='bad-arn':item['membershipArn']=item['membershipArn'].replace(owner,'000000000000')
            if scenario=='bad-partition':item['membershipArn']=item['membershipArn'].replace('arn:aws:','arn:aws-us-gov:')
            if scenario=='bad-home':item['region']='other'
            if scenario=='bad-id':item['membershipId']='m-INVALID123'
            if scenario=='bad-status':item['membershipStatus']='Pending'
            if scenario=='missing-owner':del item['accountId']
            if scenario in ('denied','not-active'):stubs['security-ir'].add_client_error('list_memberships',service_error_code='AccessDeniedException' if scenario=='denied' else 'SecurityIncidentResponseNotActiveException',expected_params=args)
            elif scenario in ('paged','duplicate','conflict','repeat-token'):
                stubs['security-ir'].add_response('list_memberships',{'items':[] if scenario in ('paged','repeat-token') else [item],'nextToken':'next'},args)
                second=copy.deepcopy(item)
                if scenario=='conflict':second['membershipStatus']='Cancelled'
                stubs['security-ir'].add_response('list_memberships',{'items':[],'nextToken':'next'} if scenario=='repeat-token' else {'items':[second]},{**args,'nextToken':'next'})
            else:stubs['security-ir'].add_response('list_memberships',{'items':[] if scenario=='empty' else [item],**({'nextToken':''} if scenario=='empty-token' else {})},args)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','empty','paged','duplicate','other-owner','other-home','cancelled','terminated','empty-token')
    try:
        try:r=m['collect'](c,Session())
        except Exception:
            if successful:raise
        else:
            assert successful,scenario+' should fail';assert r['membershipCount']==(0 if scenario=='empty' else 1);assert r['duplicateRowsIgnored']==(1 if scenario=='duplicate' else 0)
            assert not r['workloadCoverageOrResponseReadinessProven'] and not r['ownershipOrDelegationProven']
            if scenario=='other-owner':assert r['memberships'][0]['managingAccount']=='210987654321' and r['callingAccount']==c['account']
            if scenario=='other-home':assert r['memberships'][0]['homeRegion']=='eu-west-1' and r['controlRegion']==c['region']
            reports.append(r)
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    for scenario in ('valid','empty','paged','duplicate','other-owner','other-home','cancelled','terminated','empty-token'):run(c,scenario)
for scenario in ('bad-region','bad-account','bad-approval','owner','partition','bad-arn','bad-partition','bad-home','bad-id','bad-status','missing-owner','denied','not-active','conflict','repeat-token'):run(variants[0],scenario)
for index,r in enumerate(reports):
    path=root/('report-'+str(index));m['write_report'](r,path);assert json.loads((path/'MEMBERSHIPS.json').read_text())==r
    rows=list(csv.DictReader((path/'MEMBERSHIPS.csv').open()));assert len(rows)==r['membershipCount']
    assert all(row['callingAccount']==r['callingAccount'] and row['retrievedAt']==r['retrievedAt'] for row in rows)
    assert '\n| Membership ID |' in (path/'MEMBERSHIPS.md').read_text()
    try:m['write_report'](r,path)
    except FileExistsError:pass
    else:raise AssertionError('Overwrite allowed')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'reportSets':len(reports),'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
