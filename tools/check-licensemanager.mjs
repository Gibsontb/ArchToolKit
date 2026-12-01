/** Exported inspector SDK doubles only; no license, association or discovery writes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_LICENSEMANAGER_SERVICE as blueprint} from '../src/cloud/aws-licensemanager-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'licensemanager-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'approved-entitlement',count:'256',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const file of ['INSPECT.py','LICENSE-CONFIG.json'])writeFileSync(join(work,file),result.files[file]);
const variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const type of ['vCPU','Instance','Core','Socket'])for(const limit of ['soft','hard']){
 const generated=blueprint.build({...defaultValues(blueprint),aws_region,type,limit,account:'123456789012',name:'approved-entitlement',count:'256',approved:'true'});
 if(generated.findings.length)throw Error(JSON.stringify(generated.findings));variants.push(JSON.parse(generated.files['LICENSE-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'LICENSE-CONFIG.json').read_text())
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is True and kw['region_name']==c['region']
class Session:
 def client(self,name,**kw):assert name in ('sts','iam','license-manager');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def get_role(self,**kw):
  assert kw=={'RoleName':'AWSServiceRoleForAWSLicenseManagerRole'}
  if scenario=='role-denied':raise RuntimeError('AccessDenied')
  return {'Role':role}
 def list_license_configurations(self,**kw):
  assert kw['MaxResults']==100
  if scenario=='list-denied':raise RuntimeError('AccessDenied')
  if scenario=='list-token':return {'LicenseConfigurations':[],'NextToken':'repeat'}
  if scenario in ('list-pages','existing-later'):return {'LicenseConfigurations':entries if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  return {'LicenseConfigurations':entries}
 def get_license_configuration(self,**kw):assert kw=={'LicenseConfigurationArn':arn};return item
 def list_associations_for_license_configuration(self,**kw):
  assert kw['LicenseConfigurationArn']==arn and kw['MaxResults']==100
  if scenario=='association-denied':raise RuntimeError('AccessDenied')
  if scenario=='association-token':return {'LicenseConfigurationAssociations':[],'NextToken':'repeat'}
  if scenario in ('association-pages','association-later'):return {'LicenseConfigurationAssociations':associations if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  return {'LicenseConfigurationAssociations':associations}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
def baseline():
 global owner,caller,role,arn,item,entries,associations
 owner=c['account'];caller='arn:'+c['partition']+':sts::'+owner+':assumed-role/Inspector/session';arn=c['prefix']+'a'*32
 role={'Arn':c['roleArn'],'Path':'/aws-service-role/license-manager.amazonaws.com/','AssumeRolePolicyDocument':{'Statement':[{'Effect':'Allow','Action':'sts:AssumeRole','Principal':{'Service':'license-manager.amazonaws.com'}}]}}
 item={'LicenseConfigurationArn':arn,'OwnerAccountId':owner,'Name':c['name'],'Status':'ACTIVE','LicenseCountingType':c['type'],'LicenseCount':c['count'],'LicenseCountHardLimit':c['hard'],'LicenseRules':c['rules'][:],'ConsumedLicenses':0,'Tags':[{'Key':'Name','Value':c['name']}]}
 entries=[{'Name':c['name'],'LicenseConfigurationArn':arn}];associations=[]
cases=['preflight','existing','existing-later','post','list-pages','association-pages','owner','partition','role-arn','role-path','role-trust','role-action','role-denied','list-denied','list-token','missing','duplicate','listed-arn','OwnerAccountId','Name','Status','LicenseCountingType','LicenseCount','LicenseCountHardLimit','ConsumedLicenses','LicenseConfigurationArn','rules-missing','rules-extra','rules-duplicate','tags','tags-duplicate','discovery','product','association','association-later','association-token','association-denied','bad-region','bad-partition','bad-prefix','bad-role','bad-count','bad-type','bad-arn']
passing=('preflight','post','list-pages','association-pages')
for scenario in cases:
 c=copy.deepcopy(original);baseline();argument=arn
 if scenario=='preflight':entries=[];argument=None
 if scenario in ('existing','existing-later'):argument=None
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller=caller.replace('arn:aws:','arn:aws-cn:')
 if scenario in ('role-arn','role-path'):role[{'role-arn':'Arn','role-path':'Path'}[scenario]]='wrong'
 if scenario=='role-trust':role['AssumeRolePolicyDocument']['Statement'][0]['Principal']={'AWS':'*'}
 if scenario=='role-action':role['AssumeRolePolicyDocument']['Statement'][0]['Action']='*'
 if scenario=='missing':entries=[]
 if scenario=='duplicate':entries*=2
 if scenario=='listed-arn':entries[0]['LicenseConfigurationArn']='wrong'
 if scenario in ('OwnerAccountId','Name','Status','LicenseCountingType','LicenseConfigurationArn'):item[scenario]='wrong'
 if scenario in ('LicenseCount','ConsumedLicenses'):item[scenario]=1
 if scenario=='LicenseCountHardLimit':item[scenario]=True
 if scenario=='rules-missing':item['LicenseRules']=[]
 if scenario=='rules-extra':item['LicenseRules'].append('#unexpected=True')
 if scenario=='rules-duplicate':item['LicenseRules'].append(item['LicenseRules'][0])
 if scenario=='tags':item['Tags']=[]
 if scenario=='tags-duplicate':item['Tags']*=2
 if scenario=='discovery':item['AutomatedDiscoveryInformation']={'LastRunTime':'now'}
 if scenario=='product':item['ProductInformationList']=[{'ResourceType':'SSM_MANAGED'}]
 if scenario in ('association','association-later'):associations=[{'ResourceArn':'arn:aws:ec2:us-east-1:123456789012:image/ami-00000000000000000'}]
 for suffix,field,value in [('region','region','eu-west-1'),('partition','partition','aws-cn'),('prefix','prefix','wrong'),('role','roleArn','wrong'),('count','count',0),('type','type','CPU')]:
  if scenario=='bad-'+suffix:c[field]=value
 if scenario=='bad-arn':argument='arn:aws:invalid'
 try:
  answer=inspect(c,argument,Session());assert scenario in passing,scenario+' unexpectedly passed'
  if argument:assert answer['licenseRightsOrPriceProven'] is False
 except (ValueError,RuntimeError):assert scenario not in passing,scenario+' unexpectedly failed'
variants=json.loads((root/'VARIANTS.json').read_text())
for c in variants:
 scenario='post';baseline()
 assert inspect(c,arn,Session())['licenseRightsOrPriceProven'] is False
print(str(len(cases))+' SDK cases and'+str(len(variants))+' generated region/counting-type/limit variants passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
