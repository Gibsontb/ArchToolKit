/** Focused optional-binding consumer proof. No old pilot suite, AWS or installer calls. */
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {WORK_TMP} from './work.mjs';
import {mgnBindingFixture} from '../src/testing/mgn-binding-fixture.ts';
import {reconcileMgnBindingBatch,mgnBindingFiles} from '../src/vmware/aws-mgn-binding.ts';
import {MGN_BINDING_RUNTIME} from '../src/multicloud/plan/execute/paths/mgn-binding-runtime.ts';
const out=mkdtempSync(join(WORK_TMP,'mgn-binding-runtime-'));
const fixtures=[];
for(const region of ['us-east-1','us-west-2']){
 const f=await mgnBindingFixture(region);
 const binding=JSON.parse(mgnBindingFiles(await reconcileMgnBindingBatch(f.inputs,f.inventory,f.context,f.account,1))['mgn/source-bindings.json']);
 const manifest={kind:'archtoolkit.migration-manifest',v:1,planId:f.context.plan.id,items:f.context.plan.workloads.map(w=>({id:w.id,kind:'workload',path:'aws-mgn',wave:1,source:{platform:'vsphere',sourceUid:w.sourceUid},target:{platform:'aws',region:f.region}}))};
 fixtures.push({binding,manifest});
}
writeFileSync(join(out,'verify-source-binding.py'),MGN_BINDING_RUNTIME);
writeFileSync(join(out,'fixture.json'),JSON.stringify(fixtures));
const bash=readFileSync('src/multicloud/plan/execute/paths/aws-mgn.ts','utf8');
assert.match(bash,/MGN_BINDING_MODE=1[\s\S]*export AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true AWS_MAX_ATTEMPTS=1/);
assert.ok(bash.includes('command aws "$service" "$@" --endpoint-url')&&bash.includes("govRegion?'$endpoint_service':'$service'"));
assert.match(bash,/if \(\( MGN_BINDING_MODE \)\); then[\s\S]*shared MGN initialization\/default-template changes are skipped[\s\S]*else\s+mgn_template "\$r"/);
assert.match(bash,/if \[\[ "\$ATK_VERB" != status \]\]; then binding_args\+=\(--require-complete-wave\)/);
assert.match(bash,/Present MGN source binding failed verification; no legacy fallback or operation is allowed/);
assert.match(bash,/if \[\[ "\$ATK_VERB" != status \]\]; then[\s\S]*\.sourceUid == null[\s\S]*\.sourceUid == ""[\s\S]*Inventory-linked MGN mutations require a reviewed complete source binding file/);
assert.ok(bash.indexOf('Inventory-linked MGN mutations require a reviewed complete source binding file')<bash.indexOf('all="$(aws mgn describe-source-servers'));
assert.doesNotMatch(bash,/atk_run aws mgn tag-resource/);
const selections=[...bash.matchAll(/s="\$\(mgn_server_json[^\n]+/g)];assert.equal(selections.length,16);assert.ok(selections.every(m=>m[0].includes('|| atk_fail')));
writeFileSync(join(out,'check.py'),String.raw`import copy,json,os,runpy,socket,subprocess,sys,types
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'verify-source-binding.py'));fixtures=json.loads((root/'fixture.json').read_text());count=0;modeled=0
def deny(*a,**k):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
session=boto3.Session(aws_access_key_id='synthetic',aws_secret_access_key='synthetic',region_name='us-east-1')
clients={name:session.client(name,endpoint_url='https://'+name+'.us-east-1.amazonaws.com') for name in ('sts','mgn')}
def case(kind,index=0,complete=True,profile=0):
 global count,modeled
 count+=1;fixture=fixtures[profile];b=copy.deepcopy(fixture['binding']);p=copy.deepcopy(fixture['manifest']);calls=[];row=b['bindings'][index];config=json.loads(b['originals'][index]['config']);region=b['region']
 if kind=='plan':p['planId']='other'
 if kind=='item':p['items'][index]['id']='other'
 if kind=='uid':p['items'][index]['source']['sourceUid']='other'
 if kind=='wave':p['items'][index]['wave']=2
 if kind=='region':p['items'][index]['target']['region']='us-west-2'
 if kind=='duplicate-item':p['items'].append(copy.deepcopy(p['items'][0]))
 if kind=='duplicate-uid':p['items'][1]['source']['sourceUid']=p['items'][0]['source']['sourceUid']
 if kind=='other-source-platform':p['items'][1]['source']['platform']='aws'
 if kind=='other-duplicate-uid':p['items'].append(dict(p['items'][1],id='another-workload'))
 if kind=='duplicate-bios':b['bindings'][1]['biosUuid']=b['bindings'][0]['biosUuid']
 if kind=='duplicate-user':b['bindings'][1]['userProvidedID']=b['bindings'][0]['userProvidedID']
 if kind=='duplicate-arn':b['bindings'][1]['sourceArn']=b['bindings'][0]['sourceArn']
 if kind=='config-sha':b['originals'][0]['config']+=' '
 if kind=='handoff':h=json.loads(b['originals'][0]['handoff']);h['sourceServerID']='s-99999999999999999';b['originals'][0]['handoff']=json.dumps(h)
 if kind in ('partial','partial-status'):
  b['bindings']=b['bindings'][:1];b['originals']=b['originals'][:1];b['waveCoverageComplete']=False;b['pending']=[{'itemId':'workload-1'}]
 if kind=='forged-complete':p['items'].append(dict(p['items'][1],id='unbound',source={'platform':'vsphere','sourceUid':'unbound'}))
 if kind=='201':b['bindings']=b['bindings']*101
 source={'sourceServerID':row['sourceServerID'],'arn':row['sourceArn'],'replicationType':'AGENT_BASED','isArchived':False,'userProvidedID':row['userProvidedID'],'sourceProperties':{'identificationHints':{'vmWareUuid':row['biosUuid'],'hostname':config['hostname']},'os':{'fullString':config['osRelease']}}}
 if kind=='archived':source['isArchived']=True
 if kind=='agentless':source['replicationType']='AGENTLESS'
 if kind=='bios':source['sourceProperties']['identificationHints']['vmWareUuid']='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
 if kind=='aws-instance':source['sourceProperties']['identificationHints']['awsInstanceID']='i-0123456789abcdef0'
 if kind=='user-id':source['userProvidedID']='other'
 if kind=='arn':source['arn']=row['sourceArn'].replace('123456789012','999999999999')
 if kind=='os':source['sourceProperties']['os']['fullString']='Windows Server' if index==0 else 'Ubuntu'
 def invoke(argv,**kw):
  global modeled
  assert kw['check'] and kw['capture_output'] and kw['timeout']==30
  env=kw['env'];assert env['AWS_MAX_ATTEMPTS']=='1' and env['AWS_IGNORE_CONFIGURED_ENDPOINT_URLS']=='true' and env['AWS_USE_FIPS_ENDPOINT']=='false' and env['AWS_USE_DUALSTACK_ENDPOINT']=='false'
  assert argv[0]=='aws';service,operation=argv[1:3];assert service in clients
  assert argv[argv.index('--endpoint-url')+1]=='https://'+service+'.'+region+'.amazonaws.com';assert argv[argv.index('--region')+1]==region;assert '--no-cli-pager' in argv and '--no-cli-auto-prompt' in argv
  method=operation.replace('-','_');calls.append(method)
  if method=='get_caller_identity':args={};response={'Account':'999999999999' if kind=='caller' else row['account'],'Arn':'arn:aws:iam::123456789012:user/Synthetic','UserId':'synthetic'}
  elif method=='describe_source_servers':
   args={'filters':json.loads(argv[argv.index('--filters')+1])};assert args=={'filters':{'sourceServerIDs':[row['sourceServerID']],'isArchived':False}}
   response={'items':[] if kind=='missing' else [source,source] if kind=='many' else [source]}
   if kind=='pagination':response['nextToken']='more'
  elif method=='get_launch_configuration':
   args={'sourceServerID':argv[argv.index('--source-server-id')+1]};assert args['sourceServerID']==row['sourceServerID'];response={'sourceServerID':row['sourceServerID'],'ec2LaunchTemplateID':'lt-99999999999999999' if kind=='template' else row['ec2LaunchTemplateID']}
  else:raise AssertionError('Unexpected API '+method)
  modeled+=1
  with Stubber(clients[service]) as stub:
   stub.add_response(method,response,args);result=getattr(clients[service],method)(**args);stub.assert_no_pending_responses()
  if kind=='cli-error':raise subprocess.CalledProcessError(1,argv,stderr='secret not surfaced')
  return types.SimpleNamespace(stdout=json.dumps(result))
 old=subprocess.run;subprocess.run=invoke
 try:
  try:result=m['inspect'](b,p,fixture['manifest']['planId'],'workload-'+str(index),region,complete)
  except (ValueError,subprocess.CalledProcessError):
   assert kind not in ('valid','partial-status'),kind
  else:
   assert kind in ('valid','partial-status'),kind;assert result['sourceServerID']==row['sourceServerID'];assert calls==['get_caller_identity','describe_source_servers','get_launch_configuration']
 finally:subprocess.run=old
for kind in ('valid','plan','item','uid','wave','region','duplicate-item','duplicate-uid','duplicate-bios','duplicate-user','duplicate-arn','config-sha','handoff','partial','forged-complete','201','caller','missing','many','pagination','archived','agentless','bios','aws-instance','user-id','arn','os','template','cli-error'):case(kind)
case('valid',1);case('partial-status',complete=False)
case('valid',profile=1);case('valid',1,profile=1);case('other-source-platform');case('other-duplicate-uid')
for raw in ('{"x":1,"x":2}','{"x":NaN}','{"x":1e999}'):
 count+=1
 try:m['parse'](raw)
 except ValueError:pass
 else:raise AssertionError('Invalid JSON accepted')
report={'sdk':boto3.__version__,'scenarios':count,'modeledCalls':modeled,'structuralBashChecks':9,'missingBindingInventoryMutationGuard':'structurally checked before legacy CLI selection; native Bash unavailable','nativeBashExecuted':False,'networkDisabled':True,'liveOperations':False,'historicalPilotSuiteRepeated':False};(root/'report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
`);
const run=spawnSync(process.env.PYTHON||'python',[join(out,'check.py')],{encoding:'utf8',env:{...process.env,AWS_SDK_SITE:resolve('.work/tmp/aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true'},maxBuffer:2e6});
if(run.status!==0)throw Error(run.stdout+'\n'+run.stderr);console.log(run.stdout.trim());console.log(out);
