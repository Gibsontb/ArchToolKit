/** Real SDK models, synthetic public-chain fixtures, no network or fund operations. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_BLOCKCHAIN_QUERY_SERVICE as b}from'../src/cloud/aws-blockchain-query-service.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'blockchain-query-')),variants=[];
for(const time_mode of ['current','historical']){
 const result=b.build({...defaultValues(b),aws_region:'us-east-1',account:'123456789012',address:'0x1234567890aBCdEf1234567890abcdef12345678',service_existing_customer:true,approved:'true',time_mode,at:'2025-01-01T00:00:00Z'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'BALANCE.py'),result.files['BALANCE.py']);writeFileSync(join(work,'COMPARE.py'),result.files['COMPARE.py']);variants.push(JSON.parse(result.files['QUERY-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def no_network(*args,**kwargs):raise RuntimeError('Network disabled in balance model checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
import boto3,botocore
RealSession=boto3.Session
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'BALANCE.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,30,tzinfo=datetime.timezone.utc);when=datetime.datetime(2025,1,1,tzinfo=datetime.timezone.utc);count=0;reports=0
def run(base,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(base);approved=True;observed=now;output=root/('report-'+str(count))
    real=RealSession(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    sts=real.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com');query=real.client('managedblockchain-query',config=cfg,endpoint_url='https://managedblockchain-query.us-east-1.amazonaws.com')
    identity={'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Synthetic/Test','UserId':'TEST'}
    response={'ownerIdentifier':{'address':c['address'].lower()},'tokenIdentifier':{'network':'ETHEREUM_MAINNET','tokenId':'eth'},'balance':'1234567890123456789012345678901234567890','atBlockchainInstant':{'time':when},'lastUpdatedTime':{'time':when}}
    request={'ownerIdentifier':{'address':c['address']},'tokenIdentifier':{'network':'ETHEREUM_MAINNET','tokenId':'eth'}}
    if c['timeMode']=='historical':request['atBlockchainInstant']={'time':when}
    early=scenario in ('approval','existing','config-approval','account','region','address','network','token','mode','naive-time','future-request','invalid-date','stale-current','duplicate-config','nonfinite-config','existing-output')
    if scenario=='approval':approved=False
    if scenario=='existing':c['existingCustomer']=False
    if scenario=='config-approval':c['approved']=False
    if scenario=='account':c['account']='123'
    if scenario=='region':c['region']='us-west-2'
    if scenario=='address':c['address']='0x'+'a'*64
    if scenario=='network':c['network']='BITCOIN_MAINNET'
    if scenario=='token':c['tokenId']='btc'
    if scenario=='mode':c['timeMode']='guess'
    if scenario=='naive-time':observed=now.replace(tzinfo=None)
    if scenario in ('future-request','invalid-date'):c['timeMode']='historical';c['at']='2099-01-01T00:00:00Z' if scenario=='future-request' else '2025-02-30T00:00:00Z'
    if scenario=='stale-current':c['timeMode']='current';c['at']='2025-01-01T00:00:00Z'
    if scenario=='caller-owner':identity['Account']='999999999999'
    if scenario=='caller-arn':identity['Arn']='arn:aws:sts::999999999999:assumed-role/Test/Test'
    if scenario=='caller-partition':identity['Arn']=identity['Arn'].replace('arn:aws:','arn:aws-us-gov:')
    if scenario=='returned-owner':response['ownerIdentifier']['address']='0x'+'b'*40
    if scenario=='returned-network':response['tokenIdentifier']['network']='ETHEREUM_SEPOLIA_TESTNET'
    if scenario=='returned-token':response['tokenIdentifier']['tokenId']='btc'
    if scenario=='returned-contract':response['tokenIdentifier']['contractAddress']='0x'+'b'*40
    if scenario=='missing-owner':response.pop('ownerIdentifier')
    if scenario=='missing-token':response.pop('tokenIdentifier')
    if scenario=='negative':response['balance']='-1'
    if scenario=='decimal':response['balance']='1.25'
    if scenario=='exponent':response['balance']='1e18'
    if scenario=='empty':response['balance']=''
    if scenario=='oversized':response['balance']='1'*1025
    if scenario=='zero':response['balance']='0'
    if scenario=='no-last-update':response.pop('lastUpdatedTime')
    if scenario=='future-result':response['atBlockchainInstant']['time']=datetime.datetime(2099,1,1,tzinfo=datetime.timezone.utc)
    if scenario=='historical-mismatch':response['atBlockchainInstant']['time']=when+datetime.timedelta(seconds=1)
    if scenario=='future-last-update':response['lastUpdatedTime']['time']=datetime.datetime(2099,1,1,tzinfo=datetime.timezone.utc)
    class Session:
        def __init__(self,region_name=None):assert region_name in (None,'us-east-1')
        def client(self,name,config,endpoint_url):
            assert not early;assert config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
            assert name in ('sts','managedblockchain-query') and endpoint_url==('https://sts.us-east-1.amazonaws.com' if name=='sts' else 'https://managedblockchain-query.us-east-1.amazonaws.com')
            return sts if name=='sts' else query
    failure=scenario not in ('valid','zero','no-last-update');identity_fails=scenario in ('caller-owner','caller-arn','caller-partition','identity-denied')
    with Stubber(sts) as ss,Stubber(query) as qs:
        if not early:
            if scenario=='identity-denied':ss.add_client_error('get_caller_identity','AccessDenied')
            else:ss.add_response('get_caller_identity',identity,{})
            if not identity_fails:
                if scenario in ('denied','not-found','throttled','internal-error'):qs.add_client_error('get_token_balance',{'denied':'AccessDeniedException','not-found':'ResourceNotFoundException','throttled':'ThrottlingException','internal-error':'InternalServerException'}[scenario],service_message='PRIVATE_ERROR_NOT_PRINTED',expected_params=request)
                else:qs.add_response('get_token_balance',response,request)
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw=raw[:-1]+',"account":"999999999999"}'
                if scenario=='nonfinite-config':raw=raw[:-1]+',"extra":NaN}'
                if scenario=='existing-output':output.mkdir()
                (root/'QUERY-CONFIG.json').write_text(raw);boto3.Session=Session;sys.argv=['BALANCE.py','--output',str(output)]+(['--approve-query-retention'] if approved else []);m['main']();report=json.loads((output/'BALANCE.json').read_text())
            else:report=m['collect'](c,approved,Session(),now=observed);m['write_report'](output,report)
            assert not failure,'Expected rejection: '+scenario
            assert report['rawBalance']==response['balance'] and isinstance(report['rawBalance'],str);assert report['network']=='ETHEREUM_MAINNET' and report['tokenId']=='eth';assert report['requestedInstant']==(when.isoformat() if base['timeMode']=='historical' else None)
            for key in ('floatingPointOrFiatConversionApplied','transactionOrFundTransferRequested','fullWalletOrMigrationProven'):assert report[key] is False
            if scenario=='no-last-update':assert report['lastUpdatedTime'] is None
            before=(output/'BALANCE.json').read_bytes()
            try:m['write_report'](output,report);raise AssertionError('Existing report overwritten')
            except FileExistsError:pass
            assert (output/'BALANCE.json').read_bytes()==before;reports+=1
        except (ValueError,RuntimeError):
            if not failure:raise
            assert not (output/'BALANCE.json').exists()
        ss.assert_no_pending_responses();qs.assert_no_pending_responses()
for c in variants:
    for scenario in ('valid','zero','no-last-update'):run(c,scenario);run(c,scenario,True)
for scenario in ('approval','existing','config-approval','account','region','address','network','token','mode','naive-time','future-request','invalid-date','stale-current','caller-owner','caller-arn','caller-partition','identity-denied','returned-owner','returned-network','returned-token','returned-contract','missing-owner','missing-token','negative','decimal','exponent','empty','oversized','future-result','historical-mismatch','future-last-update','denied','not-found','throttled','internal-error'):run(variants[1],scenario)
for scenario in ('approval','existing','config-approval','future-request','duplicate-config','nonfinite-config','existing-output','denied','returned-owner','historical-mismatch'):run(variants[1],scenario,True)
p=runpy.run_path(str(root/'COMPARE.py'));parity_reports=0;current_rejected=0
for directory in root.glob('report-*'):
    source_path=directory/'BALANCE.json'
    if not source_path.exists():continue
    source,source_hash=p['load'](source_path)
    target={key:source[key] for key in ('network','tokenId','ownerAddress','rawBalance','requestedInstant','returnedInstant')};target.update(scope='NORMALIZED_TARGET_NATIVE_ETHEREUM_MAINNET_BALANCE',normalizationReviewed=True,unitDeclaration='MATCHES_AMB_QUERY_RAW_BALANCE_UNIT',providerReference='SYNTHETIC_NORMALIZED_FIXTURE_NOT_A_PROVIDER_RESPONSE')
    target_path=directory/'target.json';target_path.write_bytes(m['encoded'](target));target,target_hash=p['load'](target_path)
    if source['requestedInstant'] is None:
        try:p['compare'](source,target,source_hash,target_hash);raise AssertionError('Current observation accepted as historical parity')
        except ValueError:current_rejected+=1
    else:
        comparison=p['compare'](source,target,source_hash,target_hash);assert comparison['result']=='EXACT_RAW_BALANCE_MATCH';p['write_report'](directory/'parity',comparison);parity_reports+=1
assert parity_reports==6 and current_rejected==6
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'configurations':len(variants),'writtenReports':reports,'historicalReportParityMatches':parity_reports,'currentReportsRejectedForHistoricalParity':current_rejected,'networkDisabled':True,'awsCalls':False,'fundOperations':False,'work':str(root)}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://override.invalid'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('Blockchain Query SDK checks failed: '+work);
