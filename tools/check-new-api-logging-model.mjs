import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{apiLoggingPreflight}from'../src/cloud/aws-new-api-logging-prerequisite.ts';import{WORK_TMP}from'./work.mjs';
const out=mkdtempSync(join(WORK_TMP,'new-api-logging-model-'));writeFileSync(join(out,'preflight.py'),apiLoggingPreflight());writeFileSync(join(out,'check.py'),String.raw`import importlib.util,json,os,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def blocked(*a,**kw):raise AssertionError('network prohibited')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
os.environ['AWS_EC2_METADATA_DISABLED']='true'
import boto3,botocore
from botocore.stub import Stubber
root=Path(__file__).parent
spec=importlib.util.spec_from_file_location('preflight',root/'preflight.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
account='123456789012';region='us-east-1';role='arn:aws:iam::123456789012:role/ReviewedApiLogging';results=[]
for case in ['match','wrong-caller','missing-role','different-role','foreign-role','gov-region']:
 session=boto3.Session(aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',region_name=region)
 sts=session.client('sts');api=session.client('apigateway');ss=Stubber(sts);aa=Stubber(api);calls=[]
 if case not in ['foreign-role','gov-region']:
  ss.add_response('get_caller_identity',{'Account':account if case!='wrong-caller' else '999999999999','Arn':'arn:aws:iam::123456789012:user/Synthetic','UserId':'SYNTHETIC'}, {})
  if case!='wrong-caller':aa.add_response('get_account',{} if case=='missing-role' else {'cloudwatchRoleArn':role if case=='match' else role+'Other'}, {})
 class Session:
  def client(self,name,region_name):
   assert region_name==region;calls.append(name);return {'sts':sts,'apigateway':api}[name]
 with ss,aa:
  rejected=False
  try:r=m.check(Session(),account,'us-gov-west-1' if case=='gov-region' else region,role.replace(account,'999999999999') if case=='foreign-role' else role)
  except ValueError:rejected=True
  assert rejected==(case!='match'),case
  ss.assert_no_pending_responses();aa.assert_no_pending_responses()
  if case=='wrong-caller':assert calls==['sts']
  if case in ['foreign-role','gov-region']:assert calls==[]
 results.append({'case':case,'rejected':rejected,'clients':calls})
(root/'report.json').write_text(json.dumps({'status':'PASS','cases':results,'sdk':botocore.__version__,'sourceOnly':True,'normalGui':False,'liveAwsCalls':0,'socketsBlocked':True},indent=2))
print(json.dumps({'status':'PASS','cases':len(results)}))
`);const r=spawnSync(process.env.PYTHON_PATH||'python',[join(out,'check.py')],{env:{...process.env,AWS_SDK_SITE:resolve(WORK_TMP,'aws-sdk-endpoint-check')},encoding:'utf8',windowsHide:true});process.stdout.write((r.stdout||'')+(r.stderr||''));console.log(out);if(r.status!==0)process.exitCode=1;
