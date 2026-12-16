/** Generated reader + cached real botocore Stubber, sockets/DNS blocked; no live calls. */
import{writeFile,mkdtemp}from'node:fs/promises';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{RECOMMENDED_ACTIONS_SERVICE as b}from'../src/cloud/aws-recommended-actions-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{metadataAuthorizationFixture}from'../src/testing/metadata-authorization.ts';
const out=await mkdtemp(join(WORK_TMP,'recommended-actions-reader-')),built=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true',scope_reviewed:'true',scope_reference:'TEST-ONLY accessible account and organization metadata scope review',authorization_record:JSON.stringify(metadataAuthorizationFixture('recommended-actions'))});assert.deepEqual(built.findings,[]);for(const[n,t]of Object.entries(built.files))await writeFile(join(out,n),t);await writeFile(join(out,'test.py'),String.raw`import copy,importlib.util,json,pathlib,socket
def blocked(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
import boto3,botocore
from botocore.stub import Stubber
root=pathlib.Path(__file__).parent;spec=importlib.util.spec_from_file_location('reader',root/'READ-RECOMMENDED-ACTIONS.py');reader=importlib.util.module_from_spec(spec);spec.loader.exec_module(reader);base=reader.load((root/'RECOMMENDED-ACTIONS-CONFIG.json').read_bytes());results=[]
session=boto3.Session(aws_access_key_id='SYNTHETIC_OFFLINE',aws_secret_access_key='SYNTHETIC_OFFLINE',region_name='us-east-1');model=session._session.get_service_model('bcm-recommended-actions');assert model.operation_names==['ListRecommendedActions'];assert set(model.operation_model('ListRecommendedActions').input_shape.members)=={'filter','maxResults','nextToken'};assert model.shape_for('FilterName').enum==['FEATURE','SEVERITY','TYPE'];assert model.shape_for('MatchOption').enum==['EQUALS','NOT_EQUALS'];assert model.shape_for('RecommendedAction').members['lastUpdatedTimeStamp'].type_name=='string'
probe=session.client('bcm-recommended-actions');resolved=probe._ruleset_resolver._provider.resolve_endpoint(Region='us-east-1',UseFIPS=False);assert resolved.url==reader.ENDPOINT and resolved.properties['authSchemes'][0]['signingRegion']=='us-east-1';probe.close()
caller={'Account':'123456789012','Arn':'arn:aws:sts::123456789012:assumed-role/Reviewed/session','UserId':'SYNTHETIC'}
record={'id':'reviewed-rec','accountId':'999999999999','feature':'FREE_TIER','type':'REVIEW_FREETIER_USAGE_ALERTS','severity':'WARNING','lastUpdatedTimeStamp':'AWS-ORIGINAL-NONNORMALIZED-TIMESTAMP','context':{'source':'AWS reported source','scope':'reported organization/member scope','estimatedSavings':'100.00','currency':'USD','unit':'USD/month','evidenceLink':'https://example.com/source-report'},'nextSteps':['https://example.com/review-only','Do not execute this action']}
def cfg(**changes):c=copy.deepcopy(base);c.update(changes);return c
def run(name,c,responses,first=caller,last=caller,error=None,clock=None):
    sts=session.client('sts',region_name='us-east-1',endpoint_url=reader.STS_ENDPOINT);api=session.client('bcm-recommended-actions',region_name='us-east-1',endpoint_url=reader.ENDPOINT);st=Stubber(sts);ft=Stubber(api);st.add_response('get_caller_identity',first,{})
    if last is not None:st.add_response('get_caller_identity',last,{})
    for response,params in responses:
        if isinstance(response,Exception):ft.add_client_error('list_recommended_actions',service_error_code='AccessDeniedException',service_message='SYNTHETIC_DENIED',expected_params=params)
        else:ft.add_response('list_recommended_actions',response,params)
    calls=[];closed=[]
    class Proxy:
        def client(self,name,**kwargs):
            calls.append(name);assert kwargs['region_name']=='us-east-1' and kwargs['endpoint_url']==(reader.STS_ENDPOINT if name=='sts' else reader.ENDPOINT);s=kwargs['config'];assert s.ignore_configured_endpoint_urls and s.signature_version=='v4' and s.use_fips_endpoint is False and s.use_dualstack_endpoint is False and s.retries['total_max_attempts']==1;return sts if name=='sts' else api
    st.activate();ft.activate();sc=sts.close;ac=api.close;sts.close=lambda:(closed.append('sts'),sc())[1];api.close=lambda:(closed.append('bcm-recommended-actions'),ac())[1]
    try:
        try:result=reader.collect(c,True,session_factory=Proxy,**({'clock':clock} if clock else {}))
        except Exception as ex:
            if error is None:raise
            assert error in str(ex),(name,str(ex));result=None
        else:assert error is None,name
        st.assert_no_pending_responses();ft.assert_no_pending_responses();assert set(closed)==set(calls);results.append({'case':name,'passed':True,'requestedClients':calls,'runtimeClientsClosed':closed});return result
    finally:st.deactivate();ft.deactivate();sc();ac()
unknown={k:v for k,v in record.items() if k!='accountId'};unknown['id']='=SYNTHETIC_FORMULA';unknown['context']={**record['context'],'currency':'EUR','unit':'EUR/year','estimatedSavings':'200.00'}
r=run('accessible-other-account-and-missing-account-preserve-context-links-units-timestamp',cfg(),[({'recommendedActions':[record,unknown]},{'maxResults':100})]);assert r['records']==[record,unknown];assert r['reportedRecordAccountIds']==['999999999999'] and r['recordsWithoutReportedAccountId']==1;assert r['callingAccount']=='123456789012';assert r['sourceScope']['callingAccountIsRecordAccountConstraint'] is False and r['allApplicableRecommendationsVerified'] is False;assert r['savingsAggregated'] is False and r['recommendationsApplied'] is False;files=reader.output_files(r);assert b"'=SYNTHETIC_FORMULA" in files['RECOMMENDED-ACTIONS.csv'];assert json.loads(files['RECOMMENDED-ACTIONS.json'])['records'][1]['id']=='=SYNTHETIC_FORMULA';assert 'https://example.com' not in files['RECOMMENDED-ACTIONS.md'].decode();reader.write_report(root/'new-report',r)
try:reader.write_report(root/'new-report',r);raise AssertionError('Overwrite allowed')
except FileExistsError:pass
for key,value in [('FEATURE','FREE_TIER'),('SEVERITY','WARNING'),('TYPE','REVIEW_FREETIER_USAGE_ALERTS')]:
    for match in ['EQUALS','NOT_EQUALS']:
        f={'actions':[{'key':key,'matchOption':match,'values':[value]}]};response_record={**record,{ 'FEATURE':'feature','SEVERITY':'severity','TYPE':'type'}[key]:value if match=='EQUALS' else {'FEATURE':'BUDGETS','SEVERITY':'INFO','TYPE':'CREATE_BUDGET'}[key]};r=run('filter-'+key+'-'+match,cfg(mode='ONE_FILTER',filter=f),[({'recommendedActions':[response_record]},{'maxResults':100,'filter':f})]);assert r['requestedFilter']==f and r['records']==[response_record]
r=run('empty-page-and-duplicate-records-not-silently-deduplicated',cfg(),[({'recommendedActions':[],'nextToken':'next'},{'maxResults':100}),({'recommendedActions':[record,record]},{'maxResults':100,'nextToken':'next'})]);assert r['pageTraversalComplete'] is True and r['recordCount']==2
r=run('page-ceiling-explicit-incomplete',cfg(pages=1),[({'recommendedActions':[record],'nextToken':'next'},{'maxResults':100})]);assert r['pageTraversalComplete'] is False
r=run('row-ceiling-bounds-request-explicit-incomplete',cfg(maxRows=1),[({'recommendedActions':[record],'nextToken':'next'},{'maxResults':1})]);assert r['recordCount']==1 and r['continuationAvailable'] is True
run('repeated-token-fails',cfg(),[({'recommendedActions':[],'nextToken':'same'},{'maxResults':100}),({'recommendedActions':[],'nextToken':'same'},{'maxResults':100,'nextToken':'same'})],last=None,error='pagination token')
run('wrong-caller-account-before-service',cfg(),[],first={**caller,'Account':'999999999999'},last=None,error='caller account')
run('wrong-caller-partition-before-service',cfg(),[],first={**caller,'Arn':'arn:aws-us-gov:sts::123456789012:assumed-role/Reviewed/session'},last=None,error='caller account')
run('observable-caller-drift-fails',cfg(),[({'recommendedActions':[]},{'maxResults':100})],last={**caller,'Account':'999999999999'},error='caller account')
run('api-denied-not-empty-success',cfg(),[(Exception(),{'maxResults':100})],last=None,error='SYNTHETIC_DENIED')
ticks=[0]
def expired():ticks[0]+=1;return 61 if ticks[0]>=5 else 0
run('elapsed-budget-after-read-fails',cfg(),[({'recommendedActions':[]},{'maxResults':100})],last=None,error='time budget',clock=expired)
def no_credentials():raise AssertionError('Credentials accessed before validation')
negatives=[{'region':'us-gov-east-1'},{'mode':'APPLY'},{'scopeReviewed':False},{'scopeReference':''},{'authorization':{}},{'pages':True},{'maxRows':10001},{'accountId':'123456789012'},{'dateFrom':'2026-01-01'},{'mode':'ONE_FILTER','filter':{'actions':[{'key':'ACCOUNT_ID','matchOption':'EQUALS','values':['123456789012']}]}},{'mode':'ONE_FILTER','filter':{'actions':[{'key':'TYPE','matchOption':'CONTAINS','values':['x']}]}},{'mode':'ONE_FILTER','filter':{'actions':[{'key':'TYPE','matchOption':'EQUALS','values':['x','x']}]}}]
for changes in negatives:
    try:reader.collect(cfg(**changes),True,session_factory=no_credentials);raise AssertionError('Invalid configuration accepted')
    except ValueError:pass
try:reader.collect(cfg(),False,session_factory=no_credentials);raise AssertionError('Runtime approval omitted')
except ValueError:pass
(root/'report.json').write_text(json.dumps({'botocore':botocore.__version__,'boto3':boto3.__version__,'cases':results,'preCredentialNegativeCases':len(negatives)+1,'sdkOperations':model.operation_names,'endpoint':reader.ENDPOINT,'sdkRulesetExact':True,'callerAccountNotRecordRestriction':True,'otherAndMissingAccountPreserved':True,'noSummedOverlappingSavings':True,'originalContextLinksUnitsTimestampPreserved':True,'csvFormulaProtectedJsonOriginal':True,'exclusiveOutput':True,'networkBlocked':True,'liveAwsCalls':0},indent=2));print('PASS '+str(len(results))+' real Stubber cases +'+str(len(negatives)+1)+'precredential guards')
`);const python=process.env.ATK_TEST_PYTHON??process.env.PYTHON_PATH;assert.ok(python,'Set reviewed bundled Python path');const result=spawnSync(python,[join(out,'test.py')],{encoding:'utf8',timeout:60000,env:{...process.env,PYTHONPATH:resolve(WORK_TMP,'aws-sdk-endpoint-check'),AWS_EC2_METADATA_DISABLED:'true',AWS_CONFIG_FILE:join(out,'empty-config'),AWS_SHARED_CREDENTIALS_FILE:join(out,'empty-credentials')},windowsHide:true});await writeFile(join(out,'run.log'),(result.stdout??'')+(result.stderr??''));assert.equal(result.status,0,result.stderr||result.stdout);console.log(result.stdout);console.log(out);
