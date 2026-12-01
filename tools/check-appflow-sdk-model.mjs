/** Actual botocore Stubber/model contracts with dummy credentials and blocked sockets. */
import{mkdtempSync,writeFileSync,readFileSync,copyFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';
const generated=spawnSync(process.execPath,['tools/check-appflow.mjs'],{encoding:'utf8',windowsHide:true});if(generated.error)throw generated.error;if(generated.status!==0)throw Error(generated.stderr||generated.stdout);const fixtureDirectory=generated.stdout.trim().split(/\r?\n/).at(-1),work=mkdtempSync(join(WORK_TMP,'appflow-sdk-model-'));for(const file of ['SDK-FIXTURE.json','INSPECT.py'])copyFileSync(join(fixtureDirectory,file),join(work,file));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,socket,sys
from pathlib import Path
root=Path(__file__).resolve().parent
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
network_calls=0
def blocked(*args,**kwargs):
 global network_calls
 network_calls+=1
 raise AssertionError('Network/DNS forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
os.environ['AWS_EC2_METADATA_DISABLED']='true'
os.environ['AWS_ENDPOINT_URL']='https://example.invalid'
for service in ['STS','APPFLOW','S3','KMS']:os.environ['AWS_ENDPOINT_URL_'+service]='https://example.invalid'
import boto3,botocore
from botocore.stub import Stubber
real_session=boto3.Session
fixture=json.loads((root/'SDK-FIXTURE.json').read_text());count=0;modeled_calls=0
for region in ['us-east-1','us-west-2']:
 for mode in ['preflight','check','execution','wrong-profile','wrong-key']:
  f=json.loads(json.dumps(fixture).replace('us-east-1',region));c=f['config'];d=f['base'];key=copy.deepcopy(d['key']);key['KeyId']=c['kms'].rsplit('/',1)[1]
  if mode=='wrong-key':key['KeyManager']='AWS'
  if mode=='wrong-profile':d['profile']['connectionMode']='Public'
  (root/'FLOW-CONFIG.json').write_text(json.dumps(c));(root/'BUCKET-POLICY-MERGE.json').write_text(json.dumps(f['policy']))
  bucket={'Bucket':c['bucket'],'ExpectedBucketOwner':c['account']}
  queues={'sts':[('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Operator/Session','UserId':'AROAMOCK:Session'}, {})],
   'appflow':[('describe_connector_profiles',{'connectorProfileDetails':[d['profile']]},{'connectorProfileNames':[c['profile']],'connectorType':'Salesforce','maxResults':100})], 's3':[], 'kms':[]}
  if mode!='wrong-profile':
   queues['appflow'].append(('describe_connector_entity',{'connectorEntityFields':d['schema']},{'connectorProfileName':c['profile'],'connectorType':'Salesforce','connectorEntityName':c['object']}))
   queues['s3'] += [('head_bucket',{},bucket),('get_bucket_location',{} if region=='us-east-1' else {'LocationConstraint':region},bucket),('get_public_access_block',{'PublicAccessBlockConfiguration':d['blocks']},bucket),('get_bucket_versioning',{'Status':'Enabled'},bucket)]
   queues['kms'].append(('describe_key',{'KeyMetadata':key},{'KeyId':c['kms']}))
   if mode!='wrong-key':
    queues['s3'] += [('get_bucket_encryption',{'ServerSideEncryptionConfiguration':{'Rules':[{'ApplyServerSideEncryptionByDefault':{'SSEAlgorithm':'aws:kms','KMSMasterKeyID':c['kms']}}]}},bucket),('get_bucket_policy',{'Policy':json.dumps(f['policy'])},bucket)]
    queues['kms'].append(('describe_key',{'KeyMetadata':key},{'KeyId':c['kms']}))
    if mode!='execution':queues['s3'].append(('list_objects_v2',{},dict(bucket,Prefix=c['prefix'],MaxKeys=1)))
    if mode=='preflight':queues['appflow'].append(('list_flows',{'flows':[]},{'maxResults':100}))
    else:
     queues['appflow'].append(('describe_flow',d['flow'],{'flowName':c['name']}))
     queues['kms'].append(('describe_key',{'KeyMetadata':key},{'KeyId':c['kms']}))
     queues['appflow'].append(('describe_flow_execution_records',{'flowExecutions':[d['execution']] if mode=='execution' else []},{'flowName':c['name'],'maxResults':100}))
  clients={};stubbers=[]
  actual=real_session(region_name=region,aws_access_key_id='DUMMY',aws_secret_access_key='DUMMY',aws_session_token='DUMMY')
  class Session:
   def __init__(self,**kwargs):assert kwargs=={'region_name':region}
   def client(self,name,**kwargs):
    global modeled_calls
    assert name in queues and name not in clients
    cfg=kwargs['config'];assert kwargs['region_name']==region and cfg.region_name==region and cfg.signature_version=='v4' and cfg.use_fips_endpoint is True and cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls is True
    client=actual.client(name,**kwargs)
    assert client.meta.endpoint_url=='https://'+name+'-fips.'+region+'.amazonaws.com',client.meta.endpoint_url
    stub=Stubber(client)
    for operation,response,parameters in queues[name]:stub.add_response(operation,response,parameters);modeled_calls+=1
    stub.activate();clients[name]=client;stubbers.append(stub);return client
  boto3.Session=Session;sys.argv=['INSPECT.py']+([] if mode=='preflight' else ['--check'])+(['--execution','exec-1234'] if mode=='execution' else [])
  failed=None
  try:
   with contextlib.redirect_stdout(io.StringIO()) as output:
    try:runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
    except Exception as error:failed=error
   assert (failed is None)==(mode in ['preflight','check','execution']),(region,mode,failed)
   if mode=='wrong-profile':assert 'not private' in str(failed),failed
   if mode=='wrong-key':assert 'flow/data key' in str(failed),failed
   assert 'SYNTHETIC-NOT-TO-PRINT' not in output.getvalue()
   for stub in stubbers:stub.assert_no_pending_responses()
   assert network_calls==0
   count+=1
  finally:
   boto3.Session=real_session
   for stub in stubbers:stub.deactivate()
   for client in clients.values():client.close()
print(str(count)+' actual botocore contracts/'+str(modeled_calls)+' modeled read-only calls, boto3 '+boto3.__version__+'/botocore '+botocore.__version__+'; dummy credentials, zero sockets/DNS/SaaS/AWS requests')
`);
const env={...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')},check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{env,encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
