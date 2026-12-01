/** Local SDK doubles; no actual costs, mail, SNS messages, confirmations or AWS writes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COST_ANOMALY_SERVICE as blueprint} from '../src/cloud/aws-cost-anomaly-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'cost-anomaly-inspect-')),variants=[];
for(const frequency of ['DAILY','WEEKLY','IMMEDIATE'])for(const mode of ['absolute','percentage','and','or']){
 const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-cost-alerts',monitor:'arn:aws:ce::123456789012:anomalymonitor/abcdef12-1234-4ea0-84cc-918a97d736ef',frequency,mode,emails:'billing-owner@example.com,platform-owner@example.com',topic:'arn:aws:sns:us-east-1:123456789012:approved-cost-alerts',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['ANOMALY-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());original=variants[2];sns_original=variants[10]
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is False and kw['region_name']=='us-east-1'
class Session:
 def client(self,name,**kw):assert name in ('sts','ce','sns','kms');return self
 def get_caller_identity(self):return {'Account':owner,'Arn':caller}
 def get_anomaly_monitors(self,**kw):
  assert kw['MonitorArnList']==[c['monitor']] and kw['MaxResults']==100
  if scenario=='monitor-denied':raise RuntimeError('AccessDenied')
  if scenario=='monitor-token':return {'AnomalyMonitors':[],'NextPageToken':'repeat'}
  if scenario=='monitor-pages':return {'AnomalyMonitors':monitors if kw.get('NextPageToken') else [],**({} if kw.get('NextPageToken') else {'NextPageToken':'two'})}
  return {'AnomalyMonitors':monitors}
 def get_anomaly_subscriptions(self,**kw):
  assert kw['MaxResults']==100
  if scenario=='subscription-denied':raise RuntimeError('AccessDenied')
  if scenario=='subscription-token':return {'AnomalySubscriptions':[],'NextPageToken':'repeat'}
  if scenario in ('subscription-pages','existing-later'):return {'AnomalySubscriptions':entries if kw.get('NextPageToken') else [],**({} if kw.get('NextPageToken') else {'NextPageToken':'two'})}
  return {'AnomalySubscriptions':entries}
 def list_tags_for_resource(self,**kw):assert kw=={'ResourceArn':arn};return {'ResourceTags':tags}
 def get_topic_attributes(self,**kw):
  assert kw=={'TopicArn':c['topic']}
  if scenario=='sns-denied':raise RuntimeError('AccessDenied')
  return {'Attributes':attributes}
 def describe_key(self,**kw):assert kw=={'KeyId':key_arn};return {'KeyMetadata':key}
 def get_key_policy(self,**kw):assert kw=={'KeyId':key_arn,'PolicyName':'default'};return {'Policy':json.dumps(key_policy)}
 def list_subscriptions_by_topic(self,**kw):
  assert kw['TopicArn']==c['topic'] and 'MaxResults' not in kw
  if scenario=='sns-token':return {'Subscriptions':[],'NextToken':'repeat'}
  if scenario in ('sns-pages','sns-pending-later'):return {'Subscriptions':endpoints if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  return {'Subscriptions':endpoints}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect']
def baseline():
 global owner,caller,arn,monitors,item,entries,tags,key_arn,key,attributes,key_policy,endpoints
 owner=c['account'];caller='arn:aws:sts::'+owner+':assumed-role/Inspector/session';arn='arn:aws:ce::'+owner+':anomalysubscription/12345678-abcd-4bcd-8bcd-123456789abc'
 monitors=[{'MonitorArn':c['monitor']}];item={'AccountId':owner,'Frequency':c['frequency'],'MonitorArnList':[c['monitor']],'SubscriptionArn':arn,'SubscriptionName':c['name'],'Subscribers':[{**s,'Status':'CONFIRMED'} for s in c['subscribers']],'ThresholdExpression':copy.deepcopy(c['expression'])};entries=[item];tags=[{'Key':'Name','Value':c['name']}]
 key_arn='arn:aws:kms:us-east-1:'+owner+':key/12345678-abcd-4bcd-8bcd-123456789abc';key={'Arn':key_arn,'KeyManager':'CUSTOMER','KeyState':'Enabled','KeyUsage':'ENCRYPT_DECRYPT','KeySpec':'SYMMETRIC_DEFAULT'}
 def allow(actions,resource):return {'Effect':'Allow','Principal':{'Service':'costalerts.amazonaws.com'},'Action':actions,'Resource':resource,'Condition':{'StringEquals':{'aws:SourceAccount':[owner]}}}
 topic=c.get('topic','unused');attributes={'TopicArn':topic,'Owner':owner,'KmsMasterKeyId':key_arn,'Policy':json.dumps({'Statement':[allow('SNS:Publish',topic)]})};key_policy={'Statement':[allow(['kms:GenerateDataKey*','kms:Decrypt'],'*')]};endpoints=[{'SubscriptionArn':topic+':12345678-abcd-4bcd-8bcd-123456789abc','Owner':owner}]
cases=['preflight','existing','existing-later','post','monitor-pages','subscription-pages','owner','partition','monitor-missing','monitor-duplicate','monitor-arn','monitor-denied','monitor-token','subscription-denied','subscription-token','missing','duplicate','listed-arn','AccountId','Frequency','MonitorArnList','recipients','recipients-extra','recipient-type','recipient-declined','recipient-unconfirmed','threshold','threshold-extra','threshold-reordered','threshold-number-format','tags','tags-duplicate','bad-region','bad-monitor','bad-arn','sns-post','sns-preflight','sns-pages','sns-owner','sns-topic','sns-denied','sns-unencrypted','sns-fifo','sns-principal','sns-source-account','sns-action','sns-resource','kms-owner','kms-manager','kms-state','kms-usage','kms-spec','kms-principal','kms-source-account','kms-actions','sns-empty','sns-pending','sns-pending-later','sns-foreign-owner','sns-token']
passing=('preflight','post','monitor-pages','subscription-pages','threshold-reordered','threshold-number-format','sns-post','sns-preflight','sns-pages')
for scenario in cases:
 c=copy.deepcopy(sns_original if scenario.startswith(('sns-','kms-')) else original);baseline();argument=arn
 if scenario in ('preflight','sns-preflight'):entries=[];argument=None
 if scenario in ('existing','existing-later'):argument=None
 if scenario=='owner':owner='000000000000'
 if scenario=='partition':caller=caller.replace('arn:aws:','arn:aws-cn:')
 if scenario=='monitor-missing':monitors=[]
 if scenario=='monitor-duplicate':monitors*=2
 if scenario=='monitor-arn':monitors[0]['MonitorArn']='wrong'
 if scenario=='missing':entries=[]
 if scenario=='duplicate':entries*=2
 if scenario=='listed-arn':item['SubscriptionArn']='wrong'
 if scenario in ('AccountId','Frequency'):item[scenario]='wrong'
 if scenario=='MonitorArnList':item[scenario]=[c['monitor'],'wrong']
 if scenario=='recipients':item['Subscribers']=[]
 if scenario=='recipients-extra':item['Subscribers']*=2
 if scenario=='recipient-type':item['Subscribers'][0]['Type']='SNS'
 if scenario=='recipient-declined':item['Subscribers'][0]['Status']='DECLINED'
 if scenario=='recipient-unconfirmed':item['Subscribers'][0].pop('Status')
 if scenario=='threshold':item['ThresholdExpression']['And'][0]['Dimensions']['Values']=['200']
 if scenario=='threshold-extra':item['ThresholdExpression']['Not']={}
 if scenario=='threshold-reordered':item['ThresholdExpression']['And'].reverse()
 if scenario=='threshold-number-format':item['ThresholdExpression']['And'][0]['Dimensions']['Values']=['100.00']
 if scenario=='tags':tags=[]
 if scenario=='tags-duplicate':tags*=2
 if scenario=='bad-region':c['region']='us-gov-west-1'
 if scenario=='bad-monitor':c['monitor']='arn:aws:invalid'
 if scenario=='bad-arn':argument='arn:aws:invalid'
 if scenario in ('sns-owner','sns-topic'):attributes[{'sns-owner':'Owner','sns-topic':'TopicArn'}[scenario]]='wrong'
 if scenario=='sns-unencrypted':attributes.pop('KmsMasterKeyId')
 if scenario=='sns-fifo':attributes['FifoTopic']='true'
 if scenario in ('sns-principal','sns-source-account','sns-action','sns-resource'):
  policy=json.loads(attributes['Policy']);s=policy['Statement'][0]
  if scenario=='sns-principal':s['Principal']={'AWS':'*'}
  if scenario=='sns-source-account':s['Condition']['StringEquals']['aws:SourceAccount']=['000000000000']
  if scenario=='sns-action':s['Action']='SNS:*'
  if scenario=='sns-resource':s['Resource']='*'
  attributes['Policy']=json.dumps(policy)
 if scenario in ('kms-owner','kms-manager','kms-state','kms-usage','kms-spec'):key[{'kms-owner':'Arn','kms-manager':'KeyManager','kms-state':'KeyState','kms-usage':'KeyUsage','kms-spec':'KeySpec'}[scenario]]='wrong'
 if scenario=='kms-principal':key_policy['Statement'][0]['Principal']={'AWS':'*'}
 if scenario=='kms-source-account':key_policy['Statement'][0]['Condition']['StringEquals']['aws:SourceAccount']=['000000000000']
 if scenario=='kms-actions':key_policy['Statement'][0]['Action']=['kms:*']
 if scenario=='sns-empty':endpoints=[]
 if scenario in ('sns-pending','sns-pending-later'):endpoints[0]['SubscriptionArn']='PendingConfirmation'
 if scenario=='sns-foreign-owner':endpoints[0]['Owner']='000000000000'
 try:
  answer=inspect(c,argument,Session());assert scenario in passing,scenario+' unexpectedly passed';assert answer['effectiveAccessOrDeliveryProven'] is False
 except (ValueError,RuntimeError):assert scenario not in passing,scenario+' unexpectedly failed'
for c in variants:
 scenario='post';baseline();assert inspect(c,arn,Session())['effectiveAccessOrDeliveryProven'] is False
print(str(len(cases))+' SDK cases and12 generated delivery/threshold variants passed')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
