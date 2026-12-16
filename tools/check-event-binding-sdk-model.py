"""Pinned cached botocore shapes/Stubber only. No real API or management network."""
import contextlib,hashlib,io,json,pathlib,runpy,socket,sys
from unittest.mock import patch
sys.path.insert(0,str(pathlib.Path('.work/tmp/aws-sdk-endpoint-check').resolve()))
import boto3,botocore
from botocore.stub import Stubber
from botocore.validate import validate_parameters
root=pathlib.Path('.work/tmp/event-binding-isolated');sys.argv=['model',str(root)];test=runpy.run_path('tools/check-event-binding-program.py',run_name='models');m=test['m'];C=test['C'];Secret=test['Secret'];Management=test['Management'];fake_live=test['fake_live'];mapping_value=test['mapping_value'];results=[]
def client(name):return boto3.client(name,region_name=C['region'],aws_access_key_id='SYNTHETIC',aws_secret_access_key='SYNTHETIC',aws_session_token='SYNTHETIC')
with patch.object(socket.socket,'connect',side_effect=AssertionError('Network forbidden')),patch.object(socket,'create_connection',side_effect=AssertionError('Network forbidden')):
 lm=client('lambda');mq=client('mq');sm=client('secretsmanager')
 assert 'RABBITMQ' in mq.meta.service_model.operation_model('DescribeBroker').output_shape.members['EngineType'].enum
 validate_parameters({'FunctionName':C['function_arn']},lm.meta.service_model.operation_model('GetFunctionConfiguration').input_shape)
 validate_parameters({'Name':'synthetic-container','KmsKeyId':C['secret_kms_arn']},sm.meta.service_model.operation_model('CreateSecret').input_shape)
 validate_parameters({'SecretId':C['secret_arn'],'VersionStage':'AWSCURRENT','MoveToVersionId':m.digest(C)},sm.meta.service_model.operation_model('UpdateSecretVersionStage').input_shape)
 expected={'EventSourceArn':C['broker_arn'],'FunctionName':C['function_arn'],'Queues':[C['queue']],'SourceAccessConfigurations':m.expected_access(C),'BatchSize':1,'MaximumBatchingWindowInSeconds':1,'Enabled':False,'Tags':{'atk_binding_hash':m.digest(C)}}
 with Stubber(lm) as stub:
  stub.add_response('list_event_source_mappings',{'EventSourceMappings':[]},{'EventSourceArn':C['broker_arn']})
  stub.add_response('create_event_source_mapping',mapping_value(),expected)
  with patch.object(m,'live',side_effect=fake_live):result=m.mapping(C,{'lambda':lm,'secretsmanager':Secret(True)},'create',management=Management(True))
  stub.assert_no_pending_responses();assert result['State']=='Disabled'
 results.append({'operation':'CreateEventSourceMapping','allBrokerMappingQuery':True,'publishedFunctionArn':True,'disabled':True,'pinnedModelAndStubber':True})
 sts=client('sts');kms=client('kms');container=client('secretsmanager');name='SYNTHETIC-empty-container';body={'account':C['account'],'region':C['region'],'name':name,'kmsKeyArn':C['secret_kms_arn']};h=hashlib.sha256(json.dumps(body,sort_keys=True,separators=(',',':')).encode()).hexdigest();output=io.StringIO()
 class Session:
  def get_partition_for_region(self,region):return 'aws'
  def client(self,name,**kw):return {'sts':sts,'kms':kms,'secretsmanager':container}[name]
 with Stubber(sts) as a,Stubber(kms) as b,Stubber(container) as c:
  a.add_response('get_caller_identity',{'Account':C['account'],'Arn':'arn:aws:iam::123456789012:user/synthetic','UserId':'SYNTHETIC'},{})
  b.add_response('describe_key',{'KeyMetadata':{'KeyId':C['secret_kms_arn'].split('/')[-1],'Arn':C['secret_kms_arn'],'KeyManager':'CUSTOMER','KeyState':'Enabled'}},{'KeyId':C['secret_kms_arn']})
  c.add_response('create_secret',{'ARN':C['secret_arn'],'Name':name},{'Name':name,'KmsKeyId':C['secret_kms_arn'],'Description':'Owner-created empty consumer credential container; no credentials or application readiness implied'})
  c.add_response('describe_secret',{'ARN':C['secret_arn'],'Name':name,'KmsKeyId':C['secret_kms_arn']},{'SecretId':C['secret_arn']})
  args=['bootstrap','--account',C['account'],'--region',C['region'],'--name',name,'--kms-key-arn',C['secret_kms_arn'],'--action','create','--expected-config-sha256',h,'--acknowledge-effects']
  with patch.object(sys,'argv',args),patch.object(boto3,'Session',return_value=Session()),contextlib.redirect_stdout(output):runpy.run_path(str(root/'BOOTSTRAP-CONSUMER-SECRET.py'),run_name='__main__')
  a.assert_no_pending_responses();b.assert_no_pending_responses();c.assert_no_pending_responses();assert json.loads(output.getvalue())['empty'] is True
 results.append({'operation':'CreateSecret','noSecretStringOrBinary':True,'noBrokerOrFunctionPrerequisite':True,'pinnedModelAndStubber':True})
report={'status':'PASS','botocore':botocore.__version__,'results':results,'sourceProgramSha256':hashlib.sha256((root/'setup.py').read_bytes()).hexdigest(),'bootstrapProgramSha256':hashlib.sha256((root/'BOOTSTRAP-CONSUMER-SECRET.py').read_bytes()).hexdigest(),'awsCalls':0,'networkCalls':0,'rabbitCalls':0}
(root/'sdk-model-report.json').write_text(json.dumps(report,indent=2));print('PASS cached model/Stubber mapping +empty-secret bootstrap; no network')
