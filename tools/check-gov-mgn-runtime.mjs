/** Two exact Gov regions: real cached endpoint model plus generated read-only binding runtime doubles. No AWS calls. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{govMgnFixture}from'../src/testing/aws-gov-mgn-fixture.ts';import{reconcileMgnBindingBatch,mgnBindingFiles}from'../src/vmware/aws-mgn-binding.ts';import{MGN_BINDING_RUNTIME}from'../src/multicloud/plan/execute/paths/mgn-binding-runtime.ts';import{reviewAwsMigrationBoundary}from'../src/multicloud/plan/aws-migration-boundary.ts';
const out=mkdtempSync(join(WORK_TMP,'gov-mgn-runtime-')),fixtures=[];for(const region of['us-gov-east-1','us-gov-west-1'])for(const classification of['UNCLASSIFIED','CUI']){const f=await govMgnFixture(region),p=f.context.plan;p.awsMigrationBoundary=reviewAwsMigrationBoundary(p,f.context.design,{...f.record,classification},{role:'Synthetic owner',date:'2026-12-15',reference:'Synthetic boundary review'});const batch=await reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1),binding=JSON.parse(mgnBindingFiles(batch)['mgn/source-bindings.json']);fixtures.push({binding,manifest:{kind:'archtoolkit.migration-manifest',v:1,planId:p.id,awsMigrationBoundary:p.awsMigrationBoundary,items:p.workloads.map(w=>({id:w.id,kind:'workload',path:'aws-mgn',wave:1,source:{platform:'vsphere',sourceUid:w.sourceUid},target:{platform:'aws',region}}))}});}writeFileSync(join(out,'fixtures.json'),JSON.stringify(fixtures));writeFileSync(join(out,'runtime.py'),MGN_BINDING_RUNTIME);
writeFileSync(join(out,'check.py'),String.raw`import copy,json,os,runpy,socket,subprocess,sys,types
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.getaddrinfo=deny;socket.socket.connect=deny;socket.socket.connect_ex=deny
import boto3,botocore
from botocore.config import Config
root=Path(__file__).parent;m=runpy.run_path(str(root/'runtime.py'));fixtures=json.loads((root/'fixtures.json').read_text());endpoints=[];cases=[]
for region in ('us-gov-east-1','us-gov-west-1'):
 for service in ('mgn','ec2','sts'):
  client=boto3.client(service,region_name=region,aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',config=Config(use_fips_endpoint=True,use_dualstack_endpoint=False));assert client.meta.endpoint_url==m['control_endpoint'](service,region);endpoints.append({'region':region,'service':service,'endpoint':client.meta.endpoint_url})
for f in fixtures:
 for kind in ('valid','partition','caller-account','caller-partition','boundary-missing','boundary-stale','source-uid','source-arn'):
  b=copy.deepcopy(f['binding']);p=copy.deepcopy(f['manifest']);row=b['bindings'][0];region=b['region'];calls=[];config=json.loads(b['originals'][0]['config'])
  if kind=='partition':row['sourceArn']=row['sourceArn'].replace('aws-us-gov','aws')
  if kind=='boundary-missing':p.pop('awsMigrationBoundary')
  if kind=='boundary-stale':p['awsMigrationBoundary']['review']['snapshot']='sha256:'+'0'*64
  if kind=='source-uid':p['items'][0]['source']['sourceUid']='different'
  source={'sourceServerID':row['sourceServerID'],'arn':row['sourceArn'],'replicationType':'AGENT_BASED','isArchived':False,'userProvidedID':row['userProvidedID'],'sourceProperties':{'identificationHints':{'vmWareUuid':row['biosUuid'],'hostname':config['hostname']},'os':{'fullString':config['osRelease']}}}
  if kind=='source-arn':source['arn']=source['arn'].replace('aws-us-gov','aws')
  def invoke(argv,**kw):
   service,operation=argv[1:3];calls.append(operation);assert argv[argv.index('--region')+1]==region;assert argv[argv.index('--endpoint-url')+1]==m['control_endpoint'](service,region);assert kw['env']['AWS_USE_FIPS_ENDPOINT']=='true' and kw['env']['AWS_IGNORE_CONFIGURED_ENDPOINT_URLS']=='true'
   if operation=='get-caller-identity':response={'Account':'999999999999' if kind=='caller-account' else row['account'],'Arn':'arn:'+('aws' if kind=='caller-partition' else 'aws-us-gov')+':sts::'+row['account']+':assumed-role/ReviewedController/Synthetic'}
   elif operation=='describe-source-servers':response={'items':[source]}
   elif operation=='get-launch-configuration':response={'sourceServerID':row['sourceServerID'],'ec2LaunchTemplateID':row['ec2LaunchTemplateID']}
   else:raise AssertionError('Mutation API forbidden')
   return types.SimpleNamespace(stdout=json.dumps(response))
  original=subprocess.run;subprocess.run=invoke
  try:
   try:m['inspect'](b,p,p['planId'],'workload-0',region,True)
   except ValueError:assert kind!='valid'
   else:assert kind=='valid' and calls==['get-caller-identity','describe-source-servers','get-launch-configuration']
  finally:subprocess.run=original
  cases.append({'region':region,'classification':b['awsMigrationBoundary']['classification'],'case':kind,'passed':True,'readOnlyCalls':len(calls)})
report={'sdk':botocore.__version__,'endpoints':endpoints,'cases':cases,'networkDisabled':True,'liveAwsCalls':False,'agentInstallerOrCryptoValidation':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({'cases':len(cases),'endpoints':len(endpoints),'sdk':botocore.__version__}))
`);const run=spawnSync(process.env.PYTHON_PATH||'python',[join(out,'check.py')],{encoding:'utf8',timeout:30000,windowsHide:true,env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'}});if(run.status!==0)throw Error(run.stdout+'\n'+run.stderr);console.log(run.stdout.trim());console.log(out);
