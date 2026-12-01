/** Actual SDK models + Stubber, dummy credentials. No AWS network requests or real writes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COSTHUB_SERVICE as b} from '../src/cloud/aws-costhub-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'costhub-sdk-')),variants=[];
for(const mode of ['BeforeDiscounts','AfterDiscounts'])for(const visibility of ['None','All'])for(const term of ['highest','OneYear','ThreeYears'])for(const payment of ['highest','NoUpfront','PartialUpfront','AllUpfront']){
 const result=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',billing:'regular',mode,visibility,term,payment,approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'PREFERENCES.py'),result.files['PREFERENCES.py']);variants.push(JSON.parse(result.files['COSTHUB-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());module=runpy.run_path(str(root/'PREFERENCES.py'));execute=module['execute'];normalize=module['preferences']
session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False)
clients={name:session.client(name,config=cfg) for name in ('sts','cost-optimization-hub')}
assert clients['cost-optimization-hub'].meta.endpoint_url=='https://cost-optimization-hub.us-east-1.amazonaws.com'
assert clients['sts'].meta.endpoint_url=='https://sts.us-east-1.amazonaws.com'
class Session:
 def client(self,name,config):
  assert config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries['max_attempts']==0
  return clients[name]
count=0
def run(c,scenario):
 global count
 c=copy.deepcopy(c);desired=normalize(c['desired']);current={**desired,'memberAccountDiscountVisibility':'All' if desired['memberAccountDiscountVisibility']=='None' else 'None'}
 action={'capture':'capture','verify':'verify','verify-mismatch':'verify'}.get(scenario,'apply' if scenario.startswith('apply') else 'plan')
 if scenario in ('verify','apply-nochange'):current=copy.deepcopy(desired)
 baseline={'account':c['account'],'region':c['region'],'preferences':copy.deepcopy(current)};confirm=c['account'];stubs={name:Stubber(client) for name,client in clients.items()}
 early=scenario in ('apply-confirm','bad-config','bill-source-after')
 if scenario=='apply-confirm':confirm='000000000000'
 if scenario=='bad-config':c['region']='us-gov-west-1'
 if scenario=='bill-source-after':c['billing']='bill-source';c['desired']['savingsEstimationMode']='AfterDiscounts'
 if not early:
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario!='owner':
   args={'accountId':c['account'],'includeOrganizationInfo':False,'maxResults':100};items=[{'accountId':c['account'],'status':'Inactive' if scenario=='inactive' else 'Active'}]
   if scenario=='enrollment-denied':stubs['cost-optimization-hub'].add_client_error('list_enrollment_statuses',service_error_code='AccessDeniedException',expected_params=args)
   elif scenario=='repeat-token':
    stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'repeat'},args)
    stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'repeat'},{**args,'nextToken':'repeat'})
   else:
    if scenario=='paged':
     stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'second'},args);args={**args,'nextToken':'second'}
    if scenario=='enrollment-foreign':items[0]['accountId']='000000000000'
    if scenario=='enrollment-duplicate':items=items*2
    stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':items},args)
    if scenario not in ('inactive','enrollment-foreign','enrollment-duplicate'):
     if scenario=='preferences-denied':stubs['cost-optimization-hub'].add_client_error('get_preferences',service_error_code='AccessDeniedException',expected_params={})
     else:
      stubs['cost-optimization-hub'].add_response('get_preferences',current,{})
      if scenario=='apply-stale':baseline['preferences']['memberAccountDiscountVisibility']=desired['memberAccountDiscountVisibility']
      if scenario=='apply-foreign-baseline':baseline['account']='000000000000'
      if action=='apply' and scenario not in ('apply-stale','apply-foreign-baseline','apply-nochange'):
       if scenario=='apply-denied':stubs['cost-optimization-hub'].add_client_error('update_preferences',service_error_code='AccessDeniedException',expected_params=c['desired'])
       else:
        stubs['cost-optimization-hub'].add_response('update_preferences',current if scenario=='apply-response-mismatch' else desired,c['desired'])
        if scenario!='apply-response-mismatch':stubs['cost-optimization-hub'].add_response('get_preferences',current if scenario=='apply-read-mismatch' else desired,{})
 for stub in stubs.values():stub.activate()
 passing=scenario in ('plan','capture','verify','paged','apply','apply-nochange')
 try:
  result=execute(c,action,baseline,confirm,Session());assert passing,scenario+' unexpectedly passed'
  if action=='capture':assert result=={'account':c['account'],'region':c['region'],'preferences':current}
  else:
   assert result['billingAndOrganizationAuthorityProven'] is False and result['realizedSavingsOrRecommendationRefreshProven'] is False
   if action in ('apply','verify'):assert result['changeNeeded'] is False
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
 count+=1
scenarios=['plan','capture','verify','verify-mismatch','paged','apply','apply-nochange','apply-confirm','apply-stale','apply-foreign-baseline','apply-denied','apply-response-mismatch','apply-read-mismatch','owner','inactive','enrollment-foreign','enrollment-duplicate','enrollment-denied','preferences-denied','repeat-token','bad-config','bill-source-after']
for scenario in scenarios:run(variants[0],scenario)
for c in variants:
 for scenario in ('plan','apply','verify','apply-nochange'):run(c,scenario)
print(str(count)+' actual SDK model/endpoint/scope checks passed across '+str(len(variants))+' generated configurations; no AWS calls')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Cost Hub check '+work);console.log(work);
