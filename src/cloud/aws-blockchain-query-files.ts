export const blockchainQueryGuide=`# Existing-customer AMB Query native ETH balance observation

1. AMB closed to new customers October29,2026. The detailed AWS shutdown notice and API guide give September29,2027 as end of support; the marketing page also contains September30 wording. Confirm the binding transition date with AWS and plan against the earlier detailed notice. Verify this account already has AMB Query access; ordinary AWS or AMB Access membership is insufficient evidence. This initial reader covers one Ethereum Mainnet native-ETH address and current or explicit historical time, not every token/network or a complete wallet estate.
2. Approve the actual querying account, US-East1 service endpoint, public-chain address/request metadata and retained balance report. Public blockchain records can still reveal sensitive relationships. Apply the data owner's classification, privacy, State DT/5FAM/12FAM, agency/RMF/ATO, allowed-service and boundary requirements before any read. No FIPS/GovCloud/classified-processing, DoDIN APL or CISA CDM approval is established here. No private keys, seeds, wallet credentials or signed blockchain transactions are required or accepted.
3. Terraform checks AWS caller identity only; it creates no blockchain member, node, accessor, wallet or permission. Review/install requirements.txt in an approved Python environment. Use authorized credentials for sts:GetCallerIdentity and managedblockchain-query:GetTokenBalance, with least-privilege IAM under actual API support. Run python BALANCE.py --approve-query-retention --output fresh-balance-report. STS and Query use pinned US-East1 standard endpoints, matching signing region, non-FIPS mode and one-attempt reads; environment endpoint overrides cannot redirect them. The query is billable under applicable AMB Query API pricing; this program does not fetch prices, purchase access or calculate TCO.
4. The request uses network ETHEREUM_MAINNET and tokenId eth without a contract address. Historical selection uses an explicit UTC second. The response must match the selected address/network/native token and requested historical instant, and contain a nonnegative integer balance and valid observation timestamps. Retain the raw balance string exactly, without floating-point conversion or an invented fiat value. Read errors, missing fields, mismatches and unsupported responses fail without a report; they never become zero. Output JSON/Markdown records request/returned times and last update if present; it is a point-in-time indexed observation, not a proof of current spendable funds, settlement/finality or the completeness of a ledger. No blockchain write or transfer is requested.
5. For migration, inventory the AMB operations and fields the application actually uses, networks/assets, historical windows, request volume, pagination/order/finality behavior and downstream contracts. AWS's Query migration guide describes managed data-provider alternatives, with composed APIs/queries and field normalization; a raw blockchain node or endpoint substitution does not reproduce an indexed AMB API. Qualify the selected provider's exact plan, authentication, data handling, history, units, errors, latency and fees. No third-party credentials or requests are included in this source reader.
6. Use representative synthetic and owner-approved source fixtures at fixed historical instants to implement and test a target adapter. Reconcile exact owner/asset/instant/raw balances, missing/zero/error distinctions, time boundaries, data freshness and reorganization behavior. Test all used operations, batch partial failures and gap-free pagination separately. Run approved dual comparisons, obtain application/data-owner acceptance and schedule traffic cutover before AMB shutdown. Keep a tested rollback configuration while the source remains available; decommission retained credentials/resources and dispose of reports only under the approved change and records policy. This package supplies a source observation only; it does not deploy a provider, move funds, migrate a Fabric ledger or prove full application migration.

7. For one offline historical native-balance check, implement/review the actual target-provider adapter, copy TARGET-BALANCE.example.json to a separate target fixture and populate it from the real approved provider response. Confirm exact address, asset, historical instant and raw-unit normalization; the example deliberately cannot pass unchanged. Set normalizationReviewed only after that review. Run python COMPARE.py --source source-report/BALANCE.json --target target-balance.json --output fresh-parity-report. The comparator uses no SDK/network, records both input byte hashes and emits JSON/Markdown. Exit0 means this one provided raw balance matches; exit2 records a balance mismatch. Invalid/ambiguous/current-time/cross-owner/cross-instant/unreviewed-unit inputs fail before any report. Neither a hash nor the review flag authenticates an API response or independently proves unit equivalence. Test the full used operation set and failure/finality semantics before calling the migration complete; this package does not contain a target-provider API client.

Primary references checked November30,2026:
- https://docs.aws.amazon.com/managed-blockchain/latest/hyperledger-fabric-dev/managed-blockchain-end-of-support.html
- https://docs.aws.amazon.com/managed-blockchain/latest/AMBQ-APIReference/API_GetTokenBalance.html
- https://docs.aws.amazon.com/managed-blockchain/latest/AMBQ-APIReference/API_TokenIdentifier.html
- https://docs.aws.amazon.com/managed-blockchain/latest/ambq-dg/getting-started.html
- https://docs.aws.amazon.com/managed-blockchain/latest/ambq-dg/migrating-query-workloads.html
- https://docs.aws.amazon.com/general/latest/gr/managedblockchain.html
`;
export const blockchainQueryProgram=String.raw`import argparse,datetime,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def load(raw):
    if len(raw)>1048576:raise ValueError('Oversized query config')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate config key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def instant(value):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',value):raise ValueError('Use an explicit UTC whole-second timestamp')
    try:result=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except Exception:raise ValueError('Invalid historical timestamp') from None
    if result.year<1970:raise ValueError('Historical timestamp predates Unix epoch')
    return result
def validate(c,now):
    if not isinstance(c,dict) or c.get('region')!='us-east-1' or c.get('existingCustomer') is not True or c.get('approved') is not True or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']):raise ValueError('Approved existing Query account and US-East1 endpoint required')
    if not isinstance(c.get('address'),str) or not re.fullmatch(r'0x[0-9a-fA-F]{40}',c['address']):raise ValueError('Use one actual Ethereum address; private keys are not accepted')
    if c.get('network')!='ETHEREUM_MAINNET' or c.get('tokenId')!='eth' or c.get('timeMode') not in ('current','historical'):raise ValueError('Only native Ethereum Mainnet balances are qualified here')
    when=instant(c.get('at')) if c['timeMode']=='historical' else None
    if c['timeMode']=='current' and c.get('at') is not None:raise ValueError('Current queries must not carry a stale historical instant')
    if when is not None and when>now:raise ValueError('Historical query cannot be in the future')
    return when
def clients(session=None):
    session=session or boto3.Session(region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:session.client(name,config=cfg,endpoint_url=endpoint) for name,endpoint in [('sts','https://sts.us-east-1.amazonaws.com'),('managedblockchain-query','https://managedblockchain-query.us-east-1.amazonaws.com')]}
def returned_time(value,label,observed):
    when=value.get('time') if isinstance(value,dict) else None
    if not isinstance(when,datetime.datetime) or when.tzinfo is None or when.microsecond or when.year<1970 or when>observed:raise ValueError('Invalid '+label+' timestamp')
    return when.astimezone(datetime.timezone.utc)
def collect(c,approved,session=None,now=None):
    observed=now or datetime.datetime.now(datetime.timezone.utc)
    if observed.tzinfo is None:raise ValueError('Observation time needs a timezone')
    when=validate(c,observed)
    if approved is not True:raise ValueError('Explicit query/retention approval required before requests')
    api=clients(session)
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Query caller identity check failed') from None
    if identity.get('Account')!=c['account'] or not isinstance(identity.get('Arn'),str) or not re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':[^\s]+',identity['Arn']):raise ValueError('Wrong querying account/partition identity')
    request={'tokenIdentifier':{'network':'ETHEREUM_MAINNET','tokenId':'eth'},'ownerIdentifier':{'address':c['address']}}
    if when is not None:request['atBlockchainInstant']={'time':when}
    try:response=api['managedblockchain-query'].get_token_balance(**request)
    except Exception:raise RuntimeError('Native balance query failed; no zero balance or migration success is inferred') from None
    owner=response.get('ownerIdentifier');token=response.get('tokenIdentifier');balance=response.get('balance')
    if not isinstance(owner,dict) or not isinstance(owner.get('address'),str) or owner['address'].lower()!=c['address'].lower() or not isinstance(token,dict) or token.get('network')!='ETHEREUM_MAINNET' or token.get('tokenId')!='eth' or token.get('contractAddress') is not None:raise ValueError('Returned address or native asset differs from approved request')
    if not isinstance(balance,str) or not re.fullmatch(r'[0-9]{1,1024}',balance):raise ValueError('Missing or invalid raw integer balance')
    at=returned_time(response.get('atBlockchainInstant'),'blockchain instant',observed)
    if when is not None and at!=when:raise ValueError('Historical balance does not match the requested instant')
    updated=returned_time(response['lastUpdatedTime'],'last update',observed).isoformat() if response.get('lastUpdatedTime') is not None else None
    return {'scope':'ONE_NATIVE_ETHEREUM_MAINNET_BALANCE_OBSERVATION','observedAt':observed.isoformat(),'queryRegion':'us-east-1','queryingAccount':c['account'],'network':'ETHEREUM_MAINNET','tokenId':'eth','ownerAddress':c['address'],'rawBalance':balance,'requestedInstant':when.isoformat() if when is not None else None,'returnedInstant':at.isoformat(),'lastUpdatedTime':updated,'floatingPointOrFiatConversionApplied':False,'transactionOrFundTransferRequested':False,'fullWalletOrMigrationProven':False}
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'BALANCE.json').open('xb') as target:target.write(encoded(report)+b'\n')
    fence=chr(96)*3;literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060')
    with (directory/'BALANCE.md').open('x',encoding='utf-8') as target:target.write('# Native balance source observation\n\n'+fence+'json\n'+literal+'\n'+fence+'\n')
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--approve-query-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if Path(args.output).exists():raise ValueError('Use a fresh output directory; no overwrite')
    c=load((Path(__file__).resolve().parent/'QUERY-CONFIG.json').read_bytes());report=collect(c,args.approve_query_retention);write_report(args.output,report);print(json.dumps({'balanceObservationWritten':True,'transactionOrFundTransferRequested':False}))
if __name__=='__main__':main()
`;
