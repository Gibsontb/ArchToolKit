/** Real cached botocore Stubber, generated reader assets; sockets/DNS blocked. No AWS calls. */
import{readFile,writeFile,mkdtemp}from'node:fs/promises';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{AWS_FREETIER_SERVICE as b}from'../src/cloud/aws-freetier-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{metadataAuthorizationFixture}from'../src/testing/metadata-authorization.ts';
const out=await mkdtemp(join(WORK_TMP,'freetier-reader-')),built=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true',authorization_record:JSON.stringify(metadataAuthorizationFixture('free-tier')),mode:'BOTH'});assert.deepEqual(built.findings,[]);for(const[n,t]of Object.entries(built.files))await writeFile(join(out,n),t);await writeFile(join(out,'test.py'),String.raw`import copy,datetime,importlib.util,json,math,pathlib,socket,sys
def blocked(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
root=pathlib.Path(__file__).parent;spec=importlib.util.spec_from_file_location('reader',root/'READ-FREE-TIER.py');reader=importlib.util.module_from_spec(spec);spec.loader.exec_module(reader);base=reader.load((root/'FREETIER-CONFIG.json').read_bytes());results=[]
session=boto3.Session(aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE',region_name='us-east-1')
model=session._session.get_service_model('freetier');assert {'GetFreeTierUsage','GetAccountPlanState'}<=set(model.operation_names);assert set(model.operation_model('GetFreeTierUsage').input_shape.members)=={'filter','maxResults','nextToken'};assert not any('date' in k.lower() or 'period' in k.lower() for k in model.shape_for('FreeTierUsage').members)
probe=session.client('freetier');legacy_meta_endpoint=probe.meta.endpoint_url;resolved=probe._ruleset_resolver._provider.resolve_endpoint(Region='us-east-1',UseFIPS=False);assert resolved.url==reader.ENDPOINT;assert resolved.properties['authSchemes'][0]['signingRegion']=='us-east-1';probe.close()
caller={'Account':'123456789012','Arn':'arn:aws:sts::123456789012:assumed-role/Reviewed/session','UserId':'SYNTHETIC'}
record={'service':'Amazon EC2','operation':'RunInstances','usageType':'BoxUsage','region':'us-west-2','actualUsageAmount':0.0,'forecastedUsageAmount':1.5,'limit':750.0,'unit':'Hrs','description':'Synthetic record','freeTierType':'12 Months Free'}
credit={'accountId':'123456789012','accountPlanType':'FREE','accountPlanStatus':'ACTIVE','accountPlanRemainingCredits':{'amount':0.0,'unit':'USD'},'accountPlanExpirationDate':datetime.datetime(2027,1,1,tzinfo=datetime.timezone.utc)}
def config(mode='BOTH',**changes):
    c=copy.deepcopy(base);c['mode']=mode
    if mode=='ACCOUNT_PLAN':
        for k in ('pages','pageSize','maxRows'):c.pop(k)
    c.update(changes);return c
def run(name,c,responses,expected=None,first=caller,last=caller,error=None,clock=None):
    sts=session.client('sts',region_name='us-east-1',endpoint_url=reader.STS_ENDPOINT);api=session.client('freetier',region_name='us-east-1',endpoint_url=reader.ENDPOINT);st=Stubber(sts);ft=Stubber(api);st.add_response('get_caller_identity',first,{})
    if last is not None:st.add_response('get_caller_identity',last,{})
    for method,response,params in responses:
        if isinstance(response,Exception):ft.add_client_error(method,service_error_code='AccessDeniedException',service_message='SYNTHETIC_ERROR',expected_params=params)
        else:ft.add_response(method,response,params)
    calls=[];closed=[]
    class Proxy:
        def client(self,name,**kwargs):
            calls.append(name);assert kwargs['region_name']=='us-east-1';assert kwargs['endpoint_url']==(reader.STS_ENDPOINT if name=='sts' else reader.ENDPOINT);cfg=kwargs['config'];assert cfg.signature_version=='v4' and cfg.ignore_configured_endpoint_urls and cfg.use_fips_endpoint is False and cfg.use_dualstack_endpoint is False and cfg.retries['total_max_attempts']==1;return sts if name=='sts' else api
    st.activate();ft.activate()
    original_sts_close=sts.close;original_api_close=api.close
    sts.close=lambda:(closed.append('sts'),original_sts_close())[1];api.close=lambda:(closed.append('freetier'),original_api_close())[1]
    try:
        try:result=reader.collect(c,True,session_factory=Proxy,**({'clock':clock} if clock else {}))
        except Exception as ex:
            if error is None:raise
            assert error in str(ex),(name,str(ex));result=None
        else:
            assert error is None,name
            if expected:expected(result)
        st.assert_no_pending_responses();ft.assert_no_pending_responses();assert 'sts' in closed;assert ('freetier' in closed)==('freetier' in calls)
        results.append({'case':name,'passed':True,'requestedClients':calls,'runtimeClientsClosed':closed});return result
    finally:st.deactivate();ft.deactivate();original_sts_close();original_api_close()
usage={'freeTierUsages':[record,{**record,'service':'=SYNTHETIC_FORMULA','actualUsageAmount':2.0,'unit':'GB-Mo'}]}
r=run('both-preserves-units-zero-credits-expiration',config(),[('get_free_tier_usage',usage,{'maxResults':100}),('get_account_plan_state',credit,{})]);assert r['usage']['recordCount']==2 and r['usage']['records']==usage['freeTierUsages'];assert r['accountPlan']['accountPlanRemainingCredits']=={'amount':0.0,'unit':'USD'};assert r['isBill'] is False and r['eligibilityVerified'] is False;assert 'total' not in r['usage'];assert not r['usage']['recordPeriodTimestampsProvided'];assert r['authorizationEvidence']['authorizationGranted'] is False
files=reader.output_files(r);assert b"'=SYNTHETIC_FORMULA" in files['FREETIER-USAGE.csv'];assert json.loads(files['FREETIER-REPORT.json'])['usage']['records'][1]['service']=='=SYNTHETIC_FORMULA';reader.write_report(root/'new-report',r)
try:reader.write_report(root/'new-report',r);raise AssertionError('Overwrite allowed')
except FileExistsError:pass
run('usage-empty-intermediate-page-and-repeat-record-preserved',config('USAGE'),[('get_free_tier_usage',{'freeTierUsages':[],'nextToken':'first'},{'maxResults':100}),('get_free_tier_usage',{'freeTierUsages':[record,record]},{'maxResults':100,'nextToken':'first'})],lambda r:((r['usage']['pageTraversalComplete'] is True and len(r['usage']['records'])==2) or (_ for _ in ()).throw(AssertionError())))
run('paid-plan-optional-credit-absent-not-zero',config('ACCOUNT_PLAN'),[('get_account_plan_state',{'accountId':'123456789012','accountPlanType':'PAID','accountPlanStatus':'ACTIVE'}, {})],lambda r:('accountPlanRemainingCredits' not in r['accountPlan'] and r['usage'] is None) or (_ for _ in ()).throw(AssertionError()))
run('page-ceiling-labelled-incomplete',config('USAGE',pages=1),[('get_free_tier_usage',{'freeTierUsages':[record],'nextToken':'next'},{'maxResults':100})],lambda r:(r['usage']['pageTraversalComplete'] is False) or (_ for _ in ()).throw(AssertionError()))
run('row-ceiling-bounds-request-and-labels-incomplete',config('USAGE',maxRows=1),[('get_free_tier_usage',{'freeTierUsages':[record],'nextToken':'next'},{'maxResults':1})],lambda r:(r['usage']['recordCount']==1 and r['usage']['pageTraversalComplete'] is False) or (_ for _ in ()).throw(AssertionError()))
run('repeated-token-fails',config('USAGE'),[('get_free_tier_usage',{'freeTierUsages':[],'nextToken':'same'},{'maxResults':100}),('get_free_tier_usage',{'freeTierUsages':[],'nextToken':'same'},{'maxResults':100,'nextToken':'same'})],last=None,error='pagination token')
run('wrong-caller-account-no-service-request',config('USAGE'),[],first={**caller,'Account':'999999999999'},last=None,error='caller account')
run('wrong-caller-partition-no-service-request',config('USAGE'),[],first={**caller,'Arn':'arn:aws-us-gov:sts::123456789012:assumed-role/Reviewed/session'},last=None,error='caller account')
run('account-plan-owner-mismatch-fails',config('ACCOUNT_PLAN'),[('get_account_plan_state',{**credit,'accountId':'999999999999'}, {})],last=None,error='account-plan identity')
run('observable-caller-drift-fails',config('USAGE'),[('get_free_tier_usage',{'freeTierUsages':[]},{'maxResults':100})],last={**caller,'Account':'999999999999'},error='caller account')
run('access-denied-is-not-empty-success',config('ACCOUNT_PLAN'),[('get_account_plan_state',Exception(),{})],last=None,error='SYNTHETIC_ERROR')
run('nonfinite-usage-fails',config('USAGE'),[('get_free_tier_usage',{'freeTierUsages':[{**record,'actualUsageAmount':float('nan')}]},{'maxResults':100})],last=None,error='Out of range float')
ticks=[0]
def expired():ticks[0]+=1;return 61 if ticks[0]>=5 else 0
run('elapsed-budget-after-service-call-fails',config('USAGE'),[('get_free_tier_usage',{'freeTierUsages':[]},{'maxResults':100})],last=None,error='time budget',clock=expired)
def no_credentials():raise AssertionError('Credentials accessed before validation')
for changes in [{'region':'us-gov-east-1'},{'mode':'UPGRADE'},{'pages':True},{'maxRows':10001},{'dateFrom':'2026-01-01'},{'authorization':{}},{'v':True}]:
    try:reader.collect({**config(),**changes},True,session_factory=no_credentials);raise AssertionError('Invalid config accepted')
    except ValueError:pass
try:reader.collect(config(),False,session_factory=no_credentials);raise AssertionError('Approval omitted')
except ValueError:pass
(root/'report.json').write_text(json.dumps({'botocore':botocore.__version__,'boto3':boto3.__version__,'cases':results,'preCredentialNegativeCases':8,'actualSdkModelOperations':model.operation_names,'endpoint':reader.ENDPOINT,'sdkEndpointModelExact':True,'legacySdkMetaEndpoint':legacy_meta_endpoint,'endpointNote':'Ruleset and primary docs use api.aws; legacy client.meta endpoint can show amazonaws.com. Runtime explicitly pins primary api.aws and standard region/signature. No live reachability claim.','inputDateFieldsSupported':False,'csvFormulaTextProtectedJsonOriginal':True,'outputExclusive':True,'networkBlocked':True,'liveAwsCalls':0},indent=2));print('PASS '+str(len(results))+' real Stubber cases +8precredential guards')
`);const python=process.env.ATK_TEST_PYTHON??process.env.PYTHON_PATH;assert.ok(python,'Set reviewed bundled Python path');const result=spawnSync(python,[join(out,'test.py')],{encoding:'utf8',timeout:60000,env:{...process.env,PYTHONPATH:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true',AWS_CONFIG_FILE:join(out,'empty-config'),AWS_SHARED_CREDENTIALS_FILE:join(out,'empty-credentials')},windowsHide:true});await writeFile(join(out,'run.log'),(result.stdout??'')+(result.stderr??''));assert.equal(result.status,0,result.stderr||result.stdout);console.log(result.stdout);console.log(out);
