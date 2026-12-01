/** Actual SDK Stubber checks only; no AWS calls or live delegated administration. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COSTHUB_DELEGATE_SERVICE as b} from '../src/cloud/aws-costhub-delegate-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'costhub-delegate-sdk-'));
const result=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',organization:'o-abcdefghij',delegate:'210987654321',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
writeFileSync(join(work,'DELEGATE.py'),result.files['DELEGATE.py']);writeFileSync(join(work,'CONFIG.json'),result.files['DELEGATE-CONFIG.json']);
writeFileSync(join(work,'test.py'),String.raw`import copy,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;original=json.loads((root/'CONFIG.json').read_text());module=runpy.run_path(str(root/'DELEGATE.py'));execute=module['execute'];digest=module['digest'];SERVICE=module['SERVICE']
session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False)
clients={n:session.client(n,config=cfg) for n in ('sts','organizations','cost-optimization-hub')}
for n,client in clients.items():assert client.meta.endpoint_url=='https://'+n+'.us-east-1.amazonaws.com'
class Session:
 def client(self,name,config):
  assert config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries['max_attempts']==0
  return clients[name]
scenarios=['plan','capture','verify','legacy-status','apply','apply-nochange','apply-confirm','apply-stale','apply-foreign','apply-denied','apply-not-visible','owner','organization','management','features','target-foreign','target-inactive','trusted-disabled','owner-inactive','member-inactive','enrollment-denied','other-delegate','delegate-inactive','duplicate-delegate','repeat-token','paged','bad-region','bad-approval','bad-target']
for scenario in scenarios:
 c=copy.deepcopy(original);owner=c['account'];target=c['delegate'];organization=c['organization'];arn='arn:aws:organizations::'+owner+':account/'+organization+'/'+target
 action='apply' if scenario.startswith('apply') else 'capture' if scenario=='capture' else 'verify' if scenario in ('verify','legacy-status') else 'plan';confirm=owner
 if scenario=='apply-confirm':confirm='000000000000'
 if scenario=='bad-region':c['region']='us-gov-west-1'
 if scenario=='bad-approval':c['approved']=False
 if scenario=='bad-target':c['delegate']=owner
 stubs={n:Stubber(client) for n,client in clients.items()}
 def add_state(registered=False):
  stubs['organizations'].add_response('describe_organization',{'Organization':{'Id':'o-0000000000' if scenario=='organization' else organization,'MasterAccountId':'000000000000' if scenario=='management' else owner,'FeatureSet':'CONSOLIDATED_BILLING' if scenario=='features' else 'ALL'}},{})
  if scenario in ('organization','management','features'):return None
  account={'Id':target,'Arn':arn.replace(owner,'000000000000') if scenario=='target-foreign' else arn,'Name':'PrivateName','Email':'private@example.com',('Status' if scenario=='legacy-status' else 'State'):'SUSPENDED' if scenario=='target-inactive' else 'ACTIVE'}
  stubs['organizations'].add_response('describe_account',{'Account':account},{'AccountId':target})
  if scenario in ('target-foreign','target-inactive'):return None
  stubs['organizations'].add_response('list_aws_service_access_for_organization',{'EnabledServicePrincipals':[] if scenario=='trusted-disabled' else [{'ServicePrincipal':SERVICE}]},{'MaxResults':100})
  if scenario=='trusted-disabled':return None
  for account_id in (owner,target):
   args={'accountId':account_id,'includeOrganizationInfo':False,'maxResults':100}
   if scenario=='enrollment-denied':stubs['cost-optimization-hub'].add_client_error('list_enrollment_statuses',service_error_code='AccessDeniedException',expected_params=args);return None
   active=not(scenario=='owner-inactive' and account_id==owner or scenario=='member-inactive' and account_id==target)
   stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[{'accountId':account_id,'status':'Active' if active else 'Inactive'}]},args)
   if not active:return None
  admin={**account,'Arn':arn,('Status' if scenario=='legacy-status' else 'State'):'SUSPENDED' if scenario=='delegate-inactive' else 'ACTIVE'}
  if scenario=='other-delegate':admin['Id']='999999999999'
  admins=[admin] if registered or scenario in ('other-delegate','delegate-inactive','duplicate-delegate') else []
  if scenario=='duplicate-delegate':admins=admins*2
  args={'ServicePrincipal':SERVICE,'MaxResults':20}
  if scenario in ('repeat-token','paged'):
   stubs['organizations'].add_response('list_delegated_administrators',{'DelegatedAdministrators':[],'NextToken':'second'},args)
   stubs['organizations'].add_response('list_delegated_administrators',{'DelegatedAdministrators':admins,**({'NextToken':'second'} if scenario=='repeat-token' else {})},{**args,'NextToken':'second'})
  else:stubs['organizations'].add_response('list_delegated_administrators',{'DelegatedAdministrators':admins},args)
  return {'organization':organization,'managementAccount':owner,'target':{'id':target,'arn':arn,'state':'ACTIVE'},'trustedAccess':True,'enrollment':{owner:'Active',target:'Active'},'administrators':[target] if registered else []}
 baseline=None
 if scenario not in ('apply-confirm','bad-region','bad-approval','bad-target'):
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else owner,'Arn':'arn:aws:sts::'+owner+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario!='owner':
   before=add_state(registered=scenario in ('verify','legacy-status','apply-nochange'));baseline={'configSha256':digest(c),'state':before}
   if scenario=='apply-stale':baseline['state']={'changed':True}
   if scenario=='apply-foreign':baseline['configSha256']='foreign'
   if scenario in ('apply','apply-not-visible'):
    stubs['organizations'].add_response('register_delegated_administrator',{}, {'AccountId':target,'ServicePrincipal':SERVICE});add_state(registered=scenario!='apply-not-visible')
   elif scenario=='apply-denied':stubs['organizations'].add_client_error('register_delegated_administrator',service_error_code='AccessDeniedException',expected_params={'AccountId':target,'ServicePrincipal':SERVICE})
 for stub in stubs.values():stub.activate()
 passing=scenario in ('plan','capture','verify','legacy-status','apply','apply-nochange','paged')
 try:
  answer=execute(c,action,baseline,confirm,Session());assert passing,scenario+' unexpectedly passed'
  assert 'private@example.com' not in json.dumps(answer) and 'PrivateName' not in json.dumps(answer)
  if action=='capture':assert answer==baseline
  else:assert answer['effectiveIamOrDataVisibilityProven'] is False and answer['registrationVerified']==(action in ('apply','verify'))
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
print(str(len(scenarios))+' real SDK model/scope/registration checks passed; no AWS calls')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Delegate SDK '+work);console.log(work);
