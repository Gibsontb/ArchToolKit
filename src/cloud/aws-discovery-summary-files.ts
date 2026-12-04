export function discoverySummaryFiles(config:{region:string;account:string;authorization:string}):Record<string,string>{return {
 'DISCOVERY-CONFIG.json':JSON.stringify({version:1,...config,existingCustomerApproved:true},null,2)+'\n',
 'SUMMARY.py':DISCOVERY_SUMMARY_PROGRAM,
 'requirements.txt':'boto3>=1.44.12,<2\n',
 'SERVICE-SETUP.md':`# Existing Application Discovery aggregate summary

This SDK-only package reads an existing eligible account's aggregate discovery summary. It creates no infrastructure and contains no Terraform module. Account ${config.account}, intended existing home region ${config.region}, owner reference ${config.authorization}.

1. AWS Application Discovery Service closed to new customers on November 7, 2025. Existing customers may complete ongoing projects; use AWS Transform for new projects. Verify the actual existing account's eligibility with AWS and the owner. The export's approval selections do not grant service access or establish eligibility. The old Discovery Connector stopped accepting new data on November 17, 2025; do not install or reactivate it. Agentless Collector is a different collector and is not deployed by this package.
2. Review exact account, current Migration Hub home region, least-privilege read credentials, aggregate disclosure and retention. Data classification, privacy, residency, civilian/DoD/State product/architecture and receiving-boundary authorizations require current owner evidence. Aggregate counts can still reveal sensitive estate information. Commercial endpoints and TLS are not a FIPS, ATO or classified-data authorization. This bounded reader supports only us-east-1 and us-west-2; no GovCloud, China or other-region qualification is claimed.
3. Use an approved Python/boto3 environment and temporary read-only credentials. Required actions are sts:GetCallerIdentity, mgh:GetHomeRegion (Migration Hub home-region service API) and discovery:GetDiscoverySummary. Verify effective IAM/SCP restrictions independently. Run python SUMMARY.py from the export directory. Protect local configuration and dependency integrity. The reader pins standard regional STS, migrationhub-config and discovery endpoints and ignores configured endpoint overrides, with bounded timeouts/no automatic retry.
4. The exact call order is STS GetCallerIdentity, Migration Hub Config GetHomeRegion, then Discovery GetDiscoverySummary. Wrong account, missing/different home region, API denial or malformed counts fail closed without calling Discovery or printing partial output. The reader never creates/deletes/changes a home-region control. Contact the existing project owner on mismatch; do not change the home region to make this check pass. A configured home region does not prove Application Discovery eligibility or authorization.
5. Successful output is a JSON aggregate report on stdout: account/region/UTC observation time, available server/application mapping counts and allowlisted collector-health counters. Missing optional metrics remain absent, not invented zeros. No agent IDs, hostnames, IP/MAC addresses, configuration items, application names, network graphs, export URLs, collected records or raw AWS responses are emitted. Counts reflect the service at that time; they do not prove a complete/unique estate, consistent snapshot, healthy collection, migration readiness or authoritative CPU/RAM/storage totals.
6. This package does not install/register agents/collectors, start/stop collection, import RVTools, export inventory, transfer records, replicate servers, invoke MGN, alter home region or execute a migration. The separate local inventory, TCO and MGN workflows remain separate. Reconcile any later owner-approved ADS inventory export/import by stable identities and units before combining it with RVTools; aggregate counts cannot fill inventory or TCO hardware fields. Discovery Connector, Agentless Collector and Discovery Agent are distinct collection paths, not interchangeable setup options.
7. Retain approved aggregate output with provenance and the decision reference under the owner's retention policy. Do not treat a successful metadata read as a pricing quote, savings evidence or production approval. Review ongoing collector/network/storage/API/support charges separately; this reader does not provision billable collectors or change collection settings. Read failures make no changes requiring rollback; revoke temporary access and securely dispose of local outputs when required.

Primary references:
https://docs.aws.amazon.com/application-discovery/latest/userguide/application-discovery-service-availability-change.html
https://docs.aws.amazon.com/application-discovery/latest/userguide/doc-history.html
https://docs.aws.amazon.com/migrationhub-home-region/latest/APIReference/API_GetHomeRegion.html
https://docs.aws.amazon.com/migrationhub/latest/ug/api-reference.html
https://docs.aws.amazon.com/application-discovery/latest/APIReference/API_GetDiscoverySummary.html
`};}
export const DISCOVERY_SUMMARY_PROGRAM=String.raw`"""Existing-account aggregate-only Application Discovery reader. No write APIs."""
import json,math,re,sys
from datetime import datetime,timezone
from pathlib import Path

def require(ok,message):
    if not ok:raise ValueError(message)
def unique(pairs):
    result={}
    for k,v in pairs:
        require(k not in result,'Duplicate JSON key');result[k]=v
    return result
def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def finite(value,depth=0):
    require(depth<=32,'JSON nesting limit')
    if type(value) is float:require(math.isfinite(value),'Nonfinite number')
    elif type(value) is dict:
        for child in value.values():finite(child,depth+1)
    elif type(value) is list:
        for child in value:finite(child,depth+1)
def read_config(path):
    with path.open('rb') as stream:data=stream.read(4097)
    require(len(data)<=4096,'Config size limit')
    result=json.loads(data.decode('utf-8'),object_pairs_hook=unique,parse_constant=reject_constant);finite(result);return result
def validate(c):
    finite(c)
    require(type(c) is dict and set(c)=={'version','region','account','authorization','existingCustomerApproved'},'Unexpected config shape')
    require(type(c['version']) is int and c['version']==1 and c['existingCustomerApproved'] is True,'Existing-customer owner approval required')
    require(c['region'] in ('us-east-1','us-west-2'),'Unsupported intended home region')
    require(type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']),'Invalid expected account')
    a=c['authorization'];require(type(a) is str and 0<len(a)<=256 and a==a.strip() and not any(ord(ch)<32 or 127<=ord(ch)<=159 for ch in a),'Invalid decision reference')
    return c
COUNTS=('servers','applications','serversMappedToApplications','serversMappedtoTags')
SUMMARIES={
 'agentSummary':('activeAgents','blackListedAgents','healthyAgents','shutdownAgents','totalAgents','unhealthyAgents','unknownAgents'),
 'agentlessCollectorSummary':('activeAgentlessCollectors','denyListedAgentlessCollectors','healthyAgentlessCollectors','shutdownAgentlessCollectors','totalAgentlessCollectors','unhealthyAgentlessCollectors','unknownAgentlessCollectors'),
 'connectorSummary':('activeConnectors','blackListedConnectors','healthyConnectors','shutdownConnectors','totalConnectors','unhealthyConnectors','unknownConnectors'),
 'meCollectorSummary':('activeMeCollectors','denyListedMeCollectors','healthyMeCollectors','shutdownMeCollectors','totalMeCollectors','unhealthyMeCollectors','unknownMeCollectors')}
def counts(source,keys):
    require(type(source) is dict,'Malformed summary')
    result={}
    for key in keys:
        if key in source:
            n=source[key];require(type(n) is int and 0<=n<=9007199254740991,'Invalid aggregate count');result[key]=n
    return result
def inspect(config,session=None):
    c=validate(config)
    import boto3
    from botocore.config import Config
    session=session or boto3.Session(region_name=c['region'])
    options={'region_name':c['region'],'config':Config(signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=5,read_timeout=10,retries={'total_max_attempts':1})}
    sts=session.client('sts',endpoint_url='https://sts.'+c['region']+'.amazonaws.com',**options)
    require(sts.get_caller_identity().get('Account')==c['account'],'Caller account mismatch')
    home=session.client('migrationhub-config',endpoint_url='https://migrationhub-config.'+c['region']+'.amazonaws.com',**options).get_home_region()
    require(type(home) is dict and home.get('HomeRegion')==c['region'],'Existing home region missing or different; do not change it')
    data=session.client('discovery',endpoint_url='https://discovery.'+c['region']+'.amazonaws.com',**options).get_discovery_summary()
    output=counts(data,COUNTS);require('servers' in output and 'applications' in output,'Missing core summary counts')
    for key,fields in SUMMARIES.items():
        if key in data:output[key]=counts(data[key],fields)
    return {'version':1,'account':c['account'],'homeRegion':c['region'],'observedAt':datetime.now(timezone.utc).isoformat(),'aggregateSummary':output,'readOnly':True,'completeInventory':False}
if __name__=='__main__':
    try:
        require(len(sys.argv)==1,'Usage: python SUMMARY.py')
        print(json.dumps(inspect(read_config(Path(__file__).with_name('DISCOVERY-CONFIG.json'))),sort_keys=True))
    except Exception as e:
        print('Aggregate read failed: '+type(e).__name__+'; review approved account, existing home region, eligibility and read permissions.',file=sys.stderr);sys.exit(1)
`;
