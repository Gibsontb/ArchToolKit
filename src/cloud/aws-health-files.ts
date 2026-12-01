export const healthGuide=`# Account Health event report for migration planning

## Access and scope
This is a read-only AWS Health API workflow, not creation of an infrastructure service. Existing AWS Business Support+, Enterprise Support or Unified Operations API access is required. AWS documents transitional/region exceptions for older Business or Enterprise On-Ramp plans; verify the actual account entitlement rather than assuming a plan name is sufficient. SubscriptionRequiredException/AccessDenied stops the report; nothing upgrades or purchases support. Console access is an alternative for manual review, not proof of API entitlement.

Terraform files only check caller identity. Run HEALTH-REPORT.py with approved Python3/current boto3 and account credentials through the approved chain. The script verifies the exact commercial account and calls only DescribeEvents for selected statuses, categories and optional Health service codes. It paginates through empty pages and rejects repeated tokens, conflicting duplicate event summaries, wrong scope/filters and malformed metadata. Exact duplicate event ARNs count once; conflicting duplicates require a fresh read because events may change during pagination. No detailed event descriptions, affected entity IDs, resource payloads, support cases or organization aggregation are requested. Event summaries can be public as well as account-specific; the report labels scope rather than claiming every event affects this account.

## Generate the report
1. Choose the authorized account, statuses/categories and optional Health API service codes. The SDK enum contains investigation, but AWS currently documents that category as unsupported; it is deliberately excluded. The API has no eventScopeCodes filter for this operation, so no fictitious scope parameter is sent.
2. Record the actual data classification/owner, permitted metadata location, civilian/DoD/State boundary/SSP/ATO, internal DT/APL/exceptions and applicable CDM/DoDIN/crypto requirements. Verify the active region using the CNAME for global.health.amazonaws.com, then select its documented us-east-1 or us-east-2 regional endpoint. Both return data, but the passive replica is eventually consistent; this script does not independently prove the selected endpoint is active. It uses an explicit regional URL with matching SDK signing region instead of the SDK's global default. No automatic failover/FIPS/GovCloud path is qualified. The control endpoint is not a workload filter or cross-boundary transfer approval.
3. Run python HEALTH-REPORT.py --output health-report. The complete read must succeed before output is created. Use a new approved directory: existing output is not overwritten. It writes HEALTH-REPORT.json, HEALTH-EVENTS.csv and HEALTH-REPORT.md, with account/query/time, event counts and selected summary columns. Account-sensitive event ARNs remain protected metadata. No credentials, messages or affected entity payloads are saved.
4. Review scheduled changes, open issues and account notices against each application wave’s service/region/time dependencies. A global/public event can matter even without account-specific impact. Resolve notices with the application/network/change owners and preserve a dated report in the project plan. This report does not automatically reschedule or approve cutover.
5. Re-run close to the pilot/cutover window and compare changes. Available closed-event history is bounded by the service; this is not a complete outage archive. Pagination is not a point-in-time snapshot, and no returned events is not proof of readiness, complete coverage or absence of issues.

## Cost, operations and retirement
Use the organization’s actual support contract/rates in the TCO module; API access can depend on a paid plan. The script never changes support subscriptions, resources, IAM, event acknowledgements or notification settings. Do not infer an infrastructure savings percentage from an event report. Endpoint failure requires approved operator investigation/failover or console review; it is not converted to an empty success.

Retain reports under the approved records schedule, reconcile any account-sensitive links before distribution and remove local copies only through the data-owner process. No AWS resource cleanup is needed because this script creates none. An output-write failure can leave an incomplete directory; treat the run as failed and use a new directory after inspection.

https://docs.aws.amazon.com/health/latest/ug/health-api.html
https://docs.aws.amazon.com/health/latest/APIReference/API_DescribeEvents.html
https://docs.aws.amazon.com/health/latest/APIReference/API_Event.html
`;
export const healthReportProgram=String.raw`import argparse,csv,datetime,json,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
def require(condition,message):
    if not condition:raise ValueError(message)
def stamp(value):
    if value is None:return None
    require(isinstance(value,datetime.datetime) and value.tzinfo is not None,'Invalid/naive event timestamp')
    return value.astimezone(datetime.timezone.utc).isoformat()
def collect(c,session=None):
    require(c.get('region') in ('us-east-1','us-east-2') and re.fullmatch(r'\d{12}',str(c.get('account',''))) and c.get('approved') is True,'Invalid account/region/approval')
    for key,allowed in [('statuses',{'open','upcoming','closed'}),('categories',{'issue','scheduledChange','accountNotification'})]:
        require(isinstance(c.get(key),list) and bool(c[key]) and len(c[key])==len(set(c[key])) and set(c[key])<=allowed,'Invalid report filter')
    require(isinstance(c.get('services'),list) and len(c['services'])<=10 and len(c['services'])==len(set(c['services'])) and all(isinstance(s,str) and re.fullmatch(r'[^\s:/]{2,30}',s) for s in c['services']),'Invalid Health service codes')
    session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    caller=session.client('sts',config=cfg).get_caller_identity();require(caller.get('Account')==c['account'] and caller.get('Arn','').startswith('arn:aws:'),'Wrong Health account/partition')
    client=session.client('health',config=cfg,endpoint_url='https://health.'+c['region']+'.amazonaws.com');query={'eventStatusCodes':c['statuses'],'eventTypeCategories':c['categories'],**({'services':c['services']} if c['services'] else {})}
    token=None;seen=set();events={};duplicates=0
    while True:
        page=client.describe_events(filter=query,maxResults=100,**({'nextToken':token} if token else {}))
        for event in page.get('events',[]):
            arn=event.get('arn','');require(isinstance(arn,str) and arn.startswith('arn:aws:health:') and ':event/' in arn,'Unexpected event ARN')
            status=event.get('statusCode');category=event.get('eventTypeCategory');service=event.get('service');region=event.get('region');scope=event.get('eventScopeCode')
            require(status in c['statuses'] and category in c['categories'] and isinstance(service,str) and re.fullmatch(r'[^\s:/]{2,30}',service) and (not c['services'] or service in c['services']),'Event outside requested filters')
            require(isinstance(region,str) and re.fullmatch(r'[a-z0-9-]{2,50}',region) and scope in ('PUBLIC','ACCOUNT_SPECIFIC'),'Unknown event region/scope')
            code=event.get('eventTypeCode');require(isinstance(code,str) and re.fullmatch(r'[a-zA-Z0-9_-]{3,100}',code),'Invalid event type code')
            item={'arn':arn,'service':service,'eventTypeCode':code,'category':category,'region':region,'scope':scope,'status':status,'startTime':stamp(event.get('startTime')),'endTime':stamp(event.get('endTime')),'lastUpdatedTime':stamp(event.get('lastUpdatedTime'))}
            if arn in events:require(events[arn]==item,'Event changed between pages; repeat the report');duplicates+=1
            events[arn]=item
        token=page.get('nextToken')
        if not token:break
        require(token not in seen,'Repeated Health pagination token');seen.add(token)
    rows=sorted(events.values(),key=lambda e:(e['region'],e['service'],e['arn']))
    return {'account':c['account'],'controlRegion':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'query':query,'eventCount':len(rows),'exactDuplicateSummariesIgnored':duplicates,'activeEndpointAndLatestDataProven':False,'readinessOrCompleteCoverageProven':False,'events':rows}
def write_report(report,directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    (directory/'HEALTH-REPORT.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    columns=['account','controlRegion','retrievedAt','arn','service','eventTypeCode','category','region','scope','status','startTime','endTime','lastUpdatedTime']
    with (directory/'HEALTH-EVENTS.csv').open('x',encoding='utf8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=columns);writer.writeheader();writer.writerows({**{key:report[key] for key in ('account','controlRegion','retrievedAt')},**event} for event in report['events'])
    def escape(value):return str(value or '').replace('|',r'\|').replace('\n',' ').replace('\r',' ')
    lines=['# AWS Health event advisory report','', 'Account: '+report['account'],'Control endpoint region: '+report['controlRegion'],'Retrieved: '+report['retrievedAt'],'Query: '+json.dumps(report['query'],sort_keys=True),'Unique events: '+str(report['eventCount']),'','Read-only summary metadata. No events is not proof of readiness or complete coverage. Active endpoint and latest data are not independently proven. Review public/global events and scheduled changes against application dependencies before cutover.','','| Service | Event type | Region | Scope | Status | Starts (UTC) | Ends (UTC) |','| --- | --- | --- | --- | --- | --- | --- |']
    lines.extend('| '+' | '.join(escape(e[k]) for k in ('service','eventTypeCode','region','scope','status','startTime','endTime'))+' |' for e in report['events'])
    (directory/'HEALTH-REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Read-only Health summaries; existing eligible API access required; no changes or support upgrade');parser.add_argument('--output',default='health-report');args=parser.parse_args()
    root=Path(__file__).resolve().parent;c=json.loads((root/'HEALTH-CONFIG.json').read_text());require(not Path(args.output).exists(),'Output directory exists; use a new approved path')
    try:report=collect(c)
    except ClientError as error:
        if error.response.get('Error',{}).get('Code')=='SubscriptionRequiredException':raise SystemExit('Existing Health API support-plan access is required. No support subscription was changed and no report was written.')
        raise
    write_report(report,args.output);print(json.dumps({'account':report['account'],'eventCount':report['eventCount'],'output':str(Path(args.output).resolve()),'readinessOrCompleteCoverageProven':False},indent=2))
`;
