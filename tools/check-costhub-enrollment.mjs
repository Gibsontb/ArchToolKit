/** Actual SDK models + Stubber. Explicit dummy credentials, no AWS calls or live enrollment. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COSTHUB_ENROLLMENT_SERVICE as b} from '../src/cloud/aws-costhub-enrollment-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'costhub-enrollment-sdk-')),variants=[];
for(const scope of ['standalone','member','management-account','organization'])for(const role of ['existing','service-managed']){
 const result=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',scope,role,organization:'o-abcdefghij',approved:'true',organization_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'ENROLL.py'),result.files['ENROLL.py']);variants.push(JSON.parse(result.files['ENROLLMENT-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());module=runpy.run_path(str(root/'ENROLL.py'));execute=module['execute'];digest=module['digest'];SERVICE=module['SERVICE'];ROLE=module['ROLE'];count=0
session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False)
clients={n:session.client(n,config=cfg) for n in ('sts','organizations','iam','cost-optimization-hub')}
for n in ('sts','organizations','cost-optimization-hub'):assert clients[n].meta.endpoint_url=='https://'+n+'.us-east-1.amazonaws.com'
assert clients['iam'].meta.endpoint_url=='https://iam.amazonaws.com'
class Session:
 def client(self,name,config):
  assert config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries['max_attempts']==0
  return clients[name]
def run(original,scenario):
 global count
 c=copy.deepcopy(original);whole=c['scope']=='organization';management=c['scope'] in ('organization','management-account');org=c['organization'];owner=c['account'];member='210987654321'
 stubs={n:Stubber(client) for n,client in clients.items()};action='apply' if scenario.startswith('apply') else 'capture' if scenario=='capture' else 'verify' if scenario.startswith('verify') else 'plan';confirm=owner
 if scenario=='apply-confirm':confirm='000000000000'
 if scenario=='bad-region':c['region']='us-gov-west-1'
 if scenario=='bad-approval':c['approved']=False
 if scenario=='bad-org-approval':c['organizationApproved']=False
 trust={'Version':'2012-10-17','Statement':[{'Effect':'Allow','Principal':{'Service':SERVICE},'Action':'sts:AssumeRole'}]}
 path='/aws-service-role/'+SERVICE+'/'
 role={'Path':path,'RoleName':ROLE,'RoleId':'AROA1234567890EXAMPLE','Arn':'arn:aws:iam::'+owner+':role'+path+ROLE,'CreateDate':datetime.datetime(2026,1,1,tzinfo=datetime.timezone.utc),'AssumeRolePolicyDocument':trust}
 if scenario=='role-trust':role['AssumeRolePolicyDocument']={**trust,'Statement':[{'Effect':'Allow','Principal':{'AWS':'*'},'Action':'sts:AssumeRole'}]}
 if scenario=='role-arn':role['Arn']=role['Arn'].replace(owner,'000000000000')
 def add_state(after=False,already=False):
  active=after or already
  if c['scope']=='standalone':
   if scenario=='standalone-in-org':stubs['organizations'].add_response('describe_organization',{'Organization':{'Id':'o-abcdefghij','MasterAccountId':member,'FeatureSet':'ALL'}},{})
   elif scenario=='org-denied':stubs['organizations'].add_client_error('describe_organization',service_error_code='AccessDeniedException',expected_params={})
   else:stubs['organizations'].add_client_error('describe_organization',service_error_code='AWSOrganizationsNotInUseException',expected_params={})
   if scenario in ('standalone-in-org','org-denied'):return None
  else:
   master=owner if management else '999999999999'
   if scenario=='wrong-account-role':master='999999999999' if management else owner
   stubs['organizations'].add_response('describe_organization',{'Organization':{'Id':'o-0000000000' if scenario=='wrong-org' else org,'MasterAccountId':master,'FeatureSet':'CONSOLIDATED_BILLING' if scenario=='org-features' else 'ALL'}},{})
   if scenario in ('wrong-org','wrong-account-role','org-features'):return None
  trusted=active and whole
  if scenario=='management-existing-integration':trusted=True
  if scenario=='verify-no-trusted':trusted=False
  if management:stubs['organizations'].add_response('list_aws_service_access_for_organization',{'EnabledServicePrincipals':[{'ServicePrincipal':SERVICE}] if trusted else []},{'MaxResults':100})
  accounts={owner:'ACTIVE'}
  if whole:
   accounts[member]='ACTIVE'
   stubs['organizations'].add_response('list_accounts',{'Accounts':[{'Id':a,'State':s} for a,s in accounts.items()]},{'MaxResults':20})
  present=c['role']=='existing' or active
  if scenario in ('role-missing','verify-role-missing','apply-role-repair') and not after:present=False
  if present:stubs['iam'].add_response('get_role',{'Role':{**role,'AssumeRolePolicyDocument':json.dumps(role['AssumeRolePolicyDocument'])}},{'RoleName':ROLE})
  else:stubs['iam'].add_client_error('get_role',service_error_code='NoSuchEntity',expected_params={'RoleName':ROLE})
  if scenario in ('role-trust','role-arn'):return None
  enrollments={a:'Active' if active else 'Inactive' for a in accounts}
  if scenario=='verify-member-inactive':enrollments[member]='Inactive'
  flag=active and whole
  if scenario=='verify-missing-flag':flag=None
  if scenario=='verify-false-flag':flag=False
  args={'maxResults':100,'includeOrganizationInfo':whole,**({} if whole else {'accountId':owner})}
  items=[{'accountId':a,'status':s} for a,s in enrollments.items()]
  if scenario=='unexpected-enrollment':items=[{'accountId':'000000000000','status':'Active'}]
  if scenario=='enrollment-denied':stubs['cost-optimization-hub'].add_client_error('list_enrollment_statuses',service_error_code='AccessDeniedException',expected_params=args);return None
  if scenario=='repeat-token':
   stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'repeat'},args)
   stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'repeat'},{**args,'nextToken':'repeat'});return None
  if scenario=='paged':
   stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':[],'nextToken':'second'},args);args={**args,'nextToken':'second'}
  stubs['cost-optimization-hub'].add_response('list_enrollment_statuses',{'items':items,**({'includeMemberAccounts':flag} if flag is not None else {})},args)
  return {'organization':org,'managementAccount':owner if management else '999999999999' if org else None,'accountStates':dict(sorted(accounts.items())),'enrollment':dict(sorted(enrollments.items())),'includeMemberAccounts':flag,'trustedAccess':trusted if management else None,'rolePresent':present,'roleTrustSha256':digest(trust) if present else None}
 early=scenario in ('apply-confirm','bad-region','bad-approval','bad-org-approval')
 baseline=None
 if not early:
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else owner,'Arn':'arn:aws:sts::'+owner+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario!='owner':
   already=scenario.startswith('verify') or scenario in ('apply-nochange','apply-role-repair')
   before=add_state(already=already);baseline={'configSha256':digest(c),'state':before}
   if scenario=='apply-stale':baseline['state']={'changed':True}
   if scenario=='apply-foreign':baseline['configSha256']='foreign'
   if scenario in ('apply','apply-role-repair'):
    stubs['cost-optimization-hub'].add_response('update_enrollment_status',{'status':'Active'},{'status':'Active','includeMemberAccounts':whole});add_state(after=True)
   elif scenario=='apply-write-denied':stubs['cost-optimization-hub'].add_client_error('update_enrollment_status',service_error_code='AccessDeniedException',expected_params={'status':'Active','includeMemberAccounts':whole})
 for stub in stubs.values():stub.activate()
 passing=scenario in ('plan','capture','verify','verify-missing-flag','paged','apply','apply-nochange','apply-role-repair')
 try:
  result=execute(c,action,baseline,confirm,Session());assert passing,scenario+' unexpectedly passed'
  if action=='capture':assert result==baseline
  else:
   assert result['effectiveIamOrRecommendationCoverageProven'] is False
   assert result['currentScopeVerified']==(action in ('apply','verify'))
   if scenario=='verify-missing-flag':assert result['futureMemberEnrollmentSettingProven'] is False
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
 count+=1
for c in variants:
 for scenario in ('plan','capture','verify','apply','apply-nochange','apply-confirm','apply-stale','apply-foreign','apply-write-denied','owner','enrollment-denied','repeat-token','unexpected-enrollment','bad-region','bad-approval'):run(c,scenario)
run(variants[1],'apply-role-repair')
for scenario in ('standalone-in-org','org-denied'):run(variants[1],scenario)
for scenario in ('wrong-org','wrong-account-role','org-features','verify-no-trusted','verify-member-inactive','verify-missing-flag','verify-false-flag','bad-org-approval','paged'):run(variants[-1],scenario)
run(variants[4],'management-existing-integration')
for scenario in ('role-trust','role-arn','role-missing'):run(variants[0],scenario)
run(variants[1],'verify-role-missing')
print(str(count)+' actual SDK scope/model/enrollment checks passed across '+str(len(variants))+' generated variants; no AWS calls')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Enrollment SDK '+work);console.log(work);
