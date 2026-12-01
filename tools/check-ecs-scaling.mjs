/** Real exported read-only scaling inspector with SDK doubles; no registration or task changes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_ECS_SCALING_SERVICE as blueprint} from '../src/cloud/aws-ecs-scaling-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'ecs-scaling-inspect-')),values={...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-cpu',account:'123456789012',cluster:'existing-cluster',service:'existing-service',approved:'true'},result=blueprint.build(values);if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','SCALING-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
const variants=[];for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const activation of ['staged','active'])for(const direction of ['out_only','in_out'])variants.push(JSON.parse(blueprint.build({...values,aws_region,activation,direction}).files['SCALING-CONFIG.json']));writeFileSync(join(work,'variants.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'SCALING-CONFIG.json').read_text());c=copy.deepcopy(original)
def baseline():
 global target_arn
 target_arn=c['targetPrefix']+'0123456789abcdef0123456789abcdef';policy_arn=c['policyPrefix']+'12345678-abcd-4bcd-8bcd-123456789abc:resource/ecs/'+c['resourceId']+':policyName/'+c['name'];common={'ServiceNamespace':'ecs','ScalableDimension':'ecs:service:DesiredCount','ResourceId':c['resourceId']}
 return {'account':c['account'],'failures':[],'services':[{'serviceArn':c['serviceArn'],'clusterArn':c['clusterArn'],'serviceName':c['service'],'status':'ACTIVE','launchType':'FARGATE','schedulingStrategy':'REPLICA','deploymentController':{'type':'ECS'},'capacityProviderStrategy':[],'desiredCount':2}],'targets':[{**common,'ScalableTargetARN':target_arn,'RoleARN':'arn:'+c['partition']+':iam::'+c['account']+':role/aws-service-role/ecs.application-autoscaling.amazonaws.com/AWSServiceRoleForApplicationAutoScaling_ECSService','MinCapacity':c['minimum'],'MaxCapacity':c['maximum'],'SuspendedState':copy.deepcopy(c['suspended'])}],'tags':{'Name':c['name']},'policies':[{**common,'PolicyName':c['name'],'PolicyARN':policy_arn,'PolicyType':'TargetTrackingScaling','TargetTrackingScalingPolicyConfiguration':{'TargetValue':c['cpu'],'ScaleInCooldown':c['scaleIn'],'ScaleOutCooldown':c['scaleOut'],'DisableScaleIn':c['disableScaleIn'],'PredefinedMetricSpecification':{'PredefinedMetricType':'ECSServiceAverageCPUUtilization'}},'Alarms':[{'AlarmARN':'arn:'+c['partition']+':cloudwatch:'+c['region']+':'+c['account']+':alarm:owned-cpu','AlarmName':'owned-cpu'}]}],'scheduled':[]}
class Config:
 def __init__(self,**kw):self.fips=kw['use_fips_endpoint']
class Session:
 def __init__(self,**kw):assert kw=={'region_name':c['region']}
 def client(self,name,config,**kw):
  assert name in ['sts','ecs','application-autoscaling']
  if name=='application-autoscaling':assert config.fips is False and kw=={'endpoint_url':c['endpoint']}
  else:assert config.fips is True and not kw
  return self
 def get_caller_identity(self):return {'Account':data['account']}
 def describe_services(self,**kw):assert kw=={'cluster':c['clusterArn'],'services':[c['serviceArn']]};return {'services':data['services'],'failures':data['failures']}
 def describe_scalable_targets(self,**kw):
  assert kw['ServiceNamespace']=='ecs' and kw['ScalableDimension']=='ecs:service:DesiredCount' and kw['ResourceIds']==[c['resourceId']] and kw['MaxResults']==50
  if scenario=='denied':raise RuntimeError('AccessDeniedException')
  if scenario=='target-pages':return {'ScalableTargets':data['targets'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='target-token':return {'ScalableTargets':[],'NextToken':'repeat'}
  return {'ScalableTargets':data['targets']}
 def list_tags_for_resource(self,**kw):assert kw=={'ResourceARN':target_arn};return {'Tags':data['tags']}
 def describe_scaling_policies(self,**kw):
  assert kw['ServiceNamespace']=='ecs' and kw['ScalableDimension']=='ecs:service:DesiredCount' and kw['ResourceId']==c['resourceId'] and kw['MaxResults']==10 and 'PolicyNames' not in kw
  if scenario=='policy-pages':return {'ScalingPolicies':data['policies'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='policy-token':return {'ScalingPolicies':[],'NextToken':'repeat'}
  return {'ScalingPolicies':data['policies']}
 def describe_scheduled_actions(self,**kw):
  assert kw['ServiceNamespace']=='ecs' and kw['ScalableDimension']=='ecs:service:DesiredCount' and kw['ResourceId']==c['resourceId'] and kw['MaxResults']==50
  if scenario in ['scheduled-pages','scheduled-later']:return {'ScheduledActions':data['scheduled'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='scheduled-token':return {'ScheduledActions':[],'NextToken':'repeat'}
  return {'ScheduledActions':data['scheduled']}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
cases=['preflight','existing','post','account','lookup-failure','service-missing','service-extra','service-arn','cluster-arn','service-name','inactive','ec2','daemon','external-controller','capacity-provider','desired-below','desired-above','desired-bool','desired-min','desired-max','target-pages','target-token','denied','target-missing','target-extra','target-resource','target-namespace','target-dimension','target-arn','target-role','target-min','target-max','suspend-in','suspend-out','suspend-scheduled','tags','policy-pages','policy-token','policy-missing','policy-extra','policy-name','policy-type','policy-resource','policy-namespace','policy-dimension','policy-arn','policy-suffix','cpu','cooldown-in','cooldown-out','disable-in','metric','custom-metric','alarm-missing','alarm-extra-owner','alarm-duplicate','scheduled','scheduled-pages','scheduled-later','scheduled-token']
for scenario in cases:
 c=copy.deepcopy(original);data=baseline()
 if scenario=='preflight':data['targets']=[]
 if scenario=='account':data['account']='000000000000'
 if scenario=='lookup-failure':data['failures']=[{'reason':'MISSING'}]
 if scenario=='service-missing':data['services']=[]
 if scenario=='service-extra':data['services']*=2
 for name,field,value in [('service-arn','serviceArn','other'),('cluster-arn','clusterArn','other'),('service-name','serviceName','other'),('inactive','status','DRAINING'),('ec2','launchType','EC2'),('daemon','schedulingStrategy','DAEMON'),('external-controller','deploymentController',{'type':'EXTERNAL'}),('capacity-provider','capacityProviderStrategy',[{'capacityProvider':'FARGATE_SPOT'}]),('desired-below','desiredCount',0),('desired-above','desiredCount',5),('desired-bool','desiredCount',True),('desired-min','desiredCount',1),('desired-max','desiredCount',4)]:
  if scenario==name:data['services'][0][field]=value
 if scenario=='target-missing':data['targets']=[]
 if scenario=='target-extra':data['targets']*=2
 for name,field,value in [('target-resource','ResourceId','other'),('target-namespace','ServiceNamespace','rds'),('target-dimension','ScalableDimension','rds:cluster:ReadReplicaCount'),('target-arn','ScalableTargetARN','other'),('target-role','RoleARN','other'),('target-min','MinCapacity',0),('target-max','MaxCapacity',9)]:
  if scenario==name:data['targets'][0][field]=value
 for name,field in [('suspend-in','DynamicScalingInSuspended'),('suspend-out','DynamicScalingOutSuspended'),('suspend-scheduled','ScheduledScalingSuspended')]:
  if scenario==name:data['targets'][0]['SuspendedState'][field]=False
 if scenario=='tags':data['tags']={}
 if scenario=='policy-missing':data['policies']=[]
 if scenario=='policy-extra':data['policies']*=2
 for name,field,value in [('policy-name','PolicyName','other'),('policy-type','PolicyType','StepScaling'),('policy-resource','ResourceId','other'),('policy-namespace','ServiceNamespace','rds'),('policy-dimension','ScalableDimension','rds:cluster:ReadReplicaCount'),('policy-arn','PolicyARN','other')]:
  if scenario==name:data['policies'][0][field]=value
 if scenario=='policy-suffix':data['policies'][0]['PolicyARN']+='other'
 for name,field,value in [('cpu','TargetValue',99),('cooldown-in','ScaleInCooldown',0),('cooldown-out','ScaleOutCooldown',0),('disable-in','DisableScaleIn',False),('metric','PredefinedMetricSpecification',{'PredefinedMetricType':'ALBRequestCountPerTarget'}),('custom-metric','CustomizedMetricSpecification',{'MetricName':'Other'})]:
  if scenario==name:data['policies'][0]['TargetTrackingScalingPolicyConfiguration'][field]=value
 if scenario=='alarm-missing':data['policies'][0]['Alarms']=[]
 if scenario=='alarm-extra-owner':data['policies'][0]['Alarms'][0]['AlarmARN']=data['policies'][0]['Alarms'][0]['AlarmARN'].replace(c['account'],'000000000000')
 if scenario=='alarm-duplicate':data['policies'][0]['Alarms']*=2
 if scenario in ['scheduled','scheduled-later']:data['scheduled']=[{'ScheduledActionName':'unexpected'}]
 (root/'SCALING-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py']+([] if scenario in ['preflight','existing'] else ['--deployed']);out=io.StringIO();success=scenario in ['preflight','post','desired-min','desired-max','target-pages','policy-pages','scheduled-pages']
 try:
  with contextlib.redirect_stdout(out):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
 except (ValueError,RuntimeError):assert not success,scenario
 else:
  assert success,scenario
  report=json.loads(out.getvalue())
  if scenario=='preflight':assert report['registrationMayResizeIfCapacityChanges'] is True
  else:assert report['scalingMetadataVerified'] is True and report['applicationHealthProven'] is False and report['costSavingsProven'] is False
for variant in json.loads((root/'variants.json').read_text()):
 c=variant;data=baseline();scenario='variant';(root/'SCALING-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py','--deployed']
 with contextlib.redirect_stdout(io.StringIO()):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
(root/'SCALING-CONFIG.json').write_text(json.dumps(original))
print(str(len(cases))+' ECS scaling owner/service/bounds/policy/suspension cases and24region/mode/direction variants passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
