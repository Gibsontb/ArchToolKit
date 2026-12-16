export const userSubscriptionsGuide=`# Read one existing user-subscription instance

This finite workflow lists an exact existing EC2 instance providing License Manager user-based subscriptions in one reviewed US commercial region/account and existing AWS Managed Microsoft AD directory. It does not list users, user associations or product subscriptions, buy licenses, launch instances, register directories, fetch secrets, configure RDS/RDP/SSM or infer entitlement from Windows license-included, TCO or AD selections. Self-managed AD and other regions are outside this reader.

1. Existing subscription setup is an owner prerequisite: eligible product/AMI, regional registered identity provider, network/DNS/SSM instance profile and subscription configuration must already exist. Per-user subscriptions and EC2 Windows licenses are separate charges/rights. Review product eligibility and current prices separately. No setup or entitlement is established by exporting this package. This standard commercial-endpoint reader is not qualified for GovCloud, required FIPS endpoints, validated cryptographic-module requirements or classified data. Execution rejects AWS_USE_FIPS_ENDPOINT=true before creating clients; do not override a required host policy to run it. Offline preparation remains available.
2. Review exact querying/owner account, instance ID, existing Managed Microsoft AD directory ID, regional scope, metadata disclosure and local retention. The exported ownerScopeReviewed value is only an owner declaration; authorizationGranted and independentlyVerified remain false. AWS IAM and current returned bindings are checked during an explicit execution, not approved by this tool. Use approved short-lived credentials outside this package; no credentials or secret receiver are included. This reader requests only the bundled SDK model's InstanceId eq filter and verifies returned owner/directory before releasing output. The current user guide also describes ActiveDirectoryId filtering; broader directory listing is outside this finite reader. Missing verification fields fail closed, including shared-directory mismatches. Query filters are not IAM authorization boundaries.
3. Required read permission is license-manager-user-subscriptions:ListInstances (Resource * in the service authorization reference), plus STS GetCallerIdentity. It reads no directory or user APIs. STS verifies caller account, not least privilege, product rights or record freshness.
4. Run python READ-USER-SUBSCRIPTIONS.py --config USER-SUBSCRIPTIONS-CONFIG.json first. This default is OFFLINE preparation only: it validates the exact config and reports readiness without creating clients, consulting credentials or making network calls. LIST-INSTANCES-REQUEST.json contains the initial modeled request.
5. Only after owner approval, run python READ-USER-SUBSCRIPTIONS.py --config USER-SUBSCRIPTIONS-CONFIG.json --execute --output fresh-instance-report.json. Endpoints are pinned to the reviewed commercial region, SigV4, one attempt, no configured endpoint override. The reader checks STS, requests all pages (100/page), rejects repeated tokens and conflicting duplicate records, and withholds the entire report on a 10,000-page safety limit. It never silently returns a truncated success. Identical records count once. A fresh output is created exclusively; existing output is not overwritten.
6. Output contains only the approved instance ID, owner account, status, products and optional last-status-check date. StatusMessage and all AD settings, users, usernames, domain names, credentials and raw responses are excluded. Neither console output nor errors log result records, AWS response text or pagination tokens. Empty results mean unknown/not observed under this exact query, NOT no charges, unlicensed, stopped or absent. Records may be eventually consistent; independently verify current EC2, subscription and billing facts. Retain/delete the local report under owner policy; it is not a pricing/TCO input or migration grant.

No AWS resources change, so there is no deployment rollback. Live access, service eligibility, actual subscription correctness and operational acceptance remain owner tasks.

References:
- https://docs.aws.amazon.com/license-manager-user-subscriptions/latest/APIReference/API_ListInstances.html
- https://docs.aws.amazon.com/license-manager-user-subscriptions/latest/APIReference/API_Filter.html
- https://docs.aws.amazon.com/license-manager/latest/userguide/user-based-subscriptions.html
- https://docs.aws.amazon.com/license-manager/latest/userguide/user-based-subscriptions-getting-started.html
- https://docs.aws.amazon.com/service-authorization/latest/reference/list_license-manager-user-subscriptions.html
- https://docs.aws.amazon.com/general/latest/gr/licensemanager.html
`;
export const userSubscriptionsProgram=String.raw`import argparse,json,os,re,sys
from datetime import datetime,timezone
from pathlib import Path
import boto3
from botocore.config import Config
REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
def require(ok):
    if not ok:raise ValueError('User subscription verification failed')
def unique(pairs):
    result={}
    for k,v in pairs:require(k not in result);result[k]=v
    return result
def validate(c):
    require(type(c) is dict and set(c)=={'region','account','instance','directory','ownerScopeReviewed','authorizationGranted','independentlyVerified'})
    require(type(c['region']) is str and c['region'] in REGIONS and c['ownerScopeReviewed'] is True and c['authorizationGranted'] is False and c['independentlyVerified'] is False)
    for k,pattern in [('account',r'[0-9]{12}'),('instance',r'i-(?:[0-9a-f]{8}|[0-9a-f]{17})'),('directory',r'd-[0-9a-f]{10}')]:require(type(c[k]) is str and re.fullmatch(pattern,c[k]))
    return c
def load_config(file):
    with Path(file).open('rb') as stream:raw=stream.read(8193)
    require(len(raw)<=8192)
    return validate(json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in()).throw(ValueError('Invalid constant'))))
def request(c,token=None):
    validate(c);r={'Filters':[{'Attribute':'InstanceId','Operation':'eq','Value':c['instance']}],'MaxResults':100}
    if token is not None:r['NextToken']=token
    return r
def make_clients(c,session_factory=None):
    validate(c);require(os.environ.get('AWS_USE_FIPS_ENDPOINT','').strip().lower()!='true');s=(session_factory or boto3.Session)();region=c['region'];cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:s.client(name,region_name=region,endpoint_url='https://'+name+'.'+region+'.amazonaws.com',config=cfg) for name in ('sts','license-manager-user-subscriptions')}
def text(value):require(type(value) is str and 0<len(value)<=2048 and not any(ord(ch)<32 or ord(ch)==127 for ch in value));return value
def inspect(c,clients):
    validate(c);identity=clients['sts'].get_caller_identity();require(type(identity) is dict and identity.get('Account')==c['account'])
    rows={};tokens=set();token=None;pages=0
    for _ in range(10000):
        response=clients['license-manager-user-subscriptions'].list_instances(**request(c,token));pages+=1
        require(type(response) is dict and type(response.get('InstanceSummaries')) is list and len(response['InstanceSummaries'])<=100)
        for row in response['InstanceSummaries']:
            require(type(row) is dict and row.get('InstanceId')==c['instance'] and row.get('OwnerAccountId')==c['account'])
            provider=row.get('IdentityProvider');require(type(provider) is dict and set(provider)=={'ActiveDirectoryIdentityProvider'})
            ad=provider['ActiveDirectoryIdentityProvider'];require(type(ad) is dict and ad.get('DirectoryId')==c['directory'] and ad.get('ActiveDirectoryType','AWS_MANAGED')=='AWS_MANAGED')
            products=row.get('Products');require(type(products) is list and len(products)<=100)
            item={'InstanceId':c['instance'],'OwnerAccountId':c['account'],'Status':text(row.get('Status')),'Products':[text(v) for v in products]}
            if 'LastStatusCheckDate' in row:item['LastStatusCheckDate']=text(row['LastStatusCheckDate'])
            key=c['instance'];require(key not in rows or rows[key]==item);rows[key]=item
        token=response.get('NextToken')
        if token is None or token=='':token=None;break
        require(type(token) is str and 0<len(token)<=16384 and token not in tokens);tokens.add(token)
    require(token is None)
    return {'account':c['account'],'region':c['region'],'observedAt':datetime.now(timezone.utc).isoformat(),'pages':pages,'requestedInstanceCount':1,'observedInstanceCount':len(rows),'missingMeaning':'unknown-not-zero-cost-or-unlicensed','licensingRightsVerified':False,'ratesIncluded':False,'instances':list(rows.values())}
def run(config,execute=False,output=None,session_factory=None):
    c=load_config(config)
    if not execute:require(output is None);return {'mode':'offline-prepared','request':request(c)}
    require(type(output) is str and bool(output));target=Path(output);require(not target.exists())
    result=inspect(c,make_clients(c,session_factory))
    with target.open('x',encoding='utf-8') as stream:json.dump(result,stream,indent=2);stream.write('\n')
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument('--config',required=True);p.add_argument('--execute',action='store_true');p.add_argument('--output');args=p.parse_args()
    try:run(args.config,args.execute,args.output)
    except Exception:print('User subscription verification failed; no verified report produced. Review scope, prerequisites and access.',file=sys.stderr);return 1
    print('Owner-run snapshot saved; licensing and prices remain unverified.' if args.execute else 'Offline request prepared. No credentials consulted or AWS calls made.');return 0
if __name__=='__main__':raise SystemExit(main())
`;
