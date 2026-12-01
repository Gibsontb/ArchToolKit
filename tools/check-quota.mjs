/** SDK doubles only; never requests quotas, contacts support, reserves or launches capacity. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_QUOTA_SERVICE as blueprint,EC2_QUOTA_PROFILES} from '../src/cloud/aws-quota-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'quota-inspect-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const profile of Object.keys(EC2_QUOTA_PROFILES)){
 const result=blueprint.build({...defaultValues(blueprint),aws_region,profile,account:'123456789012',desired:'256',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['QUOTA-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());original=variants[0]
class ClientError(Exception):
 def __init__(self,code):self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is False and kw['region_name']==c['region']
class Session:
 def client(self,name,**kw):assert name in ('sts','service-quotas');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def get_aws_default_service_quota(self,**kw):assert kw=={'ServiceCode':c['service'],'QuotaCode':c['code']};return {'Quota':default}
 def get_service_quota(self,**kw):
  assert kw=={'ServiceCode':c['service'],'QuotaCode':c['code']}
  if scenario in ('no-applied','default-sufficient','default-applied'):raise ClientError('NoSuchResourceException')
  if scenario=='quota-denied':raise ClientError('AccessDeniedException')
  return {'Quota':current}
 def list_requested_service_quota_change_history_by_quota(self,**kw):
  assert kw['ServiceCode']==c['service'] and kw['QuotaCode']==c['code'] and kw['MaxResults']==100
  if scenario=='history-denied':raise ClientError('AccessDeniedException')
  if scenario=='history-token':return {'RequestedQuotas':[],'NextToken':'repeat'}
  if scenario in ('history-pages','pending-later'):return {'RequestedQuotas':requests if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  return {'RequestedQuotas':requests}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config);sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=ClientError)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
def baseline():
 global owner,caller,default,current,requests
 owner=c['account'];caller='arn:aws:sts::'+owner+':assumed-role/Inspector/session'
 default={'ServiceCode':c['service'],'QuotaCode':c['code'],'GlobalQuota':False,'Adjustable':True,'QuotaArn':'arn:aws:servicequotas:'+c['region']+'::ec2/'+c['code'],'Value':5}
 current={**default,'QuotaArn':'arn:aws:servicequotas:'+c['region']+':'+owner+':ec2/'+c['code'],'Value':32};requests=[]
cases=['preflight','applied','not-applied','already-sufficient','no-applied','default-sufficient','default-applied','owner','partition','quota-denied','history-denied','history-token','history-pages','pending','pending-later','case-opened','approved-not-applied','approved-applied','denied-history','closed-history','unknown-status','history-code','history-value','default-code','default-global','default-adjustable','default-arn','default-value','current-code','current-global','current-adjustable','current-arn','current-value','current-nan','bad-region','bad-code','bad-desired','bad-service']
passing=('preflight','applied','already-sufficient','no-applied','default-sufficient','default-applied','history-pages','approved-applied','denied-history','closed-history')
for scenario in cases:
 c=copy.deepcopy(original);baseline();applied=scenario in ('applied','not-applied','default-applied','approved-applied')
 if scenario in ('applied','already-sufficient','approved-applied'):current['Value']=256
 if scenario in ('default-sufficient','default-applied'):c['desired']=5
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller=caller.replace('arn:aws:','arn:aws-cn:')
 if scenario in ('pending','pending-later','case-opened','approved-not-applied','approved-applied','denied-history','closed-history','unknown-status','history-code','history-value'):
  status={'case-opened':'CASE_OPENED','approved-not-applied':'APPROVED','approved-applied':'APPROVED','denied-history':'DENIED','closed-history':'CASE_CLOSED','unknown-status':'NEW_UNKNOWN'}.get(scenario,'PENDING')
  requests=[{'ServiceCode':c['service'],'QuotaCode':c['code'],'Status':status,'DesiredValue':256}]
 if scenario=='history-code':requests[0]['QuotaCode']='wrong'
 if scenario=='history-value':requests[0]['DesiredValue']=float('inf')
 for prefix,item in [('default',default),('current',current)]:
  for suffix,key,value in [('code','QuotaCode','wrong'),('global','GlobalQuota',True),('adjustable','Adjustable',False),('arn','QuotaArn','arn:aws:servicequotas:us-west-2:000000000000:ec2/wrong'),('value','Value',-1)]:
   if scenario==prefix+'-'+suffix:item[key]=value
 if scenario=='current-nan':current['Value']=float('nan')
 for suffix,key,value in [('region','region','us-gov-west-1'),('code','code','L-WRONG'),('desired','desired',1.5),('service','service','vpc')]:
  if scenario=='bad-'+suffix:c[key]=value
 try:
  answer=inspect(c,applied,Session());assert scenario in passing,scenario+' unexpectedly passed';assert answer['instanceCapacityOrWorkloadReadinessProven'] is False
  if scenario=='no-applied':assert answer['actualValueSource']=='aws-default-no-applied-value'
 except (ValueError,ClientError):assert scenario not in passing,scenario+' unexpectedly failed'
for c in variants:
 scenario='applied';baseline();current['Value']=c['desired'];assert inspect(c,True,Session())['actualQuotaValue']==256
print(str(len(cases))+' SDK cases and'+str(len(variants))+' generated regional/purchasing/family variants passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
