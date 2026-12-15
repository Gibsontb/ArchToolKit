import{mkdtempSync,readdirSync,readFileSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{openZip}from'../src/core/zip.ts';import{WORK_TMP}from'./work.mjs';
const out=mkdtempSync(join(WORK_TMP,'accessanalyzer-sdk-model-')),source=join(WORK_TMP,'aws-service-forms-HVJBjM'),fixtures=[];for(const file of readdirSync(source).filter(f=>f.endsWith('.zip'))){const z=openZip(new Uint8Array(readFileSync(join(source,file))));fixtures.push({file:join(source,file),config:JSON.parse(await z.text('ANALYZER-CONFIG.json')),program:await z.text('INSPECT.py')});}writeFileSync(join(out,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(out,'test.py'),String.raw`import contextlib,datetime,hashlib,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
network_calls=0
def blocked(*args,**kwargs):
 global network_calls
 network_calls+=1
 raise AssertionError('Network/DNS forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
os.environ['AWS_EC2_METADATA_DISABLED']='true'
import boto3,botocore
from botocore.stub import Stubber
real_session=boto3.Session
root=Path(__file__).resolve().parent;fixtures=json.loads((root/'fixtures.json').read_text());results=[];calls=[]
now=datetime.datetime(2026,12,15,tzinfo=datetime.timezone.utc)
def sample(shape):
 t=shape.type_name
 if t=='structure':return {k:sample(shape.members[k]) for k in shape.required_members}
 if t=='list':return []
 if t=='map':return {}
 if t=='timestamp':return now
 if t in ['integer','long']:return 1
 if t in ['float','double']:return 1.0
 if t=='boolean':return False
 if t=='blob':return b'x'
 return (shape.enum or ['reviewed'])[0]
for index,f in enumerate(fixtures):
 c=f['config'];branches=['account'] if c['zone']=='ACCOUNT' else ['management','delegate']
 for branch in branches:
  for check in [False,True]:
   folder=root/(str(index)+'-'+branch+('-check' if check else '-preflight'));folder.mkdir();(folder/'ANALYZER-CONFIG.json').write_text(json.dumps(c));(folder/'INSPECT.py').write_text(f['program'])
   session=real_session(region_name=c['region'],aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE',aws_session_token='SYNTHETIC_OFFLINE');clients={};stubs={};casecalls=[]
   def client(name,region_name=None,config=None):
    assert region_name==c['region'] and config.use_fips_endpoint is True
    if name not in clients:
     clients[name]=session.client(name,region_name=region_name,config=config);stubs[name]=Stubber(clients[name])
    return clients[name]
   from botocore.config import Config
   cfg=Config(use_fips_endpoint=True,retries={'mode':'standard','total_max_attempts':3})
   def queue(service,operation,response,params):
    cli=client(service,c['region'],cfg);stubs[service].add_response(operation,response,params);casecalls.append(service+'.'+operation)
   queue('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:iam::'+c['account']+':user/Reviewed','UserId':'AIDAEXAMPLE'}, {})
   if c['zone']=='ORGANIZATION':
    master=c['account'] if branch=='management' else '999999999999'
    queue('organizations','describe_organization',{'Organization':{'Id':c['organization'],'Arn':'arn:aws:organizations::'+master+':organization/'+c['organization'],'FeatureSet':'ALL','MasterAccountArn':'arn:aws:organizations::'+master+':account/'+c['organization']+'/'+master,'MasterAccountId':master,'MasterAccountEmail':'reviewed@example.invalid'}},{})
    queue('organizations','list_aws_service_access_for_organization',{'EnabledServicePrincipals':[{'ServicePrincipal':'access-analyzer.amazonaws.com','DateEnabled':now}]},{'MaxResults':20})
    if branch=='delegate':queue('organizations','list_delegated_administrators',{'DelegatedAdministrators':[{'Id':c['account'],'Arn':'arn:aws:organizations::999999999999:account/'+c['organization']+'/'+c['account'],'Email':'reviewed@example.invalid','Name':'Reviewed','Status':'ACTIVE','State':'ACTIVE','JoinedMethod':'INVITED','JoinedTimestamp':now,'DelegationEnabledDate':now}]},{'ServicePrincipal':'access-analyzer.amazonaws.com','MaxResults':20})
   arn='arn:aws:access-analyzer:'+c['region']+':'+c['account']+':analyzer/'+c['name']
   a={'arn':arn,'name':c['name'],'type':c['type'],'status':'ACTIVE','createdAt':now}
   if c['analysis']=='UNUSED':a['configuration']={'unusedAccess':{'unusedAccessAge':c['age']}}
   queue('accessanalyzer','list_analyzers',{'analyzers':[a] if check else []},{'type':c['type']})
   if check:
    queue('accessanalyzer','get_analyzer',{'analyzer':a},{'analyzerName':c['name']})
    if c['analysis']=='EXTERNAL':queue('accessanalyzer','list_archive_rules',{'archiveRules':[]},{'analyzerName':c['name']})
    method='list_findings' if c['analysis']=='EXTERNAL' else 'list_findings_v2';api='ListFindings' if c['analysis']=='EXTERNAL' else 'ListFindingsV2';shape=clients['accessanalyzer'].meta.service_model.operation_model(api).output_shape.members['findings'].member
    finding=sample(shape);finding.update({'id':'finding-reviewed-1','status':'ACTIVE'});queue('accessanalyzer',method,{'findings':[finding]},{'analyzerArn':arn})
   for stub in stubs.values():stub.activate()
   class Proxy:
    def client(self,name,**kw):return client(name,**kw)
   boto3.Session=lambda **kw:Proxy();oldargv=sys.argv;sys.argv=[str(folder/'INSPECT.py')]+(['--check','--findings'] if check else []);stdout=io.StringIO()
   try:
    with contextlib.redirect_stdout(stdout):runpy.run_path(str(folder/'INSPECT.py'),run_name='__main__')
    for stub in stubs.values():stub.assert_no_pending_responses()
    if check:
     printed=json.loads(stdout.getvalue());assert printed['findings']=={'ACTIVE':1,'ARCHIVED':0,'RESOLVED':0};assert printed['authorizationProven'] is False and printed['scanCompletenessProven'] is False;assert 'finding-reviewed-1' not in stdout.getvalue()
    results.append({'fixture':f['file'],'analysis':c['analysis'],'zone':c['zone'],'branch':branch,'mode':'check-findings' if check else 'preflight','calls':casecalls,'passed':True});calls+=casecalls
   finally:
    boto3.Session=real_session;sys.argv=oldargv
    for stub in stubs.values():stub.deactivate()
assert network_calls==0
report={'sdk':botocore.__version__,'actualExportedConfigs':len(fixtures),'cases':results,'distinctModeledApis':sorted(set(calls)),'modeledCalls':len(calls),'programSha256':sorted(set(hashlib.sha256(f['program'].encode()).hexdigest() for f in fixtures)),'socketsAndDnsBlocked':True,'networkCalls':network_calls,'liveAwsCalls':False,'meaning':'Actual SDK model conformance only; existing84 negative SDK doubles not rerun; no effective IAM, live analyzer or complete scan claim'}
(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps({'cases':len(results),'modeledCalls':len(calls),'apis':sorted(set(calls)),'sdk':botocore.__version__}))
`);
const p=spawnSync(process.env.PYTHON_PATH||'python',[join(out,'test.py')],{env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')},encoding:'utf8',windowsHide:true});process.stdout.write((p.stdout||'')+(p.stderr||''));console.log(out);if(p.status!==0)process.exitCode=1;
