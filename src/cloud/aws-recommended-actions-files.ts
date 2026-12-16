import{metadataAuthorizationGuide,metadataAuthorizationPython}from'./aws-metadata-authorization.ts';import{metadataJsonPython,metadataIdentityPython,metadataWriteReportPython}from'./aws-metadata-reader-python.ts';
export const recommendedActionsGuide=`# Read accessible Billing and Cost Management recommended actions

This SDK-only reader calls ListRecommendedActions. It never follows nextSteps links, applies a recommendation, creates a budget/monitor, changes IAM/tax/payment settings, buys a reservation/Savings Plan or changes a subscription. Package generation makes no AWS request.

${metadataAuthorizationGuide}

1. Select ALL_ACCESSIBLE or ONE_FILTER (FEATURE, SEVERITY or TYPE; EQUALS/NOT_EQUALS; one bounded exact-value array). Only documented API categories are emitted. There is NO account, organization, resource or date-range API filter in this recipe/API request. Explicitly record the owner-approved accessible source scope before reading: results may have another accountId or omit it entirely. Verifying STS caller account does not prove every row is for that account, nor that all organization/member recommendations are visible. The report retains each row without caller-account coercion or silent filtering.
2. The standard commercial global endpoint is https://bcm-recommended-actions.us-east-1.api.aws, signing us-east-1, with regional standard https://sts.us-east-1.amazonaws.com. This is a control region, not a recommended-resource region filter. No GovCloud/China/FIPS endpoint workflow or cryptographic-module qualification is claimed. Endpoint overrides are ignored; use the approved credential chain and disable SDK debug/HTTP logging. Supply no credentials in config/CLI arguments.
3. Required core permission is bcm-recommended-actions:ListRecommendedActions plus sts:GetCallerIdentity. AWS documents additional action-specific permissions (budgets, payments, tax and other source services) to see corresponding recommendations, and a type appears only when applicable. Empty or fully paginated results therefore do NOT prove no issues, no savings opportunities, all action types accessible or organization-wide completeness. This package grants no permissions and does not access those source APIs to prove their findings.
4. Install reviewed requirements in an approved Python environment. Run python READ-RECOMMENDED-ACTIONS.py --config RECOMMENDED-ACTIONS-CONFIG.json --approve-metadata-read --output NEW-APPROVED-DIRECTORY. Unknown config fields, absent scope/handling decisions and unsupported classification fail before credentials. Caller account/partition is checked before and after. Reads are bounded by20pages/1000records per call/10000retained rows,8MiB records/16MiB report,60second elapsed budget and single-attempt socket timeouts. Repeated/malformed tokens and API errors fail, not empty success. Page/row truncation is explicitly incomplete. Budget checks surround calls, not a hard process-kill timer. Pagination/identity checks are not an atomic snapshot.
5. JSON preserves every returned record in order, including id, accountId, feature/type/severity, context, nextSteps and lastUpdatedTimeStamp as supplied. Context string-map values may carry service/source/resource/region, amounts/currency/units, links or evidence: they remain opaque original strings, not independently verified typed prices or dates. No structured organization/source-scope evidence is fabricated where absent. Timestamp strings are not normalized or guessed. No deduplication by possibly repeated/missing IDs, no sum of overlapping recommendations and no automatic TCO savings entry occurs. Next steps/links are data only, not automatically opened or executed.
6. The CSV protects formula-leading text and represents context/nextSteps as JSON, while JSON retains original metadata. Missing account IDs remain missing; record-account summaries distinguish reported IDs from absent IDs and do not establish organizational ownership. The Markdown summary links only local artifacts, never vendor-provided next steps. Do not treat AWS-reported estimated savings, cost, currency, eligibility or context as a bill, price quote, validated source evidence or additive forecast. Verify referenced source reports/terms/workload suitability with responsible owners separately before any action.
7. Complete reads are collected before a new exclusive output directory is created. Existing paths are not overwritten. POSIX requests directory0700/files0600; actual Windows ACLs, storage encryption, backups, retention and receiving-boundary suitability remain operator responsibilities. Authority declarations are retained with independentlyVerified=false/authorizationGranted=false. Protect payer/member IDs, payment/tax/cost/business/resource links and metadata. Inspect failed partial local output before disposition; no cloud rollback is needed because no cloud mutation ran.

https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_BillingAndCostManagementRecommendedActions_ListRecommendedActions.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_BillingAndCostManagementRecommendedActions_ActionFilter.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_BillingAndCostManagementRecommendedActions_RecommendedAction.html
https://docs.aws.amazon.com/cost-management/latest/userguide/billing-permissions-ref.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/Welcome.html
`;
export const recommendedActionsProgram=String.raw`import argparse,csv,datetime,hashlib,io,json,os,re,time
from pathlib import Path
${metadataAuthorizationPython}
${metadataJsonPython}ENDPOINT='https://bcm-recommended-actions.us-east-1.api.aws'
STS_ENDPOINT='https://sts.us-east-1.amazonaws.com'
def validate(c):
    if not isinstance(c,dict) or c.get('mode') not in ('ALL_ACCESSIBLE','ONE_FILTER'):raise ValueError('Choose a supported read scope')
    keys={'v','region','account','mode','approved','scopeReviewed','scopeReference','pages','pageSize','maxRows','authorization'}|({'filter'} if c['mode']=='ONE_FILTER' else set())
    if set(c)!=keys or type(c.get('v')) is not int or c['v']!=1 or c.get('region')!='us-east-1' or not isinstance(c.get('account'),str) or re.fullmatch(r'[0-9]{12}',c['account']) is None or c.get('approved') is not True or c.get('scopeReviewed') is not True:raise ValueError('Invalid caller/region/accessible scope/read decision')
    value=c.get('scopeReference')
    if not isinstance(value,str) or not 1<=len(value)<=512 or value!=value.strip() or re.search(r'[\x00-\x1f\x7f]',value):raise ValueError('Record the actual accessible-scope decision reference')
    for key,maximum in [('pages',20),('pageSize',1000),('maxRows',10000)]:
        if type(c.get(key)) is not int or not 1<=c[key]<=maximum:raise ValueError('Invalid read bound')
    if c['mode']=='ONE_FILTER':
        f=c.get('filter')
        if not isinstance(f,dict) or set(f)!={'actions'} or not isinstance(f['actions'],list) or len(f['actions'])!=1:raise ValueError('Use one documented category filter')
        a=f['actions'][0]
        if not isinstance(a,dict) or set(a)!={'key','matchOption','values'} or a.get('key') not in ('FEATURE','SEVERITY','TYPE') or a.get('matchOption') not in ('EQUALS','NOT_EQUALS') or not isinstance(a.get('values'),list) or not 1<=len(a['values'])<=20:raise ValueError('Invalid filter category/match/value list')
        if any(not isinstance(v,str) or not 1<=len(v)<=1024 for v in a['values']) or len(set(a['values']))!=len(a['values']):raise ValueError('Invalid duplicate or empty filter value')
    validate_authorization(c['authorization'],'recommended-actions',c['account'],c['region'])
    return dict(c)
def load(raw):
    if len(raw)>65536:raise ValueError('Configuration exceeds64KiB')
    return validate(json.loads(raw,object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite configuration'))))
${metadataIdentityPython}def collect(config,approved,session_factory=None,clock=time.monotonic):
    c=validate(config)
    if approved is not True:raise ValueError('Explicit metadata read approval required')
    import boto3
    from botocore.config import Config
    start=clock();started=datetime.datetime.now(datetime.timezone.utc).isoformat();clients=[]
    def budget():
        if clock()-start>60:raise ValueError('Read time budget exceeded')
    session=(session_factory or boto3.Session)();settings=Config(region_name='us-east-1',signature_version='v4',connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'},ignore_configured_endpoint_urls=True,use_fips_endpoint=False,use_dualstack_endpoint=False)
    def client(name,url):
        api=session.client(name,region_name='us-east-1',endpoint_url=url,config=settings);clients.append(api);return api
    try:
        sts=client('sts',STS_ENDPOINT);budget();identity(sts,c['account']);budget();api=client('bcm-recommended-actions',ENDPOINT);records=[];requests=[];seen=set();token=None;complete=False;pages=0;total=0
        for _ in range(c['pages']):
            params={'maxResults':min(c['pageSize'],c['maxRows']-len(records))}
            if 'filter' in c:params['filter']=c['filter']
            if token:params['nextToken']=token
            budget();response=api.list_recommended_actions(**params);budget()
            if not isinstance(response,dict) or len(encoded(response))>8388608:raise ValueError('Malformed or oversized response')
            request=response.get('ResponseMetadata',{}).get('RequestId')
            if isinstance(request,str) and len(request)<=256:requests.append(request)
            rows=response.get('recommendedActions')
            if not isinstance(rows,list) or len(rows)>params['maxResults']:raise ValueError('Malformed action page')
            for row in rows:
                if not isinstance(row,dict):raise ValueError('Malformed action record')
                for key in ('id','type','accountId','severity','feature','lastUpdatedTimeStamp'):
                    if key in row and (not isinstance(row[key],str) or len(row[key])>65536):raise ValueError('Malformed action metadata')
                if 'accountId' in row and re.fullmatch(r'[0-9]{12}',row['accountId']) is None:raise ValueError('Malformed reported account ID')
                context=row.get('context',{})
                if not isinstance(context,dict) or any(not isinstance(k,str) or not isinstance(v,str) or len(k)>65536 or len(v)>65536 for k,v in context.items()):raise ValueError('Malformed action context')
                if 'nextSteps' in row and (not isinstance(row['nextSteps'],list) or any(not isinstance(v,str) or len(v)>65536 for v in row['nextSteps'])):raise ValueError('Malformed action next steps')
                total+=len(encoded(row))
                if total>8388608:raise ValueError('Action records exceed8MiB')
                records.append(row)
            pages+=1;token=response.get('nextToken')
            if token is None or token=='':complete=True;break
            if not isinstance(token,str) or len(token)>8192 or token in seen:raise ValueError('Malformed or repeated pagination token')
            seen.add(token)
            if len(records)>=c['maxRows']:break
        budget();identity(sts,c['account']);budget()
        result={'scope':'accessible-recommended-actions-v1','callingAccount':c['account'],'region':c['region'],'partition':'aws','apiEndpoint':ENDPOINT,'stsEndpoint':STS_ENDPOINT,'endpointProfile':'COMMERCIAL_STANDARD','operatorCryptoValidationProven':False,'mode':c['mode'],'requestedFilter':c.get('filter'),'filterIndependentlyVerified':False,'sourceScope':{'basis':'Calling-principal-accessible API results; not caller-account-only or organization-complete','ownerDecisionReference':c['scopeReference'],'callingAccountIsRecordAccountConstraint':False,'organizationCompletenessVerified':False,'recordsMayHaveOtherOrMissingAccountIds':True},'observedStartedAt':started,'observedCompletedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'records':records,'recordCount':len(records),'reportedRecordAccountIds':sorted({row['accountId'] for row in records if 'accountId' in row}),'recordsWithoutReportedAccountId':sum(1 for row in records if 'accountId' not in row),'pagesRead':pages,'pageTraversalComplete':complete,'continuationAvailable':not complete,'allApplicableRecommendationsVerified':False,'requestIds':requests,'recommendationsApplied':False,'savingsAggregated':False,'isBill':False,'authorizationGranted':False,'authorizationEvidence':authorization_evidence(c)}
        if len(encoded(result))>16777216:raise ValueError('Report exceeds16MiB')
        return result
    finally:
        for api in reversed(clients):api.close()
def output_files(result):
    buffer=io.StringIO(newline='');writer=csv.writer(buffer);fields=['id','accountId','type','feature','severity','lastUpdatedTimeStamp','context','nextSteps'];writer.writerow(fields)
    def cell(v):
        if isinstance(v,(dict,list)):v=encoded(v).decode('utf-8')
        return "'"+v if isinstance(v,str) and (v.lstrip().startswith(('=','+','-','@')) or v.startswith(('\t','\r','\n'))) else v
    for row in result['records']:writer.writerow([cell(row.get(k,'')) for k in fields])
    md='# Accessible recommended-action metadata\n\nCalling account: '+result['callingAccount']+' (not a record-account filter).\n\nPage traversal complete: '+str(result['pageTraversalComplete'])+'. This does not prove all action types, applicable recommendations or organization scope accessible.\n\nInspect RECOMMENDED-ACTIONS.json for original account/source/context/links/timestamp strings and unverified authority declarations; RECOMMENDED-ACTIONS.csv protects formula-leading text. No vendor link is opened or executed, recommendations applied, savings added or bill produced. Protect all outputs under the owner decision.\n'
    return {'RECOMMENDED-ACTIONS.json':encoded(result)+b'\n','RECOMMENDED-ACTIONS.csv':buffer.getvalue().encode('utf-8'),'RECOMMENDED-ACTIONS.md':md.encode('utf-8')}
${metadataWriteReportPython}def main():
    p=argparse.ArgumentParser(description='Read accessible recommended actions; never applies an action');p.add_argument('--config',default='RECOMMENDED-ACTIONS-CONFIG.json');p.add_argument('--approve-metadata-read',action='store_true');p.add_argument('--output',required=True);a=p.parse_args();path=Path(a.config)
    if path.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    c=load(path.read_bytes())
    if Path(a.output).exists():raise ValueError('Use a new output directory')
    result=collect(c,a.approve_metadata_read);write_report(a.output,result);print('Saved accessible recommended-action metadata. Not a bill, complete organization assessment or applied action.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Recommended-actions read failed. Review configuration, caller, API/action-specific permissions, source scope and metadata handling; no complete successful report is implied.')
`;
