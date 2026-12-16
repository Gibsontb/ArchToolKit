export const migrationHubHomeGuide=`# Inspect an existing Migration Hub home region

Existing customers only: AWS stopped accepting new Migration Hub customers November 7, 2025. AWS Migration Hub and AWS Application Discovery Service retire March 31, 2027. This finite reader prepares an empty GetHomeRegion request and checks one existing account/home-region binding. It creates or changes no home region, project, discovery agent, collector, inventory, migration or IAM policy. It does not establish eligibility or migrate retained data to AWS Transform.

1. Independently confirm preexisting service access, exact account and existing home region, approved metadata handling/retention and a transition/export plan before retirement. The declaration fields do not grant authorization; authorizationGranted and independentlyVerified remain false in the config. This finite package supports us-east-1 and us-west-2 standard commercial endpoints only; no GovCloud/FIPS/cryptographic validation claim. Execution rejects AWS_USE_FIPS_ENDPOINT=true before creating clients; do not override a required host policy to run it. Offline preparation remains available.
2. Use existing approved short-lived AWS credentials outside this package. Required read operation is migrationhub-config GetHomeRegion (IAM action mgh:GetHomeRegion) plus STS GetCallerIdentity. Request filters are not authorization boundaries. No credentials, tokens, user records or secret receiver are included. STS checks the account, not permissions or existing-customer eligibility.
3. Run python READ-HOME-REGION.py --config HOME-REGION-CONFIG.json. The default mode validates and prepares offline: no clients, credential lookup, network or output report. GET-HOME-REGION-REQUEST.json is the exact empty request.
4. Only after owner review, run python READ-HOME-REGION.py --config HOME-REGION-CONFIG.json --execute --output fresh-home-region.json. The reader rejects execution on or after March 31, 2027 UTC before creating clients; this conservative start-of-day cutoff is not a promise of service availability before that time. Keep the controller clock accurate and recheck AWS notices. It pins regional HTTPS endpoints, SigV4, one attempt and ignores endpoint overrides. STS must match the expected account and GetHomeRegion must match the exact declared home region; absent/unconfigured/mismatched results stop, with no automatic CreateHomeRegionControl or fallback to a different region.
5. A fresh output is created exclusively only after verification. It contains account, endpoint region, returned home region, observation time and unverified authorization/eligibility declarations; no raw AWS errors or responses are logged. GetHomeRegion has no pagination. This narrow metadata observation does not establish discovery completeness, current migration progress, topology, costs, license rights or a complete migration. Retain/delete the local report under owner policy.
6. Plan retention/export of needed Migration Hub and Application Discovery records and independently qualify AWS Transform or another supported workflow before retirement. This reader exports only home-region metadata, not the underlying discovery/project data. MGN/Application Migration Service, DMS, Transform and other separately named services are not disabled or qualified by this notice. Refactor Spaces, Orchestrator and Strategy Recommendations retain their separate lifecycle evidence; this package changes none of them.

There are no deployment changes to roll back. Live eligibility, access, service availability and operational acceptance remain owner responsibilities.

References:
- https://docs.aws.amazon.com/migrationhub/latest/ug/getting-started.md
- https://docs.aws.amazon.com/migrationhub/latest/ug/migrationhub-availability-change.html
- https://docs.aws.amazon.com/migrationhub-home-region/latest/APIReference/API_GetHomeRegion.html
- https://docs.aws.amazon.com/migrationhub/latest/ug/api-reference.html
- https://docs.aws.amazon.com/general/latest/gr/migrationhubn.html
- https://docs.aws.amazon.com/service-authorization/latest/reference/list_awsmigrationhub.html
`;
export const migrationHubHomeProgram=String.raw`import argparse,json,os,re,sys
from datetime import date,datetime,timezone
from pathlib import Path
import boto3
from botocore.config import Config
REGIONS=('us-east-1','us-west-2')
RETIREMENT=date(2027,3,31)
def require(ok):
    if not ok:raise ValueError('Home region verification failed')
def unique(pairs):
    result={}
    for k,v in pairs:require(k not in result);result[k]=v
    return result
def validate(c):
    require(type(c) is dict and set(c)=={'region','expectedHomeRegion','account','existingCustomerDeclared','ownerScopeReviewed','authorizationGranted','independentlyVerified','executeBefore'})
    require(type(c['region']) is str and c['region'] in REGIONS and c['expectedHomeRegion']==c['region'])
    require(type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']))
    require(c['existingCustomerDeclared'] is True and c['ownerScopeReviewed'] is True and c['authorizationGranted'] is False and c['independentlyVerified'] is False and c['executeBefore']=='2027-03-31')
    return c
def load_config(file):
    with Path(file).open('rb') as stream:raw=stream.read(8193)
    require(len(raw)<=8192)
    return validate(json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in()).throw(ValueError('Invalid constant'))))
def execution_allowed(now=None):
    current=now if now is not None else datetime.now(timezone.utc).date()
    require(type(current) is date and current<RETIREMENT)
def make_clients(c,session_factory=None):
    validate(c);execution_allowed();require(os.environ.get('AWS_USE_FIPS_ENDPOINT','').strip().lower()!='true');s=(session_factory or boto3.Session)();region=c['region'];cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:s.client(name,region_name=region,endpoint_url='https://'+name+'.'+region+'.amazonaws.com',config=cfg) for name in ('sts','migrationhub-config')}
def inspect(c,clients):
    validate(c);execution_allowed();identity=clients['sts'].get_caller_identity();require(type(identity) is dict and identity.get('Account')==c['account'])
    result=clients['migrationhub-config'].get_home_region();require(type(result) is dict and result.get('HomeRegion')==c['expectedHomeRegion'])
    return {'account':c['account'],'endpointRegion':c['region'],'homeRegion':result['HomeRegion'],'observedAt':datetime.now(timezone.utc).isoformat(),'existingCustomerDeclared':True,'eligibilityIndependentlyVerified':False,'authorizationGranted':False,'retirementDate':'2027-03-31','underlyingDiscoveryDataExported':False}
def run(config,execute=False,output=None,session_factory=None):
    c=load_config(config)
    if not execute:require(output is None);return {'mode':'offline-prepared','request':{}}
    execution_allowed();require(type(output) is str and bool(output));target=Path(output);require(not target.exists())
    result=inspect(c,make_clients(c,session_factory))
    with target.open('x',encoding='utf-8') as stream:json.dump(result,stream,indent=2);stream.write('\n')
    return result
def main():
    p=argparse.ArgumentParser();p.add_argument('--config',required=True);p.add_argument('--execute',action='store_true');p.add_argument('--output');args=p.parse_args()
    try:run(args.config,args.execute,args.output)
    except Exception:print('Home region verification failed; no verified report produced. Review eligibility, retirement date, account, home region and access.',file=sys.stderr);return 1
    print('Home-region snapshot saved; service eligibility remains independently unverified.' if args.execute else 'Offline request prepared. No credentials consulted or AWS calls made.');return 0
if __name__=='__main__':raise SystemExit(main())
`;
