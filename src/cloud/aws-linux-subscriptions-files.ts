export const linuxSubscriptionsGuide=`# Inspect approved existing Linux subscription discovery

This report reads existing License Manager Linux Subscriptions discovery for 1–20 exact EC2 instance IDs in one account/source region, through one approved home region. It does not enable discovery, register a provider, retrieve RHSM/Secrets Manager credentials, scan accounts, buy subscriptions, change settings or grant license/BYOL/migration rights. Traditional License Manager configurations and Windows/AD user subscriptions are separate APIs.

1. Approve the expected querying/instance-owner account, exact instance IDs, home/source regions, identity/subscription metadata disclosure and local retention. Use an existing approved short-lived AWS credential session outside the toolkit. Both regions must be one of the four reviewed US commercial regions; this is no GovCloud/FIPS/ATO/CMVP claim.
2. Discovery must already be Enabled and Successful or Completed; the approved home region must appear in HomeRegions, the source region in SourceRegions, and Organizations integration must be Disabled. The reader stops otherwise and makes no discovery/settings change. It reads settings only to verify these conditions, without retaining raw settings, org data or status messages.
3. Your approved IAM policy requires license-manager-linux-subscriptions:GetServiceSettings and license-manager-linux-subscriptions:ListLinuxSubscriptionInstances. These actions have no resource-level IAM scope (Resource *); request filters are not authorization boundaries. Approve that disclosure permission separately; the reader does not install an IAM policy. GetCallerIdentity checks the querying account but cannot prove authorization or least privilege.
4. Run python READ-LINUX-SUBSCRIPTIONS.py --config LINUX-SUBSCRIPTIONS-CONFIG.json --output fresh-subscriptions.json using approved Python and requirements.txt. STS and service endpoints are pinned to the home region, SigV4, one attempt, no endpoint overrides/dual-stack. The request has exact equals AccountID, Region and InstanceID filters, 100 records/page, at most 10 pages. All returned ownership/region/IDs are rechecked; repeated/invalid tokens, foreign rows and conflicting duplicates stop with no verified report. Identical duplicates count once. A fresh file is created exclusively, and failures print no raw service errors.
5. The report keeps only approved instance subscription fields, product/usage provenance and discovery/provider timestamps. Missing IDs are explicitly unknown, not zero-cost, unlicensed, stopped or absent. This API describes discovered running EC2 instances with commercial subscriptions. Discovery is eventually consistent: initial discovery can take 36 hours; new instances up to 12 hours. LastUpdatedTime/provider sync timestamps can be absent or stale; validate against current EC2, billing and vendor records separately. Dual-subscription/provider flags are observations, not entitlement determinations.
6. For the separate TCO workflow, obtain current regional instance/software usage-operation and product-code rates or vendor quotes, subscription/contract coverage, support and transfer costs, usage hours, billing period/currency and destination licensing rights. Do not sum subscription observations into instance counts twice, treat an empty/missing row as free, or infer BYOL/license mobility or guaranteed cloud savings. This package changes no TCO inputs or inventory and moves no data.
7. Retain/delete the local report under approved records/privacy/classification rules. There is no deployment rollback; existing discovery remains unchanged. Full migration, rights review, operating procedures and live acceptance remain separate.

References:
- https://docs.aws.amazon.com/license-manager-linux-subscriptions/latest/APIReference/API_ListLinuxSubscriptionInstances.html
- https://docs.aws.amazon.com/license-manager-linux-subscriptions/latest/APIReference/API_GetServiceSettings.html
- https://docs.aws.amazon.com/license-manager/latest/userguide/linux-subscriptions.html
- https://docs.aws.amazon.com/service-authorization/latest/reference/list_license-manager-linux-subscriptions.html
- https://docs.aws.amazon.com/general/latest/gr/licensemanager.html
`;
export const linuxSubscriptionsProgram=String.raw`import argparse,json,re,sys
from datetime import datetime,timezone
from pathlib import Path
import boto3
from botocore.config import Config
REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
FIELDS=('AmiId','InstanceType','OsVersion','SubscriptionName','UsageOperation','DualSubscription','RegisteredWithSubscriptionProvider','LastUpdatedTime','SubscriptionProviderCreateTime','SubscriptionProviderUpdateTime')
def require(ok):
    if not ok:raise ValueError('Subscription verification failed')
def unique(pairs):
    result={}
    for key,value in pairs:require(key not in result);result[key]=value
    return result
def validate(c):
    require(type(c) is dict and set(c)=={'homeRegion','sourceRegion','account','instances','approved'})
    require(type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']) and c['approved'] is True)
    require(type(c['homeRegion']) is str and c['homeRegion'] in REGIONS and type(c['sourceRegion']) is str and c['sourceRegion'] in REGIONS)
    ids=c['instances'];require(type(ids) is list and 1<=len(ids)<=20 and all(type(v) is str and re.fullmatch(r'i-(?:[0-9a-f]{8}|[0-9a-f]{17})',v) for v in ids) and len(set(ids))==len(ids));return c
def load_config(file):
    with Path(file).open('rb') as stream:raw=stream.read(8193)
    require(len(raw)<=8192);return validate(json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in()).throw(ValueError('Invalid constant'))))
def make_clients(c,session_factory=None):
    validate(c);s=(session_factory or boto3.Session)();region=c['homeRegion'];cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:s.client(name,region_name=region,endpoint_url='https://'+name+'.'+region+'.amazonaws.com',config=cfg) for name in ('sts','license-manager-linux-subscriptions')}
def text(v):require(type(v) is str and len(v)<=2048 and not any(ord(ch)<32 or ord(ch)==127 for ch in v));return v
def check_settings(c,s):
    require(type(s) is dict and s.get('LinuxSubscriptionsDiscovery')=='Enabled' and s.get('Status') in ('Successful','Completed'))
    homes=s.get('HomeRegions');settings=s.get('LinuxSubscriptionsDiscoverySettings');require(type(homes) is list and 1<=len(homes)<=100 and all(type(v) is str and 1<=len(v)<=100 for v in homes) and c['homeRegion'] in homes and type(settings) is dict)
    sources=settings.get('SourceRegions');require(settings.get('OrganizationIntegration')=='Disabled' and type(sources) is list and 1<=len(sources)<=100 and all(type(v) is str and 1<=len(v)<=100 for v in sources) and c['sourceRegion'] in sources)
def inspect(c,api):
    validate(c);identity=api['sts'].get_caller_identity();require(type(identity) is dict and identity.get('Account')==c['account'])
    service=api['license-manager-linux-subscriptions'];check_settings(c,service.get_service_settings());rows={};tokens=set();token=None;pages=0
    filters=[{'Name':'AccountID','Operator':'equals','Values':[c['account']]},{'Name':'Region','Operator':'equals','Values':[c['sourceRegion']]},{'Name':'InstanceID','Operator':'equals','Values':c['instances']}]
    for page in range(10):
        request={'Filters':filters,'MaxResults':100}
        if token is not None:request['NextToken']=token
        result=service.list_linux_subscription_instances(**request);pages+=1;require(type(result) is dict and type(result.get('Instances')) is list and len(result['Instances'])<=100)
        for row in result['Instances']:
            require(type(row) is dict and row.get('AccountID')==c['account'] and row.get('Region')==c['sourceRegion'] and type(row.get('InstanceID')) is str and row['InstanceID'] in c['instances'])
            item={'AccountID':c['account'],'Region':c['sourceRegion'],'InstanceID':row['InstanceID']}
            for field in FIELDS:
                if field in row:item[field]=text(row[field])
            if 'Status' in row:item['Status']=text(row['Status'])
            if 'ProductCode' in row:
                values=row['ProductCode'];require(type(values) is list and len(values)<=20);item['ProductCode']=[text(v) for v in values]
            key=row['InstanceID'];require(key not in rows or rows[key]==item);rows[key]=item
        token=result.get('NextToken')
        if token is None:break
        require(type(token) is str and 1<=len(token)<=16384 and token not in tokens);tokens.add(token)
    require(token is None)
    return {'account':c['account'],'homeRegion':c['homeRegion'],'sourceRegion':c['sourceRegion'],'observedAt':datetime.now(timezone.utc).isoformat(),'requestedInstanceCount':len(c['instances']),'discoveredInstanceCount':len(rows),'missingInstanceIds':[v for v in c['instances'] if v not in rows],'missingMeaning':'unknown-not-zero-cost-or-unlicensed','pages':pages,'licensingRightsVerified':False,'ratesIncluded':False,'eventuallyConsistent':True,'instances':[rows[v] for v in c['instances'] if v in rows]}
def run(config,output,session_factory=None):
    c=load_config(config);target=Path(output);require(not target.exists());result=inspect(c,make_clients(c,session_factory))
    with target.open('x',encoding='utf-8') as stream:json.dump(result,stream,indent=2);stream.write('\n')
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument('--config',required=True);p.add_argument('--output',required=True);args=p.parse_args()
    try:run(args.config,args.output)
    except Exception:print('Subscription verification failed; no verified report produced. Review approved scope, discovery state and access.',file=sys.stderr);return 1
    print('Discovery snapshot saved; missing data, rates and licensing rights require independent review.');return 0
if __name__=='__main__':raise SystemExit(main())
`;
