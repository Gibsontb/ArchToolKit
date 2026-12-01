/** Real botocore quota models/endpoints, dummy credentials and Stubber only; no AWS requests. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_QUOTA_SERVICE as blueprint,EC2_QUOTA_PROFILES} from '../src/cloud/aws-quota-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'quota-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const profile of Object.keys(EC2_QUOTA_PROFILES)){
 const result=blueprint.build({...defaultValues(blueprint),aws_region,profile,account:'123456789012',desired:'256',approved:'true'});
 if(result.findings.length)throw Error(JSON.stringify(result.findings));
 writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);variants.push(JSON.parse(result.files['QUOTA-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());inspect=runpy.run_path(str(root/'INSPECT.py'))['inspect'];count=0;regional_clients={}
for c in variants:
 for scenario in ('preflight','applied','default','pending','denied'):
  sdk=Config(region_name=c['region'],use_fips_endpoint=False)
  if c['region'] not in regional_clients:
   session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=c['region'])
   regional_clients[c['region']]={name:session.client(name,config=sdk) for name in ('sts','service-quotas')}
  clients=regional_clients[c['region']]
  for name,client in clients.items():assert client.meta.endpoint_url=='https://'+('servicequotas' if name=='service-quotas' else name)+'.'+c['region']+'.amazonaws.com',(name,client.meta.endpoint_url)
  stubs={name:Stubber(client) for name,client in clients.items()}
  stubs['sts'].add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Inspector/session','UserId':'MODELTEST'}, {})
  args={'ServiceCode':c['service'],'QuotaCode':c['code']}
  default={**args,'QuotaArn':'arn:aws:servicequotas:'+c['region']+'::ec2/'+c['code'],'Value':5.0,'Adjustable':True,'GlobalQuota':False}
  current={**default,'QuotaArn':'arn:aws:servicequotas:'+c['region']+':'+c['account']+':ec2/'+c['code'],'Value':256.0 if scenario=='applied' else 32.0}
  stubs['service-quotas'].add_response('get_aws_default_service_quota',{'Quota':default},args)
  if scenario in ('default','denied'):stubs['service-quotas'].add_client_error('get_service_quota',service_error_code='NoSuchResourceException' if scenario=='default' else 'AccessDeniedException',expected_params=args)
  else:stubs['service-quotas'].add_response('get_service_quota',{'Quota':current},args)
  history={**args,'MaxResults':100}
  if scenario!='denied':
   stubs['service-quotas'].add_response('list_requested_service_quota_change_history_by_quota',{'RequestedQuotas':[],'NextToken':'second'},history)
   requests=[{**args,'Status':'PENDING','DesiredValue':256.0}] if scenario=='pending' else []
   stubs['service-quotas'].add_response('list_requested_service_quota_change_history_by_quota',{'RequestedQuotas':requests},{**history,'NextToken':'second'})
  class Session:
   def client(self,name,config):
    assert config.region_name==c['region'] and config.use_fips_endpoint is False
    return clients[name]
  for stub in stubs.values():stub.activate()
  try:
   answer=inspect(c,scenario=='applied',Session());assert scenario not in ('pending','denied'),scenario
   assert answer['instanceCapacityOrWorkloadReadinessProven'] is False
   assert answer['actualQuotaValue']==(256 if scenario=='applied' else 5 if scenario=='default' else 32)
   if scenario=='default':assert answer['actualValueSource']=='aws-default-no-applied-value'
  except ValueError:assert scenario=='pending'
  except botocore.exceptions.ClientError as error:assert scenario=='denied' and error.response['Error']['Code']=='AccessDeniedException'
  finally:
   for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
  count+=1
print(str(count)+' real SDK model/endpoint checks passed; boto3 '+boto3.__version__+' / botocore '+botocore.__version__+'; no AWS calls')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Quota SDK check '+work);console.log(work);
