/** Real SageMaker/A2I SDK models, synthetic metadata/input and Stubber only; no tasks sent. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_A2I_SERVICE as b} from '../src/cloud/aws-a2i-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'a2i-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
 const account='123456789012',prefix='arn:aws:sagemaker:'+aws_region+':'+account+':';const r=b.build({...defaultValues(b),aws_region,account,flow:prefix+'flow-definition/approved-flow',workteam:prefix+'workteam/private-crowd/approved-team',kms:'arn:aws:kms:'+aws_region+':'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',loop:'approved-task-1',service_existing_customer:true,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'HUMAN-LOOP.py'),r.files['HUMAN-LOOP.py']);variants.push(JSON.parse(r.files['A2I-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'HUMAN-LOOP.py'));count=0;regional={};baselines={};accepted=0
for c in variants:
    region=c['region'];session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False)
    regional[region]={'sts':session.client('sts',config=cfg),'control':session.client('sagemaker',config=cfg),'read':session.client('sagemaker-a2i-runtime',config=cfg),'write':session.client('sagemaker-a2i-runtime',config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}))}
    assert regional[region]['control'].meta.endpoint_url=='https://api.sagemaker.'+region+'.amazonaws.com'
    assert regional[region]['read'].meta.endpoint_url=='https://a2i-runtime.sagemaker.'+region+'.amazonaws.com'
    assert regional[region]['read'].meta.service_model.metadata['signingName']=='sagemaker'
class Session:
    def client(self,name,config,**kwargs):
        assert config.region_name in regional and config.use_fips_endpoint is False
        prefix={'sts':'sts.','sagemaker':'api.sagemaker.','sagemaker-a2i-runtime':'a2i-runtime.sagemaker.'}[name]
        assert kwargs=={'endpoint_url':'https://'+prefix+config.region_name+'.amazonaws.com'}
        key='sts' if name=='sts' else 'control' if name=='sagemaker' else 'write' if config.retries.get('total_max_attempts')==1 else 'read'
        if key=='write':assert config.retries=={'total_max_attempts':1,'mode':'standard'}
        return regional[config.region_name][key]
now=datetime.datetime(2025,1,1,tzinfo=datetime.timezone.utc)
def models(c):
    p='arn:aws:sagemaker:'+c['region']+':'+c['account']+':'
    flow={'FlowDefinitionArn':c['flow'],'FlowDefinitionName':'approved-flow','FlowDefinitionStatus':'Active','CreationTime':now,'RoleArn':'arn:aws:iam::'+c['account']+':role/ApprovedReviewRole','HumanLoopConfig':{'WorkteamArn':c['workteam'],'HumanTaskUiArn':p+'human-task-ui/approved-ui','TaskTitle':'Synthetic review','TaskDescription':'Synthetic task instructions','TaskCount':1},'OutputConfig':{'S3OutputPath':'s3://approved-output/review/','KmsKeyId':c['kms']}}
    team={'WorkteamName':'approved-team','WorkteamArn':c['workteam'],'WorkforceArn':p+'workforce/default','Description':'TRANSIENT_DESCRIPTION_NOT_RETAINED','MemberDefinitions':[{'CognitoMemberDefinition':{'UserPool':c['region']+'_Testpool','UserGroup':'approved-group','ClientId':'testclient'}}],'CreateDate':now,'LastUpdatedDate':now,'NotificationConfiguration':{'NotificationTopicArn':'arn:aws:sns:'+c['region']+':'+c['account']+':review-notifications'}}
    return flow,team
def queue_snapshot(stubs,c,scenario='valid'):
    stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Review/test','UserId':'MODELTEST'},{})
    if scenario in ('owner','partition'):return
    flow,team=models(c)
    if scenario=='inactive':flow['FlowDefinitionStatus']='Failed'
    if scenario=='foreign-flow':flow['FlowDefinitionArn']=flow['FlowDefinitionArn'].replace(c['account'],'000000000000')
    if scenario=='built-in':flow['HumanLoopRequestSource']={'AwsManagedHumanLoopRequestSource':'AWS/Textract/AnalyzeDocument/Forms/V1'}
    if scenario=='public-team':flow['HumanLoopConfig']['WorkteamArn']=c['workteam'].replace('private-crowd','public-crowd')
    if scenario=='foreign-ui':flow['HumanLoopConfig']['HumanTaskUiArn']=flow['HumanLoopConfig']['HumanTaskUiArn'].replace(c['account'],'000000000000')
    if scenario=='foreign-role':flow['RoleArn']=flow['RoleArn'].replace(c['account'],'000000000000')
    if scenario=='wrong-key':flow['OutputConfig']['KmsKeyId']=c['kms'].replace('12345678-','87654321-')
    if scenario=='bad-output':flow['OutputConfig']['S3OutputPath']='https://example.invalid/output'
    if scenario=='public-price':flow['HumanLoopConfig']['PublicWorkforceTaskPrice']={'AmountInUsd':{'Dollars':0,'Cents':1,'TenthFractionsOfACent':0}}
    if scenario=='stale-task':flow['HumanLoopConfig']['TaskTitle']='Changed review title'
    if scenario=='foreign-team':team['WorkteamArn']=team['WorkteamArn'].replace(c['account'],'000000000000')
    if scenario=='foreign-workforce':team['WorkforceArn']=team['WorkforceArn'].replace(c['account'],'000000000000')
    if scenario=='oidc-team':team['MemberDefinitions']=[{'OidcMemberDefinition':{'Groups':['external-group']}}]
    if scenario=='foreign-pool':team['MemberDefinitions'][0]['CognitoMemberDefinition']['UserPool']='eu-west-1_Testpool'
    if scenario=='foreign-topic':team['NotificationConfiguration']['NotificationTopicArn']=team['NotificationConfiguration']['NotificationTopicArn'].replace(c['account'],'000000000000')
    if scenario=='stale-group':team['MemberDefinitions'][0]['CognitoMemberDefinition']['UserGroup']='different-group'
    args={'FlowDefinitionName':'approved-flow'}
    if scenario=='denied-control':stubs['control'].add_client_error('describe_flow_definition',service_error_code='AccessDeniedException',expected_params=args);return
    stubs['control'].add_response('describe_flow_definition',flow,args)
    if scenario in ('inactive','foreign-flow','built-in','public-team','foreign-ui','foreign-role','wrong-key','bad-output','public-price'):return
    stubs['control'].add_response('describe_workteam',{'Workteam':team},{'WorkteamName':'approved-team'})
def loop_reply(c,state='InProgress'):
    return {'CreationTime':now,'HumanLoopStatus':state,'HumanLoopName':c['loop'],'HumanLoopArn':'arn:aws:sagemaker:'+c['region']+':'+c['account']+':human-loop/'+c['loop'],'FlowDefinitionArn':c['flow']}
def run(original,scenario,mode='snapshot'):
    global count,accepted
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};baseline=copy.deepcopy(baselines.get(c['region']));path=root/('output-'+str(count));text='{"task":"SYNTHETIC_TASK_CONTENT"}';confirmation=c['account']
    early=scenario in ('not-existing','not-approved','bad-region','bad-flow','bad-key','bad-loop','bad-input','duplicate-json','nan-json','oversize','confirmation','foreign-baseline','existing-output','existing-baseline')
    if scenario=='not-existing':c['existingCustomer']=False
    if scenario=='not-approved':c['approved']=False
    if scenario=='bad-region':c['region']='us-gov-west-1'
    if scenario=='bad-flow':c['flow']='bad'
    if scenario=='bad-key':c['kms']='bad'
    if scenario=='bad-loop':c['loop']='INVALID NAME'
    if scenario=='bad-input':text='[]'
    if scenario=='duplicate-json':text='{"a":1,"a":2}'
    if scenario=='nan-json':text='{"a":NaN}'
    if scenario=='oversize':text='{"a":"'+('x'*65536)+'"}'
    if scenario=='confirmation':confirmation='000000000000'
    if scenario=='foreign-baseline':baseline['configSha256']='wrong'
    if scenario=='existing-output':path.mkdir();(path/'keep.txt').write_text('keep')
    if scenario=='existing-baseline':path.write_text('keep')
    if not early:
        if mode=='status':
            stubs['sts'].add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Review/test','UserId':'MODELTEST'},{})
            reply=loop_reply(c,scenario);stubs['read'].add_response('describe_human_loop',reply,{'HumanLoopName':c['loop']})
        else:
            queue_snapshot(stubs,c,scenario)
            blocked=scenario in ('owner','partition','inactive','foreign-flow','built-in','public-team','foreign-ui','foreign-role','wrong-key','bad-output','public-price','foreign-team','foreign-workforce','oidc-team','foreign-pool','foreign-topic','stale-task','stale-group','denied-control')
            if mode=='start' and not blocked:
                if scenario=='existing-task':stubs['read'].add_response('describe_human_loop',loop_reply(c),{'HumanLoopName':c['loop']})
                else:
                    stubs['read'].add_client_error('describe_human_loop',service_error_code='AccessDeniedException' if scenario=='denied-name-check' else 'ResourceNotFoundException',expected_params={'HumanLoopName':c['loop']})
                    if scenario!='denied-name-check':
                        args={'HumanLoopName':c['loop'],'FlowDefinitionArn':c['flow'],'HumanLoopInput':{'InputContent':text}}
                        if scenario=='denied-start':stubs['write'].add_client_error('start_human_loop',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ECHO',expected_params=args)
                        else:stubs['write'].add_response('start_human_loop',{'HumanLoopArn':loop_reply(c)['HumanLoopArn'].replace(c['account'],'000000000000') if scenario=='wrong-returned-arn' else loop_reply(c)['HumanLoopArn']},args)
    for stub in stubs.values():stub.activate()
    successful=scenario=='valid' or mode=='status'
    try:
        try:
            if mode=='capture':r=m['capture'](c,path,Session())
            elif mode=='start':r=m['start'](c,text,baseline,confirmation,path,Session())
            elif mode=='status':r=m['status'](c,Session())
            else:r=m['snapshot'](c,Session())
        except Exception as error:
            if successful:raise
            if mode=='start':assert not (path/'ACCEPTED.json').exists()
            if scenario=='denied-start':assert 'SENSITIVE_SERVICE_ECHO' not in str(error) and error.__suppress_context__ and (path/'INTENT.json').exists()
            if early and scenario not in ('existing-output','existing-baseline'):assert not path.exists()
        else:
            assert successful,scenario+' should fail'
            assert 'TRANSIENT_DESCRIPTION_NOT_RETAINED' not in json.dumps(r)
            if mode=='capture':assert json.loads(path.read_text())==r;baselines[c['region']]=r
            elif mode=='start':
                assert r['serviceAccepted'] and not r['completionOrReviewQualityProven'];assert json.loads((path/'ACCEPTED.json').read_text())==r;assert 'SYNTHETIC_TASK_CONTENT' not in (path/'INTENT.json').read_text()+(path/'ACCEPTED.json').read_text();accepted+=1
            elif mode=='status':assert r['status']==scenario and not r['completionQualityOrAuthorizationProven']
        if scenario=='existing-output':assert (path/'keep.txt').read_text()=='keep'
        if scenario=='existing-baseline':assert path.read_text()=='keep'
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    run(c,'valid','capture');run(c,'valid','start')
    for state in ('InProgress','Completed','Failed','Stopped','Stopping'):run(c,state,'status')
for scenario in ('not-existing','not-approved','bad-region','bad-flow','bad-key','bad-loop','owner','partition','inactive','foreign-flow','built-in','public-team','foreign-ui','foreign-role','wrong-key','bad-output','public-price','foreign-team','foreign-workforce','oidc-team','foreign-pool','foreign-topic','denied-control'):run(variants[0],scenario)
for scenario in ('bad-input','duplicate-json','nan-json','oversize','confirmation','foreign-baseline','existing-output','stale-task','stale-group','existing-task','denied-name-check','denied-start','wrong-returned-arn'):run(variants[0],scenario,'start')
run(variants[0],'existing-baseline','capture')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'capturedBaselines':len(baselines),'fakeAcceptedTasks':accepted,'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
