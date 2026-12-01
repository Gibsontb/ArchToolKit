/** Exercise the exported read-only inspector with SDK doubles, never delete/restore resources. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_RBIN_SERVICE as blueprint} from '../src/cloud/aws-rbin-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'rbin-inspect-'));
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-recovery',account:'123456789012',tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'});
if(result.findings.length)throw Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','RETENTION-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;original=json.loads((root/'RETENTION-CONFIG.json').read_text());c=copy.deepcopy(original);identifier='Abc123Def45';arn='arn:aws:rbin:us-east-1:'+c['account']+':rule/'+identifier
base={'account':c['account'],'rules':[{'Identifier':identifier,'RuleArn':arn,'Description':'another-rule'}],'rule':{'Identifier':identifier,'RuleArn':arn,'Description':c['name'],'ResourceType':c['type'],'Status':'available','RetentionPeriod':{'RetentionPeriodValue':c['days'],'RetentionPeriodUnit':'DAYS'},'ResourceTags':[{'ResourceTagKey':c['key'],'ResourceTagValue':c['value']}]},'tags':[{'Key':'Name','Value':c['name']}]}
class Config:
 def __init__(self,**kw):assert kw['use_fips_endpoint'] is True
class Session:
 def __init__(self,**kw):assert kw=={'region_name':c['region']}
 def client(self,name,**kw):assert name in ['sts','rbin'];return self
 def get_caller_identity(self):return {'Account':data['account']}
 def list_rules(self,**kw):
  assert kw['ResourceType']==c['type'] and kw['MaxResults']==100
  if scenario=='denied':raise RuntimeError('AccessDenied')
  if scenario=='pages':return {'Rules':data['rules'] if kw.get('NextToken') else [],**({} if kw.get('NextToken') else {'NextToken':'two'})}
  if scenario=='token':return {'Rules':[],'NextToken':'repeat'}
  return {'Rules':data['rules']}
 def get_rule(self,**kw):assert kw=={'Identifier':identifier};return data['rule']
 def list_tags_for_resource(self,**kw):assert kw=={'ResourceArn':arn};return {'Tags':data['tags']}
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config)
cases=['preflight','post','pages','token','denied','wrong-account','collision','duplicate','foreign-inventory','inventory-id','missing','returned-id','returned-arn','description','type','pending','days','unit','exclusion','tag-key','tag-value','extra-tag','tag-lock','tag-delay','tag-end','management-tag','duplicate-tag','locked','unlocking','unlocked','lock-delay','lock-unit','regional-tag','regional-end']
for scenario in cases:
 c=copy.deepcopy(original);data=copy.deepcopy(base)
 if scenario=='wrong-account':data['account']='000000000000'
 if scenario=='collision':data['rules'][0]['Description']=c['name']
 if scenario=='duplicate':data['rules']*=2
 if scenario=='foreign-inventory':data['rules'][0]['RuleArn']=arn.replace(c['account'],'000000000000')
 if scenario=='inventory-id':data['rules'][0]['Identifier']='Xbc123Def45'
 if scenario=='missing':data['rules']=[]
 if scenario=='returned-id':data['rule']['Identifier']='Xbc123Def45'
 if scenario=='returned-arn':data['rule']['RuleArn']=arn.replace(c['account'],'000000000000')
 if scenario=='description':data['rule']['Description']='other'
 if scenario=='type':data['rule']['ResourceType']='EC2_IMAGE'
 if scenario=='pending':data['rule']['Status']='pending'
 if scenario=='days':data['rule']['RetentionPeriod']['RetentionPeriodValue']=365
 if scenario=='unit':data['rule']['RetentionPeriod']['RetentionPeriodUnit']='HOURS'
 if scenario=='exclusion':data['rule']['ExcludeResourceTags']=[{'ResourceTagKey':'Skip','ResourceTagValue':'yes'}]
 if scenario=='tag-key':data['rule']['ResourceTags'][0]['ResourceTagKey']='Other'
 if scenario=='tag-value':data['rule']['ResourceTags'][0]['ResourceTagValue']='other'
 if scenario=='extra-tag':data['rule']['ResourceTags'].append({'ResourceTagKey':'Other','ResourceTagValue':'yes'})
 if scenario=='tag-lock':data['rule']['LockState']='locked'
 if scenario=='tag-delay':data['rule']['LockConfiguration']={'UnlockDelay':{'UnlockDelayValue':14,'UnlockDelayUnit':'DAYS'}}
 if scenario=='tag-end':data['rule']['LockEndTime']=1234
 if scenario=='management-tag':data['tags']=[]
 if scenario=='duplicate-tag':data['tags']*=2
 if scenario in ['locked','unlocking','unlocked','lock-delay','lock-unit','regional-tag','regional-end']:
  c.update(scope='region_locked',unlockDays=14);data['rule'].update(ResourceTags=[],LockState='locked',LockConfiguration={'UnlockDelay':{'UnlockDelayValue':14,'UnlockDelayUnit':'DAYS'}})
 if scenario=='unlocking':data['rule']['LockState']='pending_unlock'
 if scenario=='unlocked':data['rule']['LockState']='unlocked'
 if scenario=='lock-delay':data['rule']['LockConfiguration']['UnlockDelay']['UnlockDelayValue']=7
 if scenario=='lock-unit':data['rule']['LockConfiguration']['UnlockDelay']['UnlockDelayUnit']='HOURS'
 if scenario=='regional-tag':data['rule']['ResourceTags']=base['rule']['ResourceTags']
 if scenario=='regional-end':data['rule']['LockEndTime']=1234
 (root/'RETENTION-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py']+([] if scenario in ['preflight','wrong-account','collision','duplicate','foreign-inventory','inventory-id','token','denied'] else ['--rule',identifier]);out=io.StringIO();success=scenario in ['preflight','post','pages','locked']
 try:
  with contextlib.redirect_stdout(out):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
 except (ValueError,RuntimeError):
  assert not success,scenario
 else:
  assert success,scenario
  report=json.loads(out.getvalue());assert report['resourceRecoveryProven'] is False
  if scenario!='preflight':assert report['ruleMetadataVerified'] is True and report['deletionAuthorized'] is False
for region in ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']:
 for kind in ['EBS_SNAPSHOT','EC2_IMAGE']:
  c=copy.deepcopy(original);c.update(region=region,partition='aws-us-gov' if region.startswith('us-gov-') else 'aws',type=kind);data=copy.deepcopy(base);arn='arn:'+c['partition']+':rbin:'+region+':'+c['account']+':rule/'+identifier;data['rules'][0]['RuleArn']=arn;data['rule'].update(RuleArn=arn,ResourceType=kind);scenario='variant';(root/'RETENTION-CONFIG.json').write_text(json.dumps(c));sys.argv=['INSPECT.py','--rule',identifier]
  with contextlib.redirect_stdout(io.StringIO()):runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
(root/'RETENTION-CONFIG.json').write_text(json.dumps(original))
print(str(len(cases))+' Recycle Bin metadata/retention/lock/pagination cases and12region/type variants passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
