/** Synthetic text and real SDK model validation only. Explicit dummy credentials/Stubber prevent AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COMPREHENDMEDICAL_SERVICE as b,MEDICAL_OPERATIONS} from '../src/cloud/aws-comprehendmedical-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'medical-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const operation of Object.keys(MEDICAL_OPERATIONS))for(const data of ['synthetic','health']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',operation,data,health_approved:'true',approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'ANALYZE.py'),r.files['ANALYZE.py']);variants.push(JSON.parse(r.files['MEDICAL-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'ANALYZE.py'));count=0;outputs=0;regional={}
for region in ('us-east-1','us-east-2','us-west-2'):
    session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);regional[region]={'sts':session.client('sts',config=Config(region_name=region,use_fips_endpoint=False)),'medical':session.client('comprehendmedical',config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}))}
    assert regional[region]['medical'].meta.endpoint_url=='https://comprehendmedical.'+region+'.amazonaws.com'
class Session:
    def client(self,name,config,**kwargs):
        assert config.region_name in regional and config.use_fips_endpoint is False
        assert kwargs=={'endpoint_url':'https://'+name+'.'+config.region_name+'.amazonaws.com'}
        if name=='comprehendmedical':assert config.retries=={'total_max_attempts':1,'mode':'standard'}
        return regional[config.region_name]['sts' if name=='sts' else 'medical']
def run(original,scenario,analysis=False):
    global count,outputs
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};text='Synthetic text with fever.';confirmation=c['account'];path=root/('result-'+str(count))
    early=scenario in ('bad-region','bad-account','bad-approval','bad-operation','bad-data','health-not-approved','blank','nul','too-long','too-many-bytes','confirmation','existing-output')
    if scenario=='bad-region':c['region']='us-gov-west-1'
    if scenario=='bad-account':c['account']='123'
    if scenario=='bad-approval':c['approved']=False
    if scenario=='bad-operation':c['operation']='other'
    if scenario=='bad-data':c['data']='other'
    if scenario=='health-not-approved':c['data']='health';c['healthApproved']=False
    if scenario=='blank':text='  '
    if scenario=='nul':text='bad\x00text'
    if scenario=='too-long':text='x'*(m['OPERATIONS'][c['operation']][1]+1)
    if scenario=='too-many-bytes':text='é'*10000
    if scenario=='confirmation':confirmation='000000000000'
    if scenario=='existing-output':path.mkdir();(path/'keep.txt').write_text('keep')
    if not early:
        if scenario=='denied-identity':stubs['sts'].add_client_error('get_caller_identity',service_error_code='AccessDenied',expected_params={})
        else:
            stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Caller/test','UserId':'MODELTEST'},{})
            if analysis and scenario not in ('owner','partition'):
                method=m['OPERATIONS'][c['operation']][0];args={'Text':text};response={'Entities':[{'Id':1,'BeginOffset':20,'EndOffset':25,'Text':'fever','Score':0.9}],'ModelVersion':'test-1.0'}
                concepts={'icd10cm':'ICD10CMConcepts','rxnorm':'RxNormConcepts','snomedct':'SNOMEDCTConcepts'}.get(c['operation'])
                if concepts:response['Entities'][0][concepts]=[{'Code':'SYNTHETIC_CODE','Description':'synthetic test candidate','Score':0.8}]
                if scenario=='denied-analysis':stubs['medical'].add_client_error(method,service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=args)
                else:
                    if scenario=='empty':response['Entities']=[]
                    if scenario=='repeated-mentions':response['Entities'].append({**response['Entities'][0],'Id':2})
                    if scenario=='partial':response['PaginationToken']='unsupported-token'
                    if scenario=='blank-model':response['ModelVersion']=' '
                    if scenario=='bad-score':response['Entities'][0]['Score']=1.5
                    if scenario=='nan-score':response['Entities'][0]['Score']=float('nan')
                    stubs['medical'].add_response(method,response,args)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','empty','repeated-mentions')
    try:
        try:r=m['analyze'](c,text,confirmation,path,Session()) if analysis else m['check'](c,Session())
        except Exception as error:
            if successful:raise
            if scenario=='denied-analysis':assert 'SENSITIVE_SERVICE_ECHO' not in str(error) and error.__suppress_context__
            assert not (path/'RESULTS.json').exists(),scenario+' wrote a successful result'
            if early and scenario!='existing-output':assert not path.exists()
        else:
            assert successful,scenario+' should fail'
            if analysis:
                assert r['analysisPerformed'] and not r['clinicalAccuracyOrDeidentificationProven'] and not r['authorizationOrPriceProven'];assert r['entityCount']==(0 if scenario=='empty' else 2 if scenario=='repeated-mentions' else 1)
                report=json.loads((path/'RESULTS.json').read_text());assert report['metadata']==r and report['response']['ModelVersion']=='test-1.0'
                assert text not in (path/'RESULTS.json').read_text() and 'fever' not in (path/'SUMMARY.md').read_text()
                if r['entityCount']:assert report['response']['Entities'][0]['Text']=='fever'
                outputs+=1
            else:assert not r['analysisPerformed'] and not r['analysisAccessOrAuthorizationProven'] and not path.exists()
        if scenario=='existing-output':assert (path/'keep.txt').read_text()=='keep'
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    run(c,'valid');run(c,'valid',True);run(c,'empty',True)
for scenario in ('bad-region','bad-account','bad-approval','bad-operation','bad-data','health-not-approved','owner','partition','denied-identity'):run(variants[0],scenario)
for scenario in ('blank','nul','too-long','too-many-bytes','confirmation','existing-output','owner','partition','denied-identity','denied-analysis','partial','blank-model','bad-score','nan-score','repeated-mentions'):run(variants[0],scenario,True)
for operation in ('icd10cm','rxnorm','snomedct'):run(next(c for c in variants if c['operation']==operation),'too-long',True)
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'resultSets':outputs,'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
