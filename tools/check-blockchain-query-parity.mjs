/** Actual exported Python comparator, offline canonical adapter fixtures only. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{blockchainParityProgram,blockchainTargetExample}from'../src/cloud/aws-blockchain-query-parity.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'blockchain-parity-'));writeFileSync(join(work,'COMPARE.py'),blockchainParityProgram);writeFileSync(join(work,'TARGET.example.json'),blockchainTargetExample);
writeFileSync(join(work,'test.py'),String.raw`import copy,hashlib,json,runpy,socket,sys
from pathlib import Path
def no_network(*args,**kwargs):raise RuntimeError('Network disabled in offline parity checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'COMPARE.py'));count=0;reports=0
base={'network':'ETHEREUM_MAINNET','tokenId':'eth','ownerAddress':'0x1234567890abcdef1234567890abcdef12345678','rawBalance':'1234567890123456789012345678901234567890','requestedInstant':'2025-01-01T00:00:00+00:00','returnedInstant':'2025-01-01T00:00:00+00:00'}
source={**base,'scope':'ONE_NATIVE_ETHEREUM_MAINNET_BALANCE_OBSERVATION','floatingPointOrFiatConversionApplied':False,'transactionOrFundTransferRequested':False,'fullWalletOrMigrationProven':False}
target={**base,'scope':'NORMALIZED_TARGET_NATIVE_ETHEREUM_MAINNET_BALANCE','normalizationReviewed':True,'unitDeclaration':'MATCHES_AMB_QUERY_RAW_BALANCE_UNIT','providerReference':'SYNTHETIC_PROVIDER_FIXTURE_NOT_AN_API_RESPONSE'}
def run(s,t,expected='EXACT_RAW_BALANCE_MATCH',raw_source=None,raw_target=None,existing=False):
    global count,reports
    count+=1;source_path=root/('source-'+str(count)+'.json');target_path=root/('target-'+str(count)+'.json');out=root/('report-'+str(count));source_bytes=(raw_source if raw_source is not None else json.dumps(s)).encode();target_bytes=(raw_target if raw_target is not None else json.dumps(t)).encode();source_path.write_bytes(source_bytes);target_path.write_bytes(target_bytes)
    if existing:out.mkdir();(out/'keep.txt').write_text('PRESERVE_EXISTING_REPORT')
    sys.argv=['COMPARE.py','--source',str(source_path),'--target',str(target_path),'--output',str(out)]
    try:
        code=m['main']();assert expected is not None,'Invalid fixture unexpectedly accepted';report=json.loads((out/'PARITY.json').read_text());assert report['result']==expected;assert code==(0 if expected=='EXACT_RAW_BALANCE_MATCH' else 2)
        assert report['sourceSha256']==hashlib.sha256(source_bytes).hexdigest() and report['targetSha256']==hashlib.sha256(target_bytes).hexdigest();assert report['rawBalanceDifference']==str(int(t['rawBalance'])-int(s['rawBalance']))
        for key in ('providerResponseAuthenticated','liveProviderQueried','fundTransferRequested','fullApplicationMigrationProven'):assert report[key] is False
        assert report['unitEquivalenceIsReviewerDeclared'] is True;assert (out/'PARITY.md').read_text().count(chr(96)*3)==2;reports+=1
        before=(out/'PARITY.json').read_bytes()
        try:m['main']();raise AssertionError('Existing report overwritten')
        except ValueError:pass
        assert (out/'PARITY.json').read_bytes()==before
    except (ValueError,UnicodeDecodeError):
        if expected is not None:raise
        assert not (out/'PARITY.json').exists()
        if existing:assert (out/'keep.txt').read_text()=='PRESERVE_EXISTING_REPORT'
    assert source_path.read_bytes()==source_bytes and target_path.read_bytes()==target_bytes
run(source,target)
for value in ('0','1','9'*1024):
    s={**source,'rawBalance':value};t={**target,'rawBalance':value};run(s,t);run(s,{**t,'rawBalance':str(int(value)-1) if value!='0' else '1'},'RAW_BALANCE_MISMATCH')
run(source,{**target,'rawBalance':'0'+target['rawBalance'],'ownerAddress':target['ownerAddress'].replace('abcdef','ABCDEF'),'requestedInstant':'2025-01-01T00:00:00Z','returnedInstant':'2025-01-01T00:00:00Z'})
for key,value in [('scope','wrong'),('normalizationReviewed',False),('unitDeclaration','ETH_FLOAT'),('providerReference',''),('providerReference','bad\nreference'),('network','BITCOIN_MAINNET'),('tokenId','btc'),('ownerAddress','0x'+'b'*40),('rawBalance','-1'),('rawBalance','1.0'),('rawBalance','1e18'),('rawBalance',123),('rawBalance','1'*1025),('requestedInstant',None),('requestedInstant','2025-01-01T00:00:00'),('requestedInstant','2025-02-30T00:00:00Z'),('returnedInstant','2025-01-01T00:00:01Z')]:run(source,{**target,key:value},None)
for key,value in [('scope','wrong'),('floatingPointOrFiatConversionApplied',True),('transactionOrFundTransferRequested',True),('fullWalletOrMigrationProven',True),('requestedInstant',None),('rawBalance','-1'),('network','ETHEREUM_SEPOLIA_TESTNET')]:run({**source,key:value},target,None)
run(source,{**target,'requestedInstant':'2025-01-02T00:00:00Z','returnedInstant':'2025-01-02T00:00:00Z'},None)
run({**source,'requestedInstant':'2099-01-01T00:00:00Z','returnedInstant':'2099-01-01T00:00:00Z'},{**target,'requestedInstant':'2099-01-01T00:00:00Z','returnedInstant':'2099-01-01T00:00:00Z'},None)
run(source,json.loads((root/'TARGET.example.json').read_text()),None)
run(source,target,None,raw_target='{"normalizationReviewed":true,"normalizationReviewed":false}')
run(source,target,None,raw_source='{"bad":NaN}')
run(source,target,None,raw_source='[]')
run(source,target,None,raw_target='x'*1048577)
run(source,target,None,existing=True)
print(json.dumps({'offlineCases':count,'writtenReports':reports,'networkDisabled':True,'awsCalls':False,'providerCalls':False,'fundOperations':False,'work':str(root)}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8'});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('Offline balance parity checks failed: '+work);
