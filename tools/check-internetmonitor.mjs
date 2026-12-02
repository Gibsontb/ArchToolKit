/** Actual Internet Monitor metadata inspector with SDK doubles only. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_INTERNETMONITOR_SERVICE as blueprint} from '../src/cloud/aws-internetmonitor-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'internetmonitor-inspect-'));const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'reviewed-internet',account:'123456789012',vpcs:'vpc-12345678,vpc-abcdef12',approved:'true'});if(result.findings.length)throw new Error(JSON.stringify(result.findings));
for(const name of ['INSPECT.py','INTERNET-CONFIG.json'])writeFileSync(join(work,name),result.files[name]);
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,runpy,sys,types
from pathlib import Path
root=Path(__file__).resolve().parent;c=json.loads((root/'INTERNET-CONFIG.json').read_text())
base={'account':c['account'],'absent':False,'error':'ResourceNotFoundException','vpcs':[{'VpcId':id,'OwnerId':c['account'],'State':'available'} for id in c['vpcs']],'gateways':[{'InternetGatewayId':'igw-12345678','OwnerId':c['account'],'Attachments':[{'VpcId':c['vpcs'][0],'State':'available'}]}],
'monitor':{'MonitorName':c['name'],'MonitorArn':'arn:aws:internetmonitor:'+c['region']+':'+c['account']+':monitor/'+c['name'],'Status':'ACTIVE','Resources':c['resources'],'TrafficPercentageToMonitor':c['percentage'],'MaxCityNetworksToMonitor':c['cities'],'HealthEventsConfig':{'AvailabilityScoreThreshold':c['availability'],'PerformanceScoreThreshold':c['performance']},'ProcessingStatus':'OK'}}
(root/'SDK-FIXTURE.json').write_text(json.dumps({'config':c,'data':base}))
class ClientError(Exception):
 def __init__(self,code): self.response={'Error':{'Code':code}}
class Config:
 def __init__(self,**kw): assert kw=={'region_name':c['region'],'signature_version':'v4','use_fips_endpoint':True,'use_dualstack_endpoint':False,'ignore_configured_endpoint_urls':True,'retries':{'mode':'standard','total_max_attempts':3}}
sessions=0
class Session:
 def __init__(self,**kw):
  global sessions
  sessions+=1;assert kw=={'region_name':c['region']}
 def client(self,name,**kw): assert name in ['sts','ec2','internetmonitor'] and kw['region_name']==c['region'];return self
 def get_caller_identity(self): return {'Account':data['account']}
 def describe_vpcs(self,**kw): assert kw=={'VpcIds':c['vpcs']};return {'Vpcs':data['vpcs']}
 def describe_internet_gateways(self,**kw): assert kw=={'Filters':[{'Name':'attachment.vpc-id','Values':[c['vpcs'][0]]}]};return {'InternetGateways':data['gateways']}
 def get_monitor(self,**kw):
  assert kw=={'MonitorName':c['name']}
  if data['absent']: raise ClientError(data['error'])
  return data['monitor']
sys.modules['boto3']=types.SimpleNamespace(Session=Session);sys.modules['botocore']=types.ModuleType('botocore');sys.modules['botocore.config']=types.SimpleNamespace(Config=Config);sys.modules['botocore.exceptions']=types.SimpleNamespace(ClientError=ClientError)
cases=['preflight','check','existing','denied','missing-post','account','missing-vpc','duplicate-vpc','foreign-vpc','bad-vpc','missing-gateway','foreign-gateway','wrong-attachment','monitor-arn','monitor-status','monitor-name','extra-source','duplicate-source','missing-source','traffic-cap','city-cap','availability','performance','collecting','insufficient','processing-fault','s3-export','s3-disabled']
for scenario in cases:
 data=copy.deepcopy(base);flags=[] if scenario in ['preflight','existing','denied'] else ['--check'];m=data['monitor']
 if scenario in ['preflight','denied','missing-post']: data['absent']=True
 if scenario=='denied': data['error']='AccessDeniedException'
 if scenario=='account': data['account']='000000000000'
 if scenario=='missing-vpc': data['vpcs'].pop()
 if scenario=='duplicate-vpc': data['vpcs'][1]=copy.deepcopy(data['vpcs'][0])
 if scenario=='foreign-vpc': data['vpcs'][0]['OwnerId']='000000000000'
 if scenario=='bad-vpc': data['vpcs'][0]['State']='pending'
 if scenario=='missing-gateway': data['gateways']=[]
 if scenario=='foreign-gateway': data['gateways'][0]['OwnerId']='000000000000'
 if scenario=='wrong-attachment': data['gateways'][0]['Attachments'][0]['VpcId']=c['vpcs'][1]
 if scenario=='monitor-arn': m['MonitorArn']=m['MonitorArn'].replace(c['account'],'000000000000')
 if scenario=='monitor-status': m['Status']='INACTIVE'
 if scenario=='monitor-name': m['MonitorName']='wrong'
 if scenario=='extra-source': m['Resources'].append('arn:aws:ec2:us-east-1:123456789012:vpc/vpc-other')
 if scenario=='duplicate-source': m['Resources'].append(m['Resources'][0])
 if scenario=='missing-source': m['Resources'].pop()
 if scenario=='traffic-cap': m['TrafficPercentageToMonitor']=1
 if scenario=='city-cap': m['MaxCityNetworksToMonitor']=1000
 if scenario=='availability': m['HealthEventsConfig']['AvailabilityScoreThreshold']=50
 if scenario=='performance': m['HealthEventsConfig']['PerformanceScoreThreshold']=50
 if scenario=='collecting': m['ProcessingStatus']='COLLECTING_DATA'
 if scenario=='insufficient': m['ProcessingStatus']='INSUFFICIENT_DATA'
 if scenario=='processing-fault': m['ProcessingStatus']='FAULT_ACCESS_CLOUDWATCH'
 if scenario in ['s3-export','s3-disabled']: m['InternetMeasurementsLogDelivery']={'S3Config':{'BucketName':'unreviewed','LogDeliveryStatus':'ENABLED' if scenario=='s3-export' else 'DISABLED'}}
 sys.argv=['INSPECT.py']+flags;failure=None
 with contextlib.redirect_stdout(io.StringIO()) as out,contextlib.redirect_stderr(io.StringIO()):
  try: runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
  except BaseException as error: failure=error
 success=scenario in ['preflight','check','collecting','insufficient','s3-disabled'];assert bool(failure)!=success,(scenario,failure)
 if success and scenario!='preflight':
  report=json.loads(out.getvalue());assert report['monitorMetadataVerified'] is True and report['coverageCompletenessProven'] is False and report['logEncryptionAndRetentionProven'] is False
original=copy.deepcopy(c)
for profile in [{'availability':0,'performance':0},{'availability':99.5,'performance':0.25}]:
 c.update(profile);(root/'INTERNET-CONFIG.json').write_text(json.dumps(c));data=copy.deepcopy(base)
 data['monitor']['HealthEventsConfig']={'AvailabilityScoreThreshold':c['availability'],'PerformanceScoreThreshold':c['performance']}
 sys.argv=['INSPECT.py','--check']
 with contextlib.redirect_stdout(io.StringIO()): runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
c.clear();c.update(original)
module=runpy.run_path(str(root/'INSPECT.py'),run_name='guard_test')
invalid=[]
for key in c:
 bad=copy.deepcopy(c);del bad[key];invalid.append(json.dumps(bad))
 for value in [None,True,{},[],"INVALID_VALUE"]:
  bad=copy.deepcopy(c);bad[key]=value;invalid.append(json.dumps(bad))
for patch in [{'region':'us-gov-west-1'},{'name':'bad name'},{'account':'bad'},{'vpcs':c['vpcs']*2},{'resources':list(reversed(c['resources']))},{'percentage':0},{'percentage':1.5},{'cities':0},{'cities':500001},{'availability':-0.1},{'performance':100.1}]:
 bad=copy.deepcopy(c);bad.update(patch);invalid.append(json.dumps(bad))
invalid+=['[]','null','{"name":"first","name":"second"}',json.dumps(c)[:-1]+',"extra":NaN}',json.dumps(c)[:-1]+',"extra":Infinity}',' '*65537,'{']
for raw in invalid:
 (root/'INTERNET-CONFIG.json').write_text(raw);before=sessions;sys.argv=['INSPECT.py']
 try: module['main']()
 except (ValueError,RuntimeError): pass
 else: raise AssertionError('Invalid config accepted')
 assert sessions==before,'Invalid config created credential session'
valid_count=0
for region in ['us-east-1','us-east-2','us-west-1','us-west-2']:
 for count in [1,10]:
  for availability,performance in [(0,0),(99.5,0.25)]:
   good=copy.deepcopy(c);good.update(region=region,availability=availability,performance=performance)
   good['vpcs']=['vpc-'+format(i+1,'017x') for i in range(count)]
   good['resources']=['arn:aws:ec2:'+region+':'+c['account']+':vpc/'+item for item in good['vpcs']]
   (root/'INTERNET-CONFIG.json').write_text(json.dumps(good));assert module['configuration']()==good;valid_count+=1
(root/'INTERNET-CONFIG.json').write_text(json.dumps(c))
print(str(len(cases)+2)+' Internet Monitor metadata/zero-fraction threshold cases and '+str(valid_count)+' valid/'+str(len(invalid))+' invalid pre-session configs passed; SDK doubles only')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw new Error('Inspect '+work);console.log(work);
