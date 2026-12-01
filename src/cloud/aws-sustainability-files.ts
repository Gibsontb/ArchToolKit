export const sustainabilityGuide=`# Monthly own-account environmental estimates

1. Record the authorized caller/usage account, data owner, time window and report retention boundary. This lane filters USAGE_ACCOUNT_ID to that exact account, not an entire payer organization. Qualify actual IAM/API visibility; management-account membership alone is not proof. Required API actions are sts:GetCallerIdentity and sustainability:GetEstimatedCarbonEmissions. No IAM permissions are created here.
2. Use the standard HTTPS us-east-1 control endpoint. Returned usage regions may differ or represent global services. No FIPS, GovCloud, offering authorization or physical data-location claim is implied. Review applicable civilian/DoD/State SSP/ATO, internal DT product approvals/exceptions, classification/handling, CDM/DoDIN applicability and approved crypto path before transferring metadata. No classified inputs are requested.
3. Select start month inclusive and end month exclusive. Monthly estimates can lag usage and methodology can change. Missing periods or an empty response mean no returned data, not zero emissions or complete coverage. The exporter preserves model version, period, method and MTCO2e units. LBM and MBM are alternative accounting views and must NEVER be added together. Scope subtotals, water withdrawals and fiscal-year summaries are separate, unimplemented variants.
4. With approved Python3/current boto3 and an approved credential chain, run python SUSTAINABILITY-REPORT.py --output sustainability-report. The SDK must include the Sustainability API. Exact caller/partition guards, account filter, pagination and duplicate/conflict checks run before any output. Terraform only validates identity; terraform apply does not produce this report. JSON, long-form CSV and Markdown are written to a fresh directory; existing paths are not overwritten. A local write failure leaves an incomplete run to inspect under the handling policy.
5. Review report metadata with the owner. The API is not a point-in-time snapshot. A model change or conflicting repeated row requires a coordinated rerun, not summation. Preserve JSON as the lossless account-ID record; import CSV account identifiers as text. Do not infer bills, CPU/RAM/storage, on-prem emissions, hardware retirement, migration savings or workload authorization from environmental estimates. Keep actual TCO and inventory inputs in their separate modules.

No subscription, S3 data export, bucket, VPC endpoint, fiscal setting, organization permission or resource is created or changed. PrivateLink availability does not mean an endpoint exists. Network/API/report storage charges and actual execution-environment costs require owner review; no invented rate or savings is supplied. Reports contain billing-related account/service/region metadata. Retain and dispose under the approved records schedule; deleting reports does not alter AWS data.

https://docs.aws.amazon.com/sustainability/latest/APIReference/API_GetEstimatedCarbonEmissions.html
https://docs.aws.amazon.com/sustainability/latest/APIReference/API_TimePeriod.html
https://docs.aws.amazon.com/sustainability/latest/userguide/setting-up.html
https://docs.aws.amazon.com/sustainability/latest/userguide/vpc-interface-endpoints.html
`;
export const sustainabilityProgram=String.raw`import argparse,csv,datetime,html,json,math,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition,message):
    if not condition:raise ValueError(message)

def month(value):
    require(isinstance(value,str) and re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',value),'Invalid usage month')
    return datetime.datetime.strptime(value,'%Y-%m').replace(tzinfo=datetime.timezone.utc)

def timestamp(value):
    if isinstance(value,str):value=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    require(isinstance(value,datetime.datetime) and value.tzinfo is not None,'Invalid result timestamp')
    value=value.astimezone(datetime.timezone.utc)
    require(value.day==1 and value.hour==value.minute==value.second==value.microsecond==0,'Result is not a month boundary')
    return value

def collect(c,session=None):
    require(c.get('region')=='us-east-1' and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('approved') is True,'Invalid account/control region/approval')
    start,end=month(c.get('start')),month(c.get('end'));require(datetime.datetime(1970,1,1,tzinfo=datetime.timezone.utc)<=start<end,'Invalid ordered period')
    require(c.get('method') in ('both','lbm','mbm') and c.get('group') in ('none','service','region','service-region'),'Invalid method/group')
    metrics=[name for key,name in [('lbm','TOTAL_LBM_CARBON_EMISSIONS'),('mbm','TOTAL_MBM_CARBON_EMISSIONS')] if c['method'] in ('both',key)]
    groups=['USAGE_ACCOUNT_ID']+(['SERVICE'] if c['group'] in ('service','service-region') else [])+(['REGION'] if c['group'] in ('region','service-region') else [])
    cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'});session=session or boto3.Session()
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong account/partition')
    client=session.client('sustainability',config=cfg)
    query={'TimePeriod':{'Start':start,'End':end},'GroupBy':groups,'FilterBy':{'Dimensions':{'USAGE_ACCOUNT_ID':[c['account']]}},'EmissionsTypes':metrics,'Granularity':'MONTHLY','MaxResults':1000}
    token=None;seen=set();records={};duplicates=0
    while True:
        page=client.get_estimated_carbon_emissions(**query,**({'NextToken':token} if token else {}))
        require(isinstance(page.get('Results'),list),'Missing emissions results')
        for item in page['Results']:
            dimensions=item.get('DimensionsValues');version=item.get('ModelVersion');period=item.get('TimePeriod',{})
            require(isinstance(dimensions,dict) and set(dimensions)==set(groups) and all(isinstance(v,str) and v for v in dimensions.values()) and dimensions['USAGE_ACCOUNT_ID']==c['account'],'Foreign/malformed grouping')
            require(isinstance(version,str) and version,'Missing methodology version')
            a,b=timestamp(period.get('Start')),timestamp(period.get('End'))
            require(start<=a<b<=end and (b.year-a.year)*12+b.month-a.month==1,'Result outside query/monthly period')
            emissions=item.get('EmissionsValues');require(isinstance(emissions,dict) and set(emissions)==set(metrics),'Missing/unrequested emissions methods')
            normalized={}
            for metric,value in emissions.items():
                number=value.get('Value');unit=value.get('Unit')
                require(isinstance(number,(int,float)) and not isinstance(number,bool) and math.isfinite(number) and number>=0 and unit=='MTCO2e','Invalid emissions value/unit')
                normalized[metric]={'Value':number,'Unit':unit}
            row={'start':a.isoformat(),'endExclusive':b.isoformat(),'dimensions':dict(sorted(dimensions.items())),'modelVersion':version,'emissions':normalized}
            key=json.dumps([row['start'],row['endExclusive'],row['dimensions']],sort_keys=True)
            if key in records:require(records[key]==row,'Conflicting emissions/methodology between pages; rerun');duplicates+=1
            records[key]=row
        token=page.get('NextToken')
        if token is None:break
        require(isinstance(token,str) and 1<=len(token)<=2000 and token not in seen,'Invalid/repeated pagination token');seen.add(token)
    serialized={**query,'TimePeriod':{'Start':start.isoformat(),'End':end.isoformat()}}
    return {'account':c['account'],'controlRegion':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'query':serialized,'rowCount':len(records),'duplicateRowsIgnored':duplicates,'completeCoverageOrZeroForMissingPeriodsProven':False,'migrationSavingsOrPriceProven':False,'results':[records[key] for key in sorted(records)]}

def write_report(report,directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    (directory/'SUSTAINABILITY-REPORT.json').write_text(json.dumps(report,indent=2,ensure_ascii=False,allow_nan=False),encoding='utf8')
    columns=['account','controlRegion','retrievedAt','start','endExclusive','dimensions','modelVersion','method','value','unit']
    lines=['# Monthly environmental estimates','','Account: '+report['account'],'Control region: '+report['controlRegion'],'Retrieved: '+report['retrievedAt'],'Query: '+json.dumps(report['query'],sort_keys=True),'','LBM and MBM are separate views; never add them. Missing data is not zero. Coverage, prices and migration savings are not proven.','','| Start | End exclusive | Dimensions | Model | Method | Value | Unit |','| --- | --- | --- | --- | --- | --- | --- |']
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    with (directory/'CARBON-ESTIMATES.csv').open('x',encoding='utf8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=columns);writer.writeheader()
        for row in report['results']:
            for metric,emissions in row['emissions'].items():
                result={**{k:report[k] for k in ('account','controlRegion','retrievedAt')},**{k:row[k] for k in ('start','endExclusive','modelVersion')},'dimensions':json.dumps(row['dimensions'],sort_keys=True),'method':metric,'value':emissions['Value'],'unit':emissions['Unit']};writer.writerow(result)
                lines.append('| '+' | '.join(escape(result[k]) for k in ('start','endExclusive','dimensions','modelVersion','method','value','unit'))+' |')
    (directory/'SUSTAINABILITY-REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Read-only own-account carbon estimates');parser.add_argument('--output',default='sustainability-report');args=parser.parse_args()
    c=json.loads((Path(__file__).resolve().parent/'SUSTAINABILITY-CONFIG.json').read_text());require(not Path(args.output).exists(),'Use a fresh approved output directory')
    report=collect(c);write_report(report,args.output);print(json.dumps({'account':report['account'],'rowCount':report['rowCount'],'output':str(Path(args.output).resolve())}))
`;
