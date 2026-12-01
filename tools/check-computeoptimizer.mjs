/** Exported inspector SDK doubles only; never enrolls, changes preferences, reads recommendations or resizes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COMPUTEOPTIMIZER_SERVICE as blueprint} from '../src/cloud/aws-computeoptimizer-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'computeoptimizer-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',instance:'i-0123456789abcdef0',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','ANALYSIS-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'ANALYSIS-CONFIG.json').read_text());c=copy.deepcopy(original)
def baseline():
 return {'account':c['account'],'enrollment':'Active','reservations':[{'OwnerId':c['account'],'Instances':[{'InstanceId':c['instance'],'State':{'Name':'running'},'Tags':[]}]}],'groups':[],'preferences':[{'resourceType':'Ec2Instance','scope':{'name':'ResourceArn','value':c['arn']},'enhancedInfrastructureMetrics':c['enhanced'],'lookBackPeriod':c['lookback']}],'effective':{'enhancedInfrastructureMetrics':c['enhanced'],'lookBackPeriod':c['lookback']}}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is False
class Session:
 def __init__(self,**kw):assert kw=={'region_name':c['region']}
 def client(self,name,**kw):assert name in ['sts','ec2','autoscaling','compute-optimizer'];return self
 def get_caller_identity(self):return {'Account':data['account']}
 def get_enrollment_status(self):
  if scenario=='enrollment-denied':raise RuntimeError('AccessDeniedException')
  return {'status':data['enrollment'],'memberAccountsEnrolled':True}
 def describe_instances(self,**kw):assert kw=={'InstanceIds':[c['instance']]};return {'Reservations':data['reservations']}
 def describe_auto_scaling_instances(self,**kw):
  assert kw['InstanceIds']==[c['instance']] and kw['MaxRecords']==50
  if scenario in ['asg-pages','asg-later']:return {'AutoScalingInstances':data['groups'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='asg-token':return {'AutoScalingInstances':[],'NextToken':'repeat'}
  return {'AutoScalingInstances':data['groups']}
 def get_recommendation_preferences(self,**kw):
  assert kw['resourceType']=='Ec2Instance' and kw['scope']=={'name':'ResourceArn','value':c['arn']} and kw['maxResults']==100
  if scenario=='preference-denied':raise RuntimeError('AccessDeniedException')
  if scenario in ['preference-pages','existing-later']:return {'recommendationPreferencesDetails':data['preferences'] if kw.get('nextToken') else [],**({} if kw.get('nextToken') else {'nextToken':'two'})}
  if scenario=='preference-token':return {'recommendationPreferencesDetails':[],'nextToken':'repeat'}
  return {'recommendationPreferencesDetails':data['preferences']}
 def get_effective_recommendation_preferences(self,**kw):assert kw=={'resourceArn':c['arn']};return data['effective']
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
cases=['preflight','existing','existing-later','post','wrong-account','inactive','pending','failed','enrollment-denied','reservation-owner','reservation-extra','reservation-missing','instance-id','instance-extra','instance-missing','terminated','stopped','asg-tag','asg-api','asg-pages','asg-later','asg-token','preference-pages','preference-token','preference-denied','scope-name','scope-arn','resource-type','missing','duplicate','stored-enhanced','stored-lookback','effective-enhanced','effective-lookback','unmanaged-fields']
for scenario in cases:
 c=copy.deepcopy(original);data=baseline()
 if scenario=='preflight':data['preferences']=[]
 if scenario=='wrong-account':data['account']='000000000000'
 if scenario in ['inactive','pending','failed']:data['enrollment']=scenario.capitalize()
 if scenario=='reservation-owner':data['reservations'][0]['OwnerId']='000000000000'
 if scenario=='reservation-extra':data['reservations']*=2
 if scenario=='reservation-missing':data['reservations']=[]
 if scenario=='instance-id':data['reservations'][0]['Instances'][0]['InstanceId']='i-00000000000000000'
 if scenario=='instance-extra':data['reservations'][0]['Instances']*=2
 if scenario=='instance-missing':data['reservations'][0]['Instances']=[]
 if scenario in ['terminated','stopped']:data['reservations'][0]['Instances'][0]['State']['Name']=scenario
 if scenario=='asg-tag':data['reservations'][0]['Instances'][0]['Tags']=[{'Key':'aws:autoscaling:groupName','Value':'managed'}]
 if scenario in ['asg-api','asg-later']:data['groups']=[{'InstanceId':c['instance'],'AutoScalingGroupName':'managed'}]
 if scenario=='scope-name':data['preferences'][0]['scope']['name']='AccountId'
 if scenario=='scope-arn':data['preferences'][0]['scope']['value']='other'
 if scenario=='resource-type':data['preferences'][0]['resourceType']='AutoScalingGroup'
 if scenario=='missing':data['preferences']=[]
 if scenario=='duplicate':data['preferences']*=2
 if scenario=='stored-enhanced':data['preferences'][0]['enhancedInfrastructureMetrics']='Active'
 if scenario=='stored-lookback':data['preferences'][0]['lookBackPeriod']='DAYS_93'
 if scenario=='effective-enhanced':data['effective']['enhancedInfrastructureMetrics']='Active'
 if scenario=='effective-lookback':data['effective']['lookBackPeriod']='DAYS_93'
 if scenario=='unmanaged-fields':data['preferences'][0].update(inferredWorkloadTypes='Active',savingsEstimationMode='BeforeDiscounts')
 (root/'ANALYSIS-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py']+([] if scenario in ['preflight','existing','existing-later'] else ['--deployed']);out=io.StringIO();success=scenario in ['preflight','post','stopped','asg-pages','preference-pages','unmanaged-fields']
 try:
  with contextlib.redirect_stdout(out):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
 except (ValueError,RuntimeError):assert not success,scenario
 else:
  assert success,scenario
  report=json.loads(out.getvalue())
  if scenario=='preflight':assert report['resourcePreferenceAbsent'] is True
  else:assert report['preferenceMetadataVerified'] is True and report['cloudSavingsProven'] is False and report['workloadResizeAuthorized'] is False
for region in ['us-east-1','us-east-2','us-west-1','us-west-2']:
 for history in ['baseline','enhanced']:
  c=copy.deepcopy(original);c.update(region=region,arn=original['arn'].replace('us-east-1',region),history=history,enhanced='Active' if history=='enhanced' else 'Inactive',lookback='DAYS_93' if history=='enhanced' else 'DAYS_14');data=baseline();scenario='variant';(root/'ANALYSIS-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py','--deployed']
  with contextlib.redirect_stdout(io.StringIO()):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
(root/'ANALYSIS-CONFIG.json').write_text(json.dumps(original))
print(str(len(cases))+' Compute Optimizer owner/enrollment/ASG/preference cases and8region/history variants passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
