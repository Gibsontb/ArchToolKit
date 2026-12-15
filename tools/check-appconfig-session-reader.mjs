/** Actual exported Python + botocore Stubber, synthetic bytes/credentials; sockets blocked. No AWS calls. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {AWS_APPCONFIG_SESSION_READ_SERVICE} from '../src/cloud/aws-appconfig-session-read-service.ts';
const APPCONFIG_SESSION_READ_FIXTURE={aws_region:'us-east-1',account:'123456789012',application:'app1234',environment:'env1234',profile:'pro1234',deployment:'7',configurationVersion:'3',versionLabel:'approved-v3',sha256:createHash('sha256').update('{"setting":"synthetic-only"}\n').digest('hex'),outputParent:'/approved/appconfig',outputName:'appconfig-read',authorization:'Synthetic owner/data/output/retention decision TEST-1',dataClassification:'UNCLASSIFIED',receivingBoundary:'Synthetic offline output enclave',approved:'true'};
const root=process.cwd(),dir=mkdtempSync(resolve(root,'.work/tmp/appconfig-session-reader-'));
const result=AWS_APPCONFIG_SESSION_READ_SERVICE.build(APPCONFIG_SESSION_READ_FIXTURE);
if(result.findings.length)throw Error('Fixture export failed');
for(const[name,content]of Object.entries(result.files))writeFileSync(join(dir,name),content);
writeFileSync(join(dir,'check.py'),String.raw`
import copy,hashlib,importlib.util,io,json,os,socket,sys
from pathlib import Path
sys.path.insert(0,sys.argv[1])
import boto3
from botocore.stub import Stubber
from botocore.response import StreamingBody
from botocore.config import Config
socket.socket=lambda *a,**k:(_ for _ in ()).throw(AssertionError('Network blocked'))
socket.getaddrinfo=lambda *a,**k:(_ for _ in ()).throw(AssertionError('DNS blocked'))
base=Path(__file__).parent
spec=importlib.util.spec_from_file_location('reader',base/'READ-CONFIGURATION.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
c=json.loads((base/'APPCONFIG-READ.json').read_text());payload=b'{"setting":"synthetic-only"}\n';assert c['sha256']==hashlib.sha256(payload).hexdigest()
calls=[]
def clients(region):
    session=boto3.Session(aws_access_key_id='DUMMY',aws_secret_access_key='DUMMY',aws_session_token='DUMMY',region_name=region)
    return [session.client(name,region_name=region,endpoint_url='https://'+name+'.'+region+'.amazonaws.com',config=Config(retries={'total_max_attempts':1})) for name in ('sts','appconfig','appconfigdata')]
def metadata(stub,c,patch=None):
    a={'Id':c['application'],'Name':'Synthetic'}
    e={'ApplicationId':c['application'],'Id':c['environment'],'Name':'Synthetic','State':'READY_FOR_DEPLOYMENT'}
    p={'ApplicationId':c['application'],'Id':c['profile'],'Name':'Synthetic','LocationUri':'hosted','Type':'AWS.Freeform'}
    latest={'Items':[{'DeploymentNumber':c['deployment']}]}
    d={'ApplicationId':c['application'],'EnvironmentId':c['environment'],'ConfigurationProfileId':c['profile'],'DeploymentNumber':c['deployment'],'ConfigurationLocationUri':'hosted','ConfigurationVersion':str(c['configurationVersion']),'VersionLabel':c['versionLabel'],'State':'COMPLETE'}
    responses=[a,e,p,latest,d]
    if patch:responses[patch[0]].update(patch[1])
    params=[{'ApplicationId':c['application']},{'ApplicationId':c['application'],'EnvironmentId':c['environment']},{'ApplicationId':c['application'],'ConfigurationProfileId':c['profile']},{'ApplicationId':c['application'],'EnvironmentId':c['environment'],'MaxResults':1},{'ApplicationId':c['application'],'EnvironmentId':c['environment'],'DeploymentNumber':c['deployment']}]
    for op,response,param in zip(['get_application','get_environment','get_configuration_profile','list_deployments','get_deployment'],responses,params):stub.add_response(op,response,param)
def caller(stub,c):stub.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/approved-reader/session','UserId':'SYNTHETIC'},{})
def retrieval(stub,c,content=payload,label=None):
    raw=io.BytesIO(content);body=StreamingBody(raw,len(content))
    stub.add_response('start_configuration_session',{'InitialConfigurationToken':'ONCE-SYNTHETIC'}, {'ApplicationIdentifier':c['application'],'EnvironmentIdentifier':c['environment'],'ConfigurationProfileIdentifier':c['profile'],'RequiredMinimumPollIntervalInSeconds':60})
    stub.add_response('get_latest_configuration',{'Configuration':body,'ContentType':'application/json','VersionLabel':c['versionLabel'] if label is None else label,'NextPollConfigurationToken':'DISCARD-SYNTHETIC','NextPollIntervalInSeconds':60},{'ConfigurationToken':'ONCE-SYNTHETIC'})
    return raw
for region in ('us-east-1','us-west-2'):
    cfg={**c,'region':region};cl=clients(region);stubs=[Stubber(x) for x in cl]
    caller(stubs[0],cfg);metadata(stubs[1],cfg);raw=retrieval(stubs[2],cfg);metadata(stubs[1],cfg)
    for s in stubs:s.activate()
    assert m.retrieve(cfg,*cl)==payload and raw.closed
    for s in stubs:s.assert_no_pending_responses();s.deactivate()
    for x in cl:x.close()
    calls.append('real-sdk-'+region+'-one-session-one-token')

# Production run() constructs pinned clients with single-attempt SDK settings.
# Receiving functions are isolated doubles here because this test host is Windows.
original_parent=m.open_parent;original_write=m.write_receipt
seen=[];writes=[];stubbers=[];raws=[]
class PinnedSession:
    def __init__(self,region_name):self.real=boto3.Session(aws_access_key_id='DUMMY',aws_secret_access_key='DUMMY',aws_session_token='DUMMY',region_name=region_name)
    def client(self,name,**kwargs):
        assert kwargs['endpoint_url']=='https://'+name+'.'+c['region']+'.amazonaws.com'
        assert kwargs['verify'] is True and kwargs['config'].retries['total_max_attempts']==1
        assert kwargs['config'].ignore_configured_endpoint_urls is True
        client=self.real.client(name,**kwargs);stub=Stubber(client)
        if name=='sts':caller(stub,c)
        elif name=='appconfig':metadata(stub,c);metadata(stub,c)
        else:raws.append(retrieval(stub,c))
        stub.activate();stubbers.append(stub);seen.append(name);return client
parent_path=base/'synthetic-parent-handle'
m.open_parent=lambda cfg:os.open(parent_path,os.O_CREAT|os.O_RDWR,0o600)
m.write_receipt=lambda cfg,parent,content:writes.append(content)
os.environ['AWS_ENDPOINT_URL']='https://hostile.invalid'
try:m.run(c,True,PinnedSession)
finally:m.open_parent=original_parent;m.write_receipt=original_write
assert seen==['sts','appconfig','appconfigdata'] and writes==[payload] and all(raw.closed for raw in raws)
for stub in stubbers:stub.assert_no_pending_responses();stub.deactivate()
calls.append('production-run-pinned-clients-and-single-attempt')

cl=clients(c['region']);stubs=[Stubber(x) for x in cl];caller(stubs[0],c);metadata(stubs[1],c);raw=retrieval(stubs[2],c);metadata(stubs[1],c,(4,{'State':'ROLLING_BACK'}))
for s in stubs:s.activate()
try:m.retrieve(c,*cl);raise AssertionError('Post-read drift accepted')
except ValueError:pass
assert raw.closed
for s in stubs:s.assert_no_pending_responses();s.deactivate()
for x in cl:x.close()
calls.append('post-read-drift-reject')

# Exact metadata mismatches fail before a data session. Responses after the mismatch remain unused.
for patch in [(0,{'Id':'wrongid'}),(1,{'State':'DEPLOYING'}),(2,{'Type':'AWS.AppConfig.FeatureFlags'}),(2,{'LocationUri':'ssm-parameter://wrong'}),(3,{'Items':[{'DeploymentNumber':8}]}),(4,{'ConfigurationVersion':'4'}),(4,{'State':'ROLLED_BACK'})]:
    cl=clients(c['region']);stubs=[Stubber(x) for x in cl];caller(stubs[0],c);metadata(stubs[1],c,patch)
    for s in stubs:s.activate()
    try:m.retrieve(c,*cl);raise AssertionError('Mismatch accepted')
    except ValueError:pass
    assert len(stubs[2]._queue)==0
    for s in stubs:s.deactivate()
    for x in cl:x.close()
    calls.append('metadata-reject-'+str(patch[0]))

for content,label in [(b'',None),(b'x'*(m.MAX_BYTES+1),None),(b'{"unexpected":true}',None),(payload,'other-label')]:
    cl=clients(c['region']);stubs=[Stubber(x) for x in cl];caller(stubs[0],c);metadata(stubs[1],c);raw=retrieval(stubs[2],c,content,label)
    for s in stubs:s.activate()
    try:m.retrieve(c,*cl);raise AssertionError('Payload mismatch accepted')
    except ValueError:pass
    assert raw.closed
    for s in stubs:s.assert_no_pending_responses();s.deactivate()
    for x in cl:x.close()
    calls.append('payload-reject')

# Malformed declarations and missing explicit runtime approval cannot acquire credentials.
def forbidden(**kwargs):raise AssertionError('Credential session must not be created')
for patch in [{'dataClassification':'SECRET'},{'receivingBoundary':''},{'approved':False},{'profile':'a-friendly-name'},{'region':'us-gov-west-1'},{'sha256':'bad'}]:
    try:m.run({**c,**patch},True,forbidden);raise AssertionError('Invalid declaration accepted')
    except ValueError:pass
    calls.append('precredential-config-reject')
try:m.run(c,False,forbidden);raise AssertionError('Missing confirmation accepted')
except ValueError:pass
calls.append('precredential-confirmation-reject')
for raw in ['{"version":1,"version":1}','{"version":NaN}']:
    (base/'invalid-config.json').write_text(raw)
    try:m.read_config(base/'invalid-config.json');raise AssertionError('Malformed JSON accepted')
    except ValueError:pass
    calls.append('strict-json-reject')
if os.name!='posix':
    try:m.run(c,True,forbidden);raise AssertionError('Unsupported receiver accepted')
    except ValueError:pass
    calls.append('precredential-nonposix-reject')

(base/'report.json').write_text(json.dumps({'passed':True,'checks':calls,'realSDK':'boto3 '+boto3.__version__,'realAwsCalls':0,'socketsBlocked':True,'payloads':'synthetic only','posixFilesystemExecution':False,'scope':'exported retrieve/validation code; exclusive POSIX receiver remains source-reviewed, not native Windows-qualified'},indent=2))
print(json.dumps({'passed':True,'checks':len(calls),'networkCalls':0}))
`);
const python=process.env.ATK_TEST_PYTHON??'python3';
const sdk=process.env.ATK_TEST_SDK??resolve(root,'.work/tmp/aws-sdk-endpoint-check');
const checked=spawnSync(python,[join(dir,'check.py'),sdk],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});
if(checked.status!==0){process.stderr.write(checked.stderr);throw Error('Exported AppConfig contract check failed');}
console.log(checked.stdout.trim());console.log(dir);
