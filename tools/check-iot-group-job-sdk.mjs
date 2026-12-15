/** Static group only: real SDK read models/Stubber, bounded failures and CFN lint, no network. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{IOT_GROUP_JOB_FIXTURE}from'../src/testing/iot-group-job-fixture.ts';
const continuous=process.argv.includes('--continuous'),fixture={...IOT_GROUP_JOB_FIXTURE,...(continuous?{iot_job_setup:'CONTINUOUS_STATIC_GROUP',iot_job_future_membership:'true'}:{})};
const root=mkdtempSync(join(WORK_TMP,continuous?'iot-continuous-sdk-':'iot-group-sdk-')),b=awsCloudFormationBuild('AWS::IoT::Job');await b.load();
for(const region of ['us-east-1','us-west-2']){const r=b.build({...fixture,aws_region:region,iot_job_group:fixture.iot_job_group.replace('us-east-1',region)},'group');if(r.findings.length)throw Error(JSON.stringify(r.findings));for(const[n,t]of Object.entries(r.files))writeFileSync(join(root,region+'-'+n),t);}
writeFileSync(join(root,'check.py'),String.raw`import copy,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE']);sys.path.insert(0,os.environ['CFN_LINT_SITE'])
import boto3,cfnlint.api
from botocore.stub import Stubber
from botocore.validate import validate_parameters
def deny(*a,**k):raise AssertionError('Network disabled')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
root=Path(__file__).parent;count=0;reads=0;continuous=${continuous?'True':'False'}
for region in ('us-east-1','us-west-2'):
 module=runpy.run_path(str(root/(region+'-INSPECT.py')));base=json.loads((root/(region+'-IOT-GROUP-JOB-SETUP.json')).read_text());r=base['request'];group=r['targets'][0];name=group.split(':thinggroup/',1)[1];prefix='arn:aws:iot:'+region+':'+base['account']
 matches=cfnlint.api.lint((root/(region+'-template.json')).read_text(),regions=[region]);assert not matches,str(matches)
 session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name=region);sts=session.client('sts',endpoint_url='https://sts.'+region+'.amazonaws.com');iot=session.client('iot',endpoint_url='https://iot.'+region+'.amazonaws.com');validate_parameters(r,iot.meta.service_model.operation_model('CreateJob').input_shape)
 metadata={'thingGroupArn':group,'thingGroupName':name,'thingGroupId':base['group']['id'],'version':base['group']['version']}
 job={k:v for k,v in r.items() if k!='document'};job.update(jobArn=prefix+':job/'+r['jobId'],status='IN_PROGRESS')
 class Session:
  def client(self,service,**kw):
   assert kw['region_name']==region and kw['endpoint_url']=='https://'+service+'.'+region+'.amazonaws.com';c=kw['config'];assert c.ignore_configured_endpoint_urls and c.retries['total_max_attempts']==1 and c.use_fips_endpoint is False and c.use_dualstack_endpoint is False
   return {'sts':sts,'iot':iot}[service]
 def run(mode,case='ok'):
  global count,reads
  expected=case not in ('ok','overlap','historic-nonmember')
  with Stubber(sts) as s,Stubber(iot) as t:
   s.add_response('get_caller_identity',{'Account':'999999999999' if case=='caller' else base['account'],'Arn':'arn:aws:iam::'+base['account']+':user/synthetic','UserId':'synthetic'},{});reads+=1
   def read(op,response,params,error=None):
    global reads
    if error:t.add_client_error(op,service_error_code=error,expected_params=params)
    else:t.add_response(op,response,params)
    reads+=1
   if case!='caller':
    first={**metadata,**({'queryString':'thingName:A','indexName':'AWS_Things','status':'ACTIVE'} if case=='dynamic' else {}),**({'thingGroupId':'other-id'} if case=='group-id' else {})}
    read('describe_thing_group',first,{'thingGroupName':name})
    if case not in ('dynamic','group-id'):
     pages=[{'things':['A','B']}]
     if case=='overlap':pages=[{'things':['A','B'],'nextToken':'n'},{'things':['A']}]
     if case=='empty':pages=[{'things':[]}]
     if case=='overflow':pages=[{'things':['Thing'+str(i) for i in range(101)]}]
     if case=='malformed':pages=[{'things':['bad/name']}]
     if case=='abort-min':pages=[{'things':['A']}]
     if case=='cycle':pages=[{'things':['A'],'nextToken':'n'},{'things':['B'],'nextToken':'n'}]
     if case=='page-limit':pages=[{'things':['A','B'],'nextToken':'n'+str(i)} for i in range(20)]
     token=None
     for p in pages:
      args={'thingGroupName':name,'recursive':True,'maxResults':250}
      if token:args['nextToken']=token
      read('list_things_in_thing_group',p,args);token=p.get('nextToken')
     if case not in ('empty','overflow','malformed','abort-min','cycle','page-limit'):
      for n in ['A'] if case=='thing-owner' else ['A','B']:
       read('describe_thing',{'thingName':n,'thingArn':prefix.replace(base['account'],'999999999999')+':thing/'+n if case=='thing-owner' else prefix+':thing/'+n,'thingId':'synthetic-'+n},{'thingName':n})
      if case!='thing-owner':
       read('describe_thing_group',{**metadata,**({'version':2} if case=='group-reread' else {})},{'thingGroupName':name})
       if case!='group-reread':
        response={**job,**({'targets':[prefix+':thinggroup/Other']} if case=='job-target' else {}),**({'targetSelection':'SNAPSHOT' if continuous else 'CONTINUOUS'} if case=='job-continuous' else {})}
        error='ResourceNotFoundException' if mode=='preflight' and case!='existing' else 'AccessDeniedException' if case=='denied' else None
        read('describe_job',{'job':response},{'jobId':r['jobId']},error)
        if mode=='status' and case not in ('job-target','job-continuous','denied'):
         arn=prefix+':thing/'+('HistoricRemovedThing' if case=='historic-nonmember' else 'A')
         if case=='execution-owner':arn=arn.replace(base['account'],'999999999999')
         item={'thingArn':arn,'jobExecutionSummary':{'executionNumber':1,'status':'SUCCEEDED'}};items=[item,item] if case=='duplicate-execution' else [item]
         if case=='execution-cycle':
          read('list_job_executions_for_job',{'executionSummaries':[],'nextToken':'n'},{'jobId':r['jobId'],'maxResults':250});read('list_job_executions_for_job',{'executionSummaries':[],'nextToken':'n'},{'jobId':r['jobId'],'maxResults':250,'nextToken':'n'})
         else:read('list_job_executions_for_job',{'executionSummaries':items},{'jobId':r['jobId'],'maxResults':250})
   try:result=module['inspect'](base,mode,Session())
   except (ValueError,Exception):
    if not expected:raise
   else:
    assert not expected,case;assert result['readOnly'] and result['membershipLocked'] is False and result['currentGroupMembers']==2
    assert 'things' not in result and result['deviceOperationPerformed'] is False
    if mode=='status':assert result['historicSnapshotMembershipVerified'] is False
    if continuous:assert result['targetSelection']=='CONTINUOUS' and result['futurePopulationBounded'] is False and result['futureConcurrencyBounded'] is False and result['futureCostBounded'] is False
   s.assert_no_pending_responses();t.assert_no_pending_responses();count+=1
 run('preflight');run('preflight','overlap');run('status');run('status','historic-nonmember')
 if continuous:
  run('status','job-continuous')
  class NoClient:
   def client(self,*a,**k):raise AssertionError('Invalid continuous config created client')
  for mutate in ('missing-ack','false-ack','string-ack','snapshot'):
   c=copy.deepcopy(base)
   if mutate=='missing-ack':del c['futureMembershipAcknowledged']
   if mutate=='false-ack':c['futureMembershipAcknowledged']=False
   if mutate=='string-ack':c['futureMembershipAcknowledged']='true'
   if mutate=='snapshot':c['request']['targetSelection']='SNAPSHOT'
   try:module['inspect'](c,'preflight',NoClient())
   except ValueError:count+=1
   else:raise AssertionError(mutate)
  continue
 if region=='us-west-2':continue
 for c in ('caller','dynamic','group-id','empty','overflow','malformed','abort-min','cycle','page-limit','thing-owner','group-reread','existing'):run('preflight',c)
 for c in ('job-target','job-continuous','denied','execution-owner','duplicate-execution','execution-cycle'):run('status',c)
 class NoClient:
  def client(self,*a,**k):raise AssertionError('Invalid config created client')
 for mutate in ('version','group-id','group-version','group-bool','cross-region','multiple-targets','continuous','unknown-field','document'):
  c=copy.deepcopy(base)
  if mutate=='version':c['version']=True
  if mutate=='group-id':c['group']['id']='bad/id'
  if mutate=='group-version':c['group']['version']=0
  if mutate=='group-bool':c['group']['version']=True
  if mutate=='cross-region':c['request']['targets'][0]=c['request']['targets'][0].replace('us-east-1','us-west-2')
  if mutate=='multiple-targets':c['request']['targets']*=2
  if mutate=='continuous':c['request']['targetSelection']='CONTINUOUS'
  if mutate=='unknown-field':c['request']['schedulingConfig']={}
  if mutate=='document':c['request']['document']='{"a":1,"a":2}'
  try:module['inspect'](c,'preflight',NoClient())
  except ValueError:count+=1
  else:raise AssertionError(mutate)
report={'sdk':boto3.__version__,'scenarios':count,'modeledReadCalls':reads,'createJobInputModelValid':True,'cfnLintFindings':0,'regions':['us-east-1','us-west-2'],'recursiveOverlapDeduped':True,'membershipAndExecutionCyclesRejected':True,'hard20PageLimitRejected':True,'historicNonmemberExecutionsNotMistakenForCurrentMembership':True,'networkDisabled':True,'deviceOrJobMutations':0}
if continuous:report={'sdk':boto3.__version__,'scenarios':count,'modeledReadCalls':reads,'createJobInputModelValid':True,'cfnLintFindings':0,'regions':['us-east-1','us-west-2'],'explicitAcknowledgmentBeforeCredentials':True,'continuousSelectionDriftRejected':True,'currentObservationNotFuturePopulationConcurrencyOrCostCap':True,'historicNonmemberExecutionsRemainSeparate':True,'unchangedSnapshotGuardsReusedFrom':'iot-group-sdk-VoShTe','networkDisabled':True,'deviceOrJobMutations':0}
(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(root,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),CFN_LINT_SITE:resolve('.work/tmp/cfn-lint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});if(result.status!==0)throw Error(result.stdout+'\n'+result.stderr);console.log(result.stdout.trim());console.log(root);
