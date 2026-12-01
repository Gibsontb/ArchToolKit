/** Offline adapter contract; does not implement or authenticate a third-party API. */
export const blockchainTargetExample=JSON.stringify({scope:'NORMALIZED_TARGET_NATIVE_ETHEREUM_MAINNET_BALANCE',providerReference:'Replace with the reviewed provider, API/plan and source-record reference',normalizationReviewed:false,unitDeclaration:'MATCHES_AMB_QUERY_RAW_BALANCE_UNIT',network:'ETHEREUM_MAINNET',tokenId:'eth',ownerAddress:'Replace with the same approved Ethereum address',rawBalance:'Replace with the exact normalized unsigned integer',requestedInstant:'Replace with the same historical UTC instant',returnedInstant:'Replace with the provider balance instant'},null,2)+'\n';
export const blockchainParityProgram=String.raw`import argparse,datetime,hashlib,json,re,sys
from pathlib import Path

def load(path):
    raw=Path(path).read_bytes()
    if len(raw)>1048576:raise ValueError('Oversized balance fixture')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate fixture key')
            result[key]=value
        return result
    value=json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
    if not isinstance(value,dict):raise ValueError('A balance fixture must be an object')
    return value,hashlib.sha256(raw).hexdigest()
def instant(value):
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|\+00:00)',value):raise ValueError('Use an explicit UTC whole-second historical instant')
    try:result=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except Exception:raise ValueError('Invalid historical instant') from None
    if result.year<1970:raise ValueError('Instant predates Unix epoch')
    return result
def reference(value):
    if not isinstance(value,str) or not value.strip() or len(value)>512 or any(ord(char)<32 or ord(char)==127 for char in value):raise ValueError('A reviewed bounded provider/source reference is required')
    return value
def validate_common(row):
    if row.get('network')!='ETHEREUM_MAINNET' or row.get('tokenId')!='eth':raise ValueError('Only matching native Ethereum Mainnet fixtures are qualified')
    address=row.get('ownerAddress');balance=row.get('rawBalance')
    if not isinstance(address,str) or not re.fullmatch(r'0x[0-9a-fA-F]{40}',address) or not isinstance(balance,str) or not re.fullmatch(r'[0-9]{1,1024}',balance):raise ValueError('Exact address and unsigned raw integer balance required')
    requested=instant(row.get('requestedInstant'));returned=instant(row.get('returnedInstant'))
    if requested>datetime.datetime.now(datetime.timezone.utc):raise ValueError('A historical fixture cannot be in the future')
    if requested!=returned:raise ValueError('Fixture must bind the balance to its exact requested historical instant')
    return address.lower(),int(balance),requested
def compare(source,target,source_hash,target_hash):
    if source.get('scope')!='ONE_NATIVE_ETHEREUM_MAINNET_BALANCE_OBSERVATION':raise ValueError('Use the retained source BALANCE.json observation')
    for key in ('floatingPointOrFiatConversionApplied','transactionOrFundTransferRequested','fullWalletOrMigrationProven'):
        if source.get(key) is not False:raise ValueError('Unexpected source observation scope')
    if target.get('scope')!='NORMALIZED_TARGET_NATIVE_ETHEREUM_MAINNET_BALANCE' or target.get('normalizationReviewed') is not True or target.get('unitDeclaration')!='MATCHES_AMB_QUERY_RAW_BALANCE_UNIT':raise ValueError('Review the real provider adapter and matching raw units before comparison')
    provider=reference(target.get('providerReference'));source_address,source_balance,source_time=validate_common(source);target_address,target_balance,target_time=validate_common(target)
    if source_address!=target_address or source_time!=target_time:raise ValueError('Fixtures address different owners or historical instants')
    matched=source_balance==target_balance
    return {'scope':'ONE_OFFLINE_HISTORICAL_NATIVE_BALANCE_COMPARISON','result':'EXACT_RAW_BALANCE_MATCH' if matched else 'RAW_BALANCE_MISMATCH','ownerAddress':source_address,'network':'ETHEREUM_MAINNET','tokenId':'eth','historicalInstant':source_time.isoformat(),'sourceRawBalance':source['rawBalance'],'targetRawBalance':target['rawBalance'],'rawBalanceDifference':str(target_balance-source_balance),'providerReference':provider,'sourceSha256':source_hash,'targetSha256':target_hash,'unitEquivalenceIsReviewerDeclared':True,'providerResponseAuthenticated':False,'liveProviderQueried':False,'fundTransferRequested':False,'fullApplicationMigrationProven':False}
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'PARITY.json').open('x',encoding='utf-8') as target:json.dump(report,target,sort_keys=True,indent=2,allow_nan=False);target.write('\n')
    fence=chr(96)*3;literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060')
    with (directory/'PARITY.md').open('x',encoding='utf-8') as target:target.write('# Historical native-balance comparison\n\n'+fence+'json\n'+literal+'\n'+fence+'\n\nOne fixture comparison does not qualify the provider, its unit adapter or a complete application migration.\n')
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--source',required=True);parser.add_argument('--target',required=True);parser.add_argument('--output',required=True);args=parser.parse_args()
    if Path(args.output).exists():raise ValueError('Use a fresh report directory; no overwrite')
    source,source_hash=load(args.source);target,target_hash=load(args.target);report=compare(source,target,source_hash,target_hash);write_report(args.output,report)
    print(json.dumps({'result':report['result'],'liveProviderQueried':False,'fullApplicationMigrationProven':False}))
    return 0 if report['result']=='EXACT_RAW_BALANCE_MATCH' else 2
if __name__=='__main__':sys.exit(main())
`;
