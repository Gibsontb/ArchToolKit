"""Synthetic local models only; no AWS, HTTP, queues or messages are contacted."""
import argparse,base64,contextlib,copy,importlib.util,io,json,pathlib,re,socket,sys,tempfile,unittest
import runpy
from types import SimpleNamespace as NS
from unittest.mock import patch
root=pathlib.Path(sys.argv[1]);sys.argv=sys.argv[:1]
spec=importlib.util.spec_from_file_location('binding',root/'setup.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
C={'v':1,'account':'123456789012','region':'us-east-1','environment':'prod','broker_arn':'arn:aws:mq:us-east-1:123456789012:broker:synthetic:b-11111111-1111-1111-1111-111111111111','function_arn':'arn:aws:lambda:us-east-1:123456789012:function:synthetic:12','function_code_sha256':base64.b64encode(bytes(32)).decode(),'function_role_arn':'arn:aws:iam::123456789012:role/synthetic-function','secret_arn':'arn:aws:secretsmanager:us-east-1:123456789012:secret:synthetic-ABC123','secret_kms_arn':'arn:aws:kms:us-east-1:123456789012:key/11111111-1111-1111-1111-111111111111','vpc_id':'vpc-11111111','broker_security_group':'sg-11111111','endpoint_security_group':'sg-22222222','endpoint_ids':{'lambda':'vpce-11111111','sts':'vpce-22222222','secretsmanager':'vpce-33333333'},'subnet_ids':['subnet-11111111','subnet-22222222'],'queue':'synthetic-queue','vhost':'synthetic-vhost','consumer_username':'synthetic_'+32*'a','batch_size':1,'batch_window_seconds':1}
PASSWORD='SYNTHETIC-ConsumerOnly-1234!'
class Secret:
 def __init__(self,filled=False):self.calls=[];self.filled=filled;self.value={'username':C['consumer_username'],'password':PASSWORD}
 def describe_secret(self,**kw):return {'ARN':C['secret_arn'],'KmsKeyId':C['secret_kms_arn'],'VersionIdsToStages':{'old':['AWSCURRENT']} if self.filled else {}}
 def get_secret_value(self,**kw):self.calls.append(('get',kw));return {'SecretString':json.dumps(self.value)}
 def put_secret_value(self,**kw):self.calls.append(('put',kw));self.value=json.loads(kw['SecretString']);return {}
 def update_secret_version_stage(self,**kw):self.calls.append(('stage',kw));self.filled=True;return {}
class Management:
 def __init__(self,existing=False,race=False):self.calls=[];self.race=race;self.state={} if not existing else {'vhost':{'name':C['vhost']},'queue':{'durable':True,'auto_delete':False,'type':'classic','arguments':{},'messages':0,'consumers':0},'user':{'tags':[]},'permission':m.permission(C)}
 def call(self,method,path,body=None):
  kind='permission' if '/permissions/' in path else 'user' if '/users/' in path else 'queue' if '/queues/' in path else 'vhost';self.calls.append((method,kind,body))
  if method=='GET':return self.state.get(kind)
  if kind=='user' and self.race:return {'_http_status':204}
  self.state[kind]=({'tags':[]} if kind=='user' else {'name':C['vhost']} if kind=='vhost' else dict(body));return {'_http_status':201}
UUID='11111111-2222-3333-4444-555555555555'
def mapping_value(function=None):return {'UUID':UUID,'EventSourceMappingArn':'arn:aws:lambda:us-east-1:123456789012:event-source-mapping:'+UUID,'EventSourceArn':C['broker_arn'],'FunctionArn':function or C['function_arn'],'Queues':[C['queue']],'SourceAccessConfigurations':m.expected_access(C),'BatchSize':1,'MaximumBatchingWindowInSeconds':1,'State':'Disabled'}
class Lambda:
 def __init__(self,values=()):self.values={v['UUID']:v for v in values};self.calls=[]
 def get_paginator(self,name):
  owner=self
  class Pages:
   def paginate(self,**kw):
    assert kw=={'EventSourceArn':C['broker_arn']};return [{'EventSourceMappings':[{'UUID':v} for v in owner.values]}]
  return Pages()
 def get_event_source_mapping(self,**kw):return self.values[kw['UUID']]
 def create_event_source_mapping(self,**kw):self.calls.append(('create',kw));return mapping_value()
 def update_event_source_mapping(self,**kw):self.calls.append(('update',kw));return mapping_value()
 def list_tags(self,**kw):return {'Tags':{'atk_binding_hash':m.digest(C)}}
def fake_live(c,s):return s['secretsmanager'].describe_secret(),'https://synthetic.mq.us-east-1.amazonaws.com'
class Tests(unittest.TestCase):
 def test_cli_static_reason_is_actionable_without_echoing_canary(self):
  with tempfile.TemporaryDirectory(dir=root) as d:
   file=pathlib.Path(d)/'bad.json';file.write_text(json.dumps({**C,'account':'SYNTHETIC_CANARY_MUST_NOT_ECHO'}));out=io.StringIO();err=io.StringIO()
   with patch.object(sys,'argv',['setup',str(file)]),contextlib.redirect_stdout(out),contextlib.redirect_stderr(err):
    with self.assertRaises(SystemExit) as e:runpy.run_path(str(root/'setup.py'),run_name='__main__')
   self.assertEqual(e.exception.code,2);self.assertIn('Expected account required',err.getvalue());self.assertNotIn('SYNTHETIC_CANARY',out.getvalue()+err.getvalue())
 def test_canonical_existing_vhost_is_preserved_and_urlencoded_but_creation_held(self):
  c={**C,'vhost':'/'};m.config(c);http=Management(True);paths,_=m.definitions(c,http);self.assertIn('/api/vhosts/%2F',paths['vhost']);self.assertIn('/api/queues/%2F/',paths['queue']);self.assertEqual(m.expected_access(c)[1]['URI'],'/')
  with patch.object(m,'live',side_effect=fake_live):
   with self.assertRaises(m.Held):m.setup(c,{'secretsmanager':Secret()},Management(),'create',PASSWORD)
 def test_live_metadata_uses_sdk_uppercase_engine_and_checks_published_identity_network_and_endpoint_policies(self):
  edge=lambda port,peer:{'IpProtocol':'tcp','FromPort':port,'ToPort':port,'UserIdGroupPairs':[{'GroupId':peer}]}
  groups=[{'GroupId':C['broker_security_group'],'VpcId':C['vpc_id'],'OwnerId':C['account'],'IpPermissions':[edge(5671,C['broker_security_group'])],'IpPermissionsEgress':[edge(443,C['endpoint_security_group'])]},{'GroupId':C['endpoint_security_group'],'VpcId':C['vpc_id'],'OwnerId':C['account'],'IpPermissions':[edge(443,C['broker_security_group'])]}]
  endpoints=[]
  for service,identity in C['endpoint_ids'].items():
   policy={'Statement':[{'Effect':'Allow','Principal':'*','Action':['secretsmanager:GetSecretValue'],'Resource':[C['secret_arn']],'Condition':{'ArnEquals':{'aws:PrincipalArn':C['function_role_arn']}}}]} if service=='secretsmanager' else {'Statement':[{'Effect':'Allow','Principal':{'Service':'lambda.amazonaws.com'},'Action':['lambda:InvokeFunction' if service=='lambda' else 'sts:AssumeRole'],'Resource':'*'}]}
   endpoints.append({'VpcEndpointId':identity,'VpcId':C['vpc_id'],'State':'available','PrivateDnsEnabled':True,'ServiceName':'com.amazonaws.us-east-1.'+service,'Groups':[{'GroupId':C['endpoint_security_group']}],'PolicyDocument':json.dumps(policy)})
  broker={'BrokerArn':C['broker_arn'],'EngineType':'RABBITMQ','EngineVersion':'3.13.7','BrokerState':'RUNNING','PubliclyAccessible':False,'SecurityGroups':[C['broker_security_group']],'SubnetIds':C['subnet_ids'][:1],'BrokerInstances':[{'ConsoleURL':'https://synthetic.mq.us-east-1.amazonaws.com'}]}
  function={'FunctionArn':C['function_arn'],'CodeSha256':C['function_code_sha256'],'Role':C['function_role_arn'],'State':'Active','Version':'12','Timeout':60,'VpcConfig':{'VpcId':C['vpc_id'],'SubnetIds':C['subnet_ids']}}
  ec2=NS(describe_subnets=lambda **kw:{'Subnets':[{'VpcId':C['vpc_id'],'OwnerId':C['account'],'AvailabilityZone':'us-east-1'+zone} for zone in ['a','b']]},describe_vpc_attribute=lambda **kw:{kw['Attribute'][0].upper()+kw['Attribute'][1:]:{'Value':True}},describe_vpc_endpoints=lambda **kw:{'VpcEndpoints':endpoints},describe_security_groups=lambda **kw:{'SecurityGroups':groups})
  services={'sts':NS(get_caller_identity=lambda:{'Account':C['account']}),'mq':NS(describe_broker=lambda **kw:broker),'lambda':NS(get_function_configuration=lambda **kw:function),'ec2':ec2,'secretsmanager':Secret(),'kms':NS(describe_key=lambda **kw:{'KeyMetadata':{'Arn':C['secret_kms_arn'],'KeyState':'Enabled','KeyManager':'CUSTOMER'}})}
  self.assertEqual(m.live(C,services)[0]['ARN'],C['secret_arn'])
  for field,value in [('EngineType','RabbitMQ'),('BrokerState','CREATION_IN_PROGRESS')]:
   old=broker[field];broker[field]=value
   with self.assertRaises(m.Held):m.live(C,services)
   broker[field]=old
  function['CodeSha256']=base64.b64encode(bytes([1])*32).decode()
  with self.assertRaises(m.Held):m.live(C,services)
 def test_prepare_never_imports_sdk_or_reads_credentials(self):
  with tempfile.TemporaryDirectory(dir=root) as d:
   file=pathlib.Path(d)/'config.json';file.write_text(json.dumps(C));out=io.StringIO()
   with patch.object(sys,'argv',['setup',str(file)]),patch.object(m,'clients',side_effect=AssertionError('SDK used')),patch.object(m.getpass,'getpass',side_effect=AssertionError('credential requested')),contextlib.redirect_stdout(out):m.main()
   self.assertEqual(json.loads(out.getvalue())['status'],'PREPARED_NO_NETWORK');self.assertNotIn(C['consumer_username'],out.getvalue());self.assertNotIn(PASSWORD,out.getvalue())
 def test_generated_identity_is_bound_and_prepared_file_never_overwritten(self):
  with tempfile.TemporaryDirectory(dir=root) as d:
   original=pathlib.Path(d)/'input.json';original.write_text(json.dumps(C));target=pathlib.Path(d)/'prepared.json';out=io.StringIO()
   with patch.object(sys,'argv',['setup',str(original),'--action','prepare-create','--consumer-prefix','owner','--prepared-config',str(target)]),contextlib.redirect_stdout(out):m.main()
   value=json.loads(target.read_text());self.assertRegex(value['consumer_username'],r'^owner_[a-f0-9]{32}$');self.assertEqual(json.loads(out.getvalue())['configurationSha256'],m.digest(value))
   with patch.object(sys,'argv',['setup',str(original),'--action','prepare-create','--consumer-prefix','owner','--prepared-config',str(target)]):
    with self.assertRaises(FileExistsError):m.main()
 def test_duplicate_json_and_cross_account_alias_or_admin_held(self):
  with self.assertRaises(m.Held):m.parse('{"v":1,"v":2}')
  for patch_value in [{'function_arn':C['function_arn'].replace(':12',':LATEST')},{'secret_arn':C['secret_arn'].replace('123456789012','000000000000')},{'consumer_username':'atkadmin'},{'region':'us-gov-west-1'}]:
   with self.assertRaises(m.Held):m.config({**C,**patch_value})
 def test_new_empty_classic_queue_consumer_and_pending_secret_are_explicit(self):
  sm=Secret();http=Management()
  with patch.object(m,'live',side_effect=fake_live):m.setup(C,{'secretsmanager':sm},http,'create',PASSWORD)
  self.assertEqual([x[1] for x in http.calls if x[0]=='PUT'],['vhost','queue','user','permission']);self.assertFalse(any(x[0]=='DELETE' for x in http.calls));self.assertEqual(sm.calls[0][1]['VersionStages'],['ATK-PENDING-'+m.digest(C)[:16]]);self.assertNotIn('RemoveFromVersionId',sm.calls[1][1]);self.assertEqual(sm.calls[1][1]['VersionStage'],'AWSCURRENT')
 def test_existing_reconciliation_never_writes_or_resets(self):
  sm=Secret(True);http=Management(True)
  with patch.object(m,'live',side_effect=fake_live):m.setup(C,{'secretsmanager':sm},http,'existing')
  self.assertTrue(all(call[0]=='GET' for call in http.calls));self.assertEqual([v[0] for v in sm.calls],['get'])
 def test_conflicting_existing_definitions_and_filled_secret_stop_before_writes(self):
  for kind,patch_value in [('queue',{'durable':False}),('user',{'tags':['administrator']}),('permission',{'write':'.*'})]:
   http=Management(True);http.state[kind].update(patch_value)
   with patch.object(m,'live',side_effect=fake_live):
    with self.assertRaises(m.Held):m.setup(C,{'secretsmanager':Secret(True)},http,'existing')
   self.assertTrue(all(v[0]=='GET' for v in http.calls))
  http=Management()
  with patch.object(m,'live',side_effect=fake_live):
   with self.assertRaises(m.Held):m.setup(C,{'secretsmanager':Secret(True)},http,'create',PASSWORD)
  self.assertTrue(all(v[0]=='GET' for v in http.calls))
 def test_unexpected_user_update_response_stops_without_permission_or_secret_write(self):
  sm=Secret();http=Management(race=True)
  with patch.object(m,'live',side_effect=fake_live):
   with self.assertRaises(m.Held):m.setup(C,{'secretsmanager':sm},http,'create',PASSWORD)
  self.assertFalse(any(v[0]=='PUT' and v[1]=='permission' for v in http.calls));self.assertEqual(sm.calls,[])
 def test_mapping_created_disabled_and_receipt_contains_real_identity(self):
  client=Lambda()
  with patch.object(m,'live',side_effect=fake_live):value=m.mapping(C,{'lambda':client,'secretsmanager':Secret(True)},'create',management=Management(True))
  self.assertFalse(client.calls[0][1]['Enabled']);self.assertEqual(client.calls[0][1]['FunctionName'],C['function_arn']);self.assertEqual(value['UUID'],UUID);self.assertEqual(client.calls[0][1]['Tags']['atk_binding_hash'],m.digest(C))
 def test_old_function_or_version_consumer_cannot_be_bypassed(self):
  client=Lambda([mapping_value(C['function_arn'].replace(':12',':11'))])
  with patch.object(m,'live',side_effect=fake_live):
   with self.assertRaises(m.Held):m.mapping(C,{'lambda':client,'secretsmanager':Secret(True)},'create',management=Management(True))
  self.assertEqual(client.calls,[])
 def test_enable_rechecks_other_consumers_and_never_disables_them(self):
  ours=mapping_value();other=mapping_value(C['function_arn'].replace(':12',':11'));other['UUID']='22222222-2222-3333-4444-555555555555';other['State']='Enabled';client=Lambda([ours,other])
  with patch.object(m,'live',side_effect=fake_live):
   with self.assertRaises(m.Held):m.mapping(C,{'lambda':client,'secretsmanager':Secret(True)},'enable',UUID,Management(True))
  self.assertEqual(client.calls,[])
 def test_enable_requires_disabled_exact_bound_mapping(self):
  client=Lambda([mapping_value()])
  with patch.object(m,'live',side_effect=fake_live):m.mapping(C,{'lambda':client,'secretsmanager':Secret(True)},'enable',UUID,Management(True))
  self.assertEqual(client.calls,[('update',{'UUID':UUID,'Enabled':True})])
if __name__=='__main__':
 with patch.object(socket,'socket',side_effect=AssertionError('Network forbidden')):unittest.main(verbosity=2)
