import{metadataJsonPython,metadataIdentityPython,metadataWriteReportPython}from'./aws-metadata-reader-python.js';
import{metadataAuthorizationGuide,metadataAuthorizationPython}from'./aws-metadata-authorization.js';
export const freeTierGuide=`# Read current AWS Free Tier metadata

This SDK-only workflow reads GetFreeTierUsage and/or GetAccountPlanState. It creates no infrastructure, changes no plan, buys nothing, requests no credits and calls no account activity or upgrade operation. Select USAGE, ACCOUNT_PLAN or BOTH explicitly. No Terraform or live call runs when the package is generated.

${metadataAuthorizationGuide}

1. Confirm the exact account and approved local output/retention boundary. This finite recipe uses standard HTTPS https://freetier.us-east-1.api.aws with SigV4 signing us-east-1 and regional https://sts.us-east-1.amazonaws.com. The control region is not a filter on usage-record regions. No GovCloud/China, FIPS endpoint, organization aggregation, account switching or cryptographic-module validation is claimed.
2. In an approved Python environment install reviewed requirements and obtain temporary credentials through the approved SDK chain. Required read permissions are sts:GetCallerIdentity and freetier:GetFreeTierUsage and/or freetier:GetAccountPlanState for the selected mode. The package grants no IAM permission or access to another account. API entitlement/plan applicability and effective permissions remain independently reviewed; errors are not empty success. Do not put credentials in forms, config, command arguments or reports. Disable SDK debug/HTTP logging.
3. Run python READ-FREE-TIER.py --config FREETIER-CONFIG.json --approve-metadata-read --output NEW-APPROVED-REPORT-DIRECTORY. The complete bounded read and identity checks must succeed before the new directory is created. Existing output is never overwritten. Files request mode0600 and directory0700 on POSIX; verify actual Windows ACLs, filesystem/encryption/backups/retention yourself. No local mode bit proves a protected receiving boundary.
4. Only the selected two read operations are available. Usage follows up to the explicit page/row bounds (max20pages,1000records/request,10000retained rows), with a60second elapsed budget, bounded bytes and single-attempt network timeouts. Repeated/malformed tokens, errors, wrong account/partition, invalid numeric metadata and observable identity drift fail the read. A row/page ceiling yields an explicitly incomplete usage traversal, never an empty complete report. Increase the bounds and rerun from the beginning where appropriate; no hidden resume or unbounded retry occurs. Time checks surround calls; socket timeouts and scheduling are not a hard process-kill deadline.
5. JSON retains every returned usage record in order, including amounts, unit, service, operation, region, usageType, description and freeTierType when supplied. There is no documented immutable usage-record ID; records are not silently deduplicated and are never summed. CSV protects formula-leading text; JSON retains original strings. Missing returned fields remain missing. GetFreeTierUsage has no date-range request and returns no per-record period timestamps: actual usage is documented month-to-date and forecast is for the month, labelled as context rather than invented dates. Pagination is not an atomic billing snapshot; cross-month reads are not reconciled.
6. Account plan metadata preserves returned FREE/PAID, status, expiration and remaining-credit amount/unit; exact returned accountId must match. Missing optional credit/expiration fields are not zero. These are API observations, not independently verified credit eligibility, a promise of free infrastructure, a bill, invoice or savings model. Different units and periods are not comparable totals. Use actual invoices/CUR/Cost Explorer/contract terms and the separate TCO module for cost decisions. No other account-plan mutation is performed.
7. Review FREETIER-REPORT.json, FREETIER-USAGE.csv and FREETIER-REPORT.md, traversal completeness, request IDs and observation times. Reports include the unverified authority declaration and config digest, not credentials or raw pagination tokens. STS is checked before and after the selected reads; this detects observable identity drift but is not an atomic snapshot or independent authorization verification. Protect account IDs, usage/business metadata, balances and logs under the owner decision. Inspect/remove only newly created partial local output after a write failure; nothing needs cloud rollback because no cloud mutation occurred.

Primary references:
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_freetier_GetFreeTierUsage.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_freetier_GetAccountPlanState.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_freetier_FreeTierUsage.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/
https://docs.aws.amazon.com/general/latest/gr/billing.html
`;
export const freeTierProgram=String.raw`import argparse,csv,datetime,hashlib,io,json,math,os,re,time
from pathlib import Path
${metadataAuthorizationPython}
ENDPOINT='https://freetier.us-east-1.api.aws'
STS_ENDPOINT='https://sts.us-east-1.amazonaws.com'
MODES=('USAGE','ACCOUNT_PLAN','BOTH')
${metadataJsonPython}def validate(c):
    if not isinstance(c,dict) or c.get('mode') not in MODES:raise ValueError('Choose a listed read-only mode')
    keys={'v','region','account','mode','approved','authorization'}|({'pages','pageSize','maxRows'} if c['mode']!='ACCOUNT_PLAN' else set())
    if set(c)!=keys or c.get('v')!=1 or type(c['v']) is not int or c.get('region')!='us-east-1' or not isinstance(c.get('account'),str) or re.fullmatch(r'[0-9]{12}',c['account']) is None or c.get('approved') is not True:raise ValueError('Invalid account/region/read approval')
    for key,maximum in [('pages',20),('pageSize',1000),('maxRows',10000)] if c['mode']!='ACCOUNT_PLAN' else []:
        if type(c.get(key)) is not int or not 1<=c[key]<=maximum:raise ValueError('Invalid read bound')
    validate_authorization(c['authorization'],'free-tier',c['account'],c['region'])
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
    def checked(call,**params):
        budget();response=call(**params);budget()
        if not isinstance(response,dict) or len(encoded(response))>8388608:raise ValueError('Malformed or oversized response')
        return response
    session=(session_factory or boto3.Session)();settings=Config(region_name='us-east-1',signature_version='v4',connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'},ignore_configured_endpoint_urls=True,use_fips_endpoint=False,use_dualstack_endpoint=False)
    def client(name,url):
        api=session.client(name,region_name='us-east-1',endpoint_url=url,config=settings);clients.append(api);return api
    try:
        sts=client('sts',STS_ENDPOINT);budget();identity(sts,c['account']);budget();api=client('freetier',ENDPOINT);requests=[];records=[];pages=0;complete=None;plan=None
        def request_id(response):
            value=response.get('ResponseMetadata',{}).get('RequestId')
            if isinstance(value,str) and len(value)<=256:requests.append(value)
        if c['mode'] in ('USAGE','BOTH'):
            token=None;seen=set();total=0
            for _ in range(c['pages']):
                params={'maxResults':min(c['pageSize'],c['maxRows']-len(records))}
                if token:params['nextToken']=token
                response=checked(api.get_free_tier_usage,**params);request_id(response);rows=response.get('freeTierUsages')
                if not isinstance(rows,list) or len(rows)>params['maxResults']:raise ValueError('Malformed usage page')
                for row in rows:
                    if not isinstance(row,dict):raise ValueError('Malformed usage record')
                    for key in ('actualUsageAmount','forecastedUsageAmount','limit'):
                        if key in row and (type(row[key]) not in (int,float) or not math.isfinite(row[key])):raise ValueError('Invalid usage amount')
                    for key in ('unit','service','operation','region','usageType','freeTierType','description'):
                        if key in row and (not isinstance(row[key],str) or len(row[key])>65536):raise ValueError('Invalid usage metadata')
                    total+=len(encoded(row))
                    if total>8388608:raise ValueError('Usage records exceed8MiB')
                    records.append(row)
                pages+=1;token=response.get('nextToken')
                if token is None or token=='':complete=True;break
                if not isinstance(token,str) or len(token)>8192 or token in seen:raise ValueError('Malformed or repeated pagination token')
                seen.add(token);complete=False
                if len(records)>=c['maxRows']:break
        if c['mode'] in ('ACCOUNT_PLAN','BOTH'):
            response=checked(api.get_account_plan_state);request_id(response);plan={k:v for k,v in response.items() if k!='ResponseMetadata'}
            if plan.get('accountId')!=c['account'] or plan.get('accountPlanType') not in ('FREE','PAID') or plan.get('accountPlanStatus') not in ('NOT_STARTED','ACTIVE','EXPIRED'):raise ValueError('Unexpected account-plan identity or state')
            credit=plan.get('accountPlanRemainingCredits')
            if credit is not None and (not isinstance(credit,dict) or type(credit.get('amount')) not in (int,float) or not math.isfinite(credit['amount']) or not isinstance(credit.get('unit'),str)):raise ValueError('Invalid credit amount or unit')
        budget();identity(sts,c['account']);budget()
        result={'scope':'free-tier-metadata-v1','mode':c['mode'],'account':c['account'],'region':c['region'],'partition':'aws','apiEndpoint':ENDPOINT,'stsEndpoint':STS_ENDPOINT,'endpointProfile':'COMMERCIAL_STANDARD','operatorCryptoValidationProven':False,'observedStartedAt':started,'observedCompletedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'usage':None if c['mode']=='ACCOUNT_PLAN' else {'records':records,'recordCount':len(records),'pagesRead':pages,'pageTraversalComplete':complete,'continuationAvailable':complete is False,'recordPeriodTimestampsProvided':False,'context':'Actual usage documented month-to-date; forecast documented for the month. No per-record date range returned or requested. Records preserved as returned; no unit aggregation or deduplication.'},'accountPlan':plan,'requestIds':requests,'isBill':False,'eligibilityVerified':False,'planUpgraded':False,'authorizationGranted':False,'authorizationEvidence':authorization_evidence(c)}
        if len(encoded(result))>16777216:raise ValueError('Report exceeds16MiB')
        return result
    finally:
        for api in reversed(clients):api.close()
def output_files(result):
    buffer=io.StringIO(newline='');writer=csv.writer(buffer);fields=['service','region','operation','usageType','freeTierType','actualUsageAmount','forecastedUsageAmount','limit','unit','description'];writer.writerow(fields)
    def cell(v):return "'"+v if isinstance(v,str) and (v.lstrip().startswith(('=','+','-','@')) or v.startswith(('\t','\r','\n'))) else v
    for row in (result.get('usage') or {}).get('records',[]):writer.writerow([cell(row.get(k,'')) for k in fields])
    complete=(result.get('usage') or {}).get('pageTraversalComplete')
    md='# Free Tier metadata observation\n\nMode: '+result['mode']+'\n\nUsage traversal complete: '+str(complete)+' (None means usage not requested).\n\nUsage records retain separate units and documented month-to-date/current-month forecast context; no per-record dates or comparable total is invented. Account-plan credit metadata is separate. This is not a bill, credit eligibility decision, upgrade or authorization. Inspect JSON for original metadata and authority declarations; protect JSON/CSV/metadata under the owner retention decision.\n'
    return {'FREETIER-REPORT.json':encoded(result)+b'\n','FREETIER-USAGE.csv':buffer.getvalue().encode('utf-8'),'FREETIER-REPORT.md':md.encode('utf-8')}
${metadataWriteReportPython}def main():
    p=argparse.ArgumentParser(description='Read Free Tier usage/account-plan metadata; no plan changes');p.add_argument('--config',default='FREETIER-CONFIG.json');p.add_argument('--approve-metadata-read',action='store_true');p.add_argument('--output',required=True);args=p.parse_args();path=Path(args.config)
    if path.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    c=load(path.read_bytes())
    if Path(args.output).exists():raise ValueError('Use a new output directory')
    result=collect(c,args.approve_metadata_read);write_report(args.output,result);print('Saved bounded Free Tier metadata. Not a bill or eligibility decision; no plan changed.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Free Tier metadata read failed. Review configuration, identity, permissions, API applicability and receiving/retention decisions; no complete successful report is implied.')
`;
