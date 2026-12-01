/** Published-price parsing with real SDK shapes/Stubber. All prices here are synthetic test fixtures. */
import{mkdtempSync,writeFileSync,readFileSync,readdirSync,existsSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{parseAwsEc2RateObservation}from'../src/vmware/aws-price-observation.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_PRICELIST_SERVICE as b}from'../src/cloud/aws-pricelist-service.ts';import{WORK_TMP}from'./work.mjs';
import{calculateAwsComputePortfolio,EC2_PORTFOLIO_SCOPE}from'../src/vmware/aws-compute-portfolio.ts';
const work=mkdtempSync(join(WORK_TMP,'pricelist-')),variants=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const instance of ['m6i.large','c7g.xlarge','r7i.4xlarge'])for(const hours of [1,672,696,720,730,744]){
 const r=b.build({...defaultValues(b),aws_region:region,account:'123456789012',instance,hours,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'QUOTE.py'),r.files['QUOTE.py']);variants.push(JSON.parse(r.files['PRICE-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,decimal,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'QUOTE.py'));variants=json.loads((root/'VARIANTS.json').read_text());now=datetime.datetime(2026,11,29,tzinfo=datetime.timezone.utc);count=0;reports=0
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'});sts=s.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com');pricing=s.client('pricing',config=cfg,endpoint_url='https://api.pricing.us-east-1.amazonaws.com');assert pricing.meta.endpoint_url=='https://api.pricing.us-east-1.amazonaws.com'
class Session:
    def __init__(self,region_name='us-east-1'):assert region_name=='us-east-1'
    def client(self,name,config,endpoint_url):
        assert name in ('sts','pricing') and config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'};assert endpoint_url==('https://sts.us-east-1.amazonaws.com' if name=='sts' else 'https://api.pricing.us-east-1.amazonaws.com');return sts if name=='sts' else pricing
def product(c,sku=None,rate='0.1234567890'):
    sku=sku or 'MODELCPU'+str(('us-east-1','us-east-2','us-west-1','us-west-2').index(c['region'])).zfill(4)+str(('m6i.large','c7g.xlarge','r7i.4xlarge').index(c['instance'])).zfill(4)
    term=sku+'.TESTTERM01';dimension=term+'.TESTDIM001';cpu,ram={'m6i.large':('2','8 GiB'),'c7g.xlarge':('4','8 GiB'),'r7i.4xlarge':('16','128 GiB')}[c['instance']]
    return {'serviceCode':'AmazonEC2','version':'TEST_FIXTURE_NOT_A_REAL_QUOTE','publicationDate':'2026-11-01T00:00:00Z','product':{'sku':sku,'productFamily':'Compute Instance','attributes':{'regionCode':c['region'],'instanceType':c['instance'],'operatingSystem':'Linux','tenancy':'Shared','preInstalledSw':'NA','capacitystatus':'Used','licenseModel':'No License required','vcpu':cpu,'memory':ram,'operation':'RunInstances','usagetype':'TEST_ONLY'}},'terms':{'OnDemand':{term:{'sku':sku,'effectiveDate':'2026-11-01T00:00:00Z','termAttributes':{},'priceDimensions':{dimension:{'rateCode':dimension,'unit':'Hrs','beginRange':'0','endRange':'Inf','appliesTo':[],'pricePerUnit':{'USD':rate}}}}}}}
def run(c,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(c);approved=True;output=root/('quote-'+str(count));synthetic_rate={'us-east-1':'0.1234567890','us-east-2':'0.2345678901','us-west-1':'0.3456789012','us-west-2':'0.4567890123'}[c['region']];item=product(c,rate=synthetic_rate);attr=item['product']['attributes'];term=next(iter(item['terms']['OnDemand'].values()));dim=next(iter(term['priceDimensions'].values()));items=[item]
    if scenario=='approval':approved=False
    if scenario=='config-owner':c['account']='123'
    if scenario=='region-input':c['region']='us-gov-west-1'
    if scenario=='hours-input':c['hours']=True
    if scenario=='product-service':item['serviceCode']='AmazonRDS'
    if scenario=='product-family':item['product']['productFamily']='Storage'
    if scenario=='product-region':attr['regionCode']='eu-west-1'
    if scenario=='product-instance':attr['instanceType']='m6i.xlarge'
    if scenario=='product-os':attr['operatingSystem']='Windows'
    if scenario=='product-software':attr['preInstalledSw']='SQL Ent'
    if scenario=='product-tenancy':attr['tenancy']='Dedicated'
    if scenario=='product-capacity':attr['capacitystatus']='UnusedCapacityReservation'
    if scenario=='product-license':attr['licenseModel']='License included'
    if scenario=='product-vcpu':attr['vcpu']='unknown'
    if scenario=='memory-unknown':attr['memory']='8 GB'
    if scenario=='memory-decimal':attr['memory']='30.5 GiB'
    if scenario=='memory-comma':attr['memory']='1,024 GiB'
    if scenario=='version-markup':item['version']='test'+chr(96)*3+'\n[external](https://example.invalid)'
    if scenario=='publication-missing':del item['publicationDate']
    if scenario=='future-publication':item['publicationDate']='2099-01-01T00:00:00Z'
    if scenario=='future-term':term['effectiveDate']='2099-01-01T00:00:00Z'
    if scenario=='naive-term':term['effectiveDate']='2026-11-01T00:00:00'
    if scenario=='conditional-term':term['termAttributes']={'condition':'TEST_ONLY'}
    if scenario=='dimension-unit':dim['unit']='GB-Mo'
    if scenario=='dimension-range':dim['endRange']='100'
    if scenario=='dimension-condition':dim['appliesTo']=['OTHER_SKU']
    if scenario=='dimension-condition-missing':del dim['appliesTo']
    if scenario=='dimension-reference':dim['rateCode']='OTHER_REFERENCE'
    if scenario=='term-owner':term['sku']='OTHER_SKU'
    if scenario=='currency':dim['pricePerUnit']={'EUR':'0.123'}
    if scenario=='negative-rate':dim['pricePerUnit']['USD']='-1'
    if scenario=='nonfinite-rate':dim['pricePerUnit']['USD']='NaN'
    if scenario=='nondecimal-rate':dim['pricePerUnit']['USD']='1e-3'
    if scenario=='different-rate':dim['pricePerUnit']['USD']='0.9876543210'
    if scenario=='zero-rate':dim['pricePerUnit']['USD']='0'
    if scenario=='no-ondemand':item['terms']={'Reserved':{}}
    if scenario=='no-products':items=[]
    if scenario=='multiple-skus':items.append(product(c,'TESTSKU000000002','0.9876543210'))
    if scenario=='duplicate-sku':items.append(copy.deepcopy(item))
    if scenario=='conflicting-sku':other=copy.deepcopy(item);other['version']='CHANGED';items.append(other)
    if scenario=='existing-output':output.mkdir();(output/'KEEP.txt').write_text('UNCHANGED')
    a,b=Stubber(sts),Stubber(pricing);early=scenario in ('approval','config-owner','region-input','hours-input') or cli and scenario in ('existing-output','duplicate-config','nonfinite-config');product_fail=scenario in ('product-service','product-family','product-region','product-instance','product-os','product-software','product-tenancy','product-capacity','product-license','product-vcpu','publication-missing','naive-term','dimension-reference','term-owner','negative-rate','nonfinite-rate','nondecimal-rate','conflicting-sku','duplicate-json','invalid-json')
    conditions=[('productFamily','Compute Instance'),('regionCode',c['region']),('instanceType',c['instance']),('operatingSystem','Linux'),('tenancy','Shared'),('preInstalledSw','NA'),('capacitystatus','Used'),('licenseModel','No License required')];params={'ServiceCode':'AmazonEC2','FormatVersion':'aws_v1','MaxResults':100,'Filters':[{'Type':'TERM_MATCH','Field':field,'Value':value} for field,value in conditions]}
    if not early:
        a.add_response('get_caller_identity',{'Account':'000000000000' if scenario=='caller' else c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/Approved','UserId':'TESTUSER'},{})
        if scenario!='caller':
            if scenario=='denied':b.add_client_error('get_products',service_error_code='AccessDeniedException',service_message='SENSITIVE_SERVICE_ERROR',expected_params=params)
            else:
                strings=[json.dumps(item) for item in items]
                if scenario=='duplicate-json':strings=[strings[0][:-1]+',"serviceCode":"AmazonEC2"}']
                if scenario=='invalid-json':strings=['not-json']
                page={'FormatVersion':'wrong' if scenario=='format' else 'aws_v1','PriceList':strings}
                if scenario=='missing-list':del page['PriceList']
                if scenario in ('pagination','pagination-cycle','pagination-conflict'):page['NextToken']='page2'
                b.add_response('get_products',page,params)
                if scenario in ('pagination','pagination-cycle','pagination-conflict'):
                    second=copy.deepcopy(item)
                    if scenario=='pagination-conflict':second['version']='CHANGED'
                    b.add_response('get_products',{'FormatVersion':'aws_v1','PriceList':[json.dumps(second)],**({'NextToken':'page2'} if scenario=='pagination-cycle' else {})},{**params,'NextToken':'page2'})
    unpriced=scenario in ('future-publication','future-term','conditional-term','dimension-unit','dimension-range','dimension-condition','dimension-condition-missing','currency','no-ondemand','no-products');success=not early and not product_fail and scenario not in ('caller','denied','format','missing-list','pagination-cycle','pagination-conflict') or cli and scenario=='valid';a.activate();b.activate();failure=None;argv=sys.argv;old_session=boto3.Session
    try:
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw=raw[:-1]+',"hours":730}'
                if scenario=='nonfinite-config':raw=raw[:-1]+',"extra":NaN}'
                (root/'PRICE-CONFIG.json').write_text(raw);boto3.Session=Session;sys.argv=['QUOTE.py','--output',str(output)]+(['--approve-quote-retention'] if approved else []);m['main']();report=json.loads((output/'QUOTE.json').read_text())
            else:report=m['collect'](c,approved,Session(),now=now);m['write_report'](output,report)
        except Exception as exc:failure=exc
        assert (failure is None)==success,(scenario,failure)
        if success:
            assert report['cpuAndRamIncludedTogether'] is True
            for key in ('separateCpuOrRamChargesAdded','capacityOrRegionalAvailabilityProven','accountInvoiceOrContractPriceProven','fullTcoCalculated','tcoFieldsChanged','purchaseOrDeploymentRequested','atomicPriceSnapshotGuaranteed'):assert report[key] is False
            if unpriced or scenario=='multiple-skus':assert report['selectedQuote'] is None
            else:
                quote=report['selectedQuote'];assert quote['unit']=='per-instance-hour' and quote['currency']=='USD';assert decimal.Decimal(quote['usdForSelectedHours'])==decimal.Decimal(dim['pricePerUnit']['USD'])*c['hours'];assert decimal.Decimal(quote['usdPerHour'])==decimal.Decimal(dim['pricePerUnit']['USD'])
            if scenario=='multiple-skus':assert report['rateSelectionState']=='AMBIGUOUS_MULTIPLE_CANDIDATES' and len(report['candidates'])==2
            if scenario=='no-products':assert report['rateSelectionState']=='UNPRICED_NO_MATCH'
            if scenario=='memory-unknown':assert report['products'][0]['memoryGiB'] is None
            if scenario=='memory-decimal':assert report['products'][0]['memoryGiB']=='30.5' and report['products'][0]['memoryGB']=='32.749125632'
            if scenario=='memory-comma':assert report['products'][0]['memoryGiB']=='1024' and report['products'][0]['memoryGB']=='1099.511627776'
            assert (output/'QUOTE.md').read_text().count(chr(96)*3)==2;reports+=1
        else:
            if scenario=='existing-output':assert (output/'KEEP.txt').read_text()=='UNCHANGED'
            else:assert not output.exists()
            if scenario=='denied':assert 'SENSITIVE_SERVICE_ERROR' not in str(failure) and failure.__suppress_context__
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    finally:a.deactivate();b.deactivate();sys.argv=argv;boto3.Session=old_session
for c in variants:run(c)
for scenario in ('approval','config-owner','region-input','hours-input','caller','product-service','product-family','product-region','product-instance','product-os','product-software','product-tenancy','product-capacity','product-license','product-vcpu','memory-unknown','memory-decimal','memory-comma','version-markup','publication-missing','future-publication','future-term','naive-term','conditional-term','dimension-unit','dimension-range','dimension-condition','dimension-condition-missing','dimension-reference','term-owner','currency','negative-rate','nonfinite-rate','nondecimal-rate','no-ondemand','no-products','multiple-skus','duplicate-sku','conflicting-sku','duplicate-json','invalid-json','format','missing-list','pagination','pagination-cycle','pagination-conflict','denied'):run(variants[0],scenario)
for scenario in ('valid','existing-output','duplicate-config','nonfinite-config'):run(variants[0],scenario,cli=True)
run(variants[0],'different-rate');run(variants[0],'zero-rate')
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'configurations':len(variants),'writtenReports':reports,'allPricesSyntheticTestFixtures':True,'work':str(root),'awsCalls':False}))
`);
const r=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');if(r.status!==0)throw Error('Price List SDK checks failed: '+work);
let imported=0,rejected=0;const regions=new Set(),portfolioSources=new Map();
for(const directory of readdirSync(work).filter(name=>/^quote-\d+$/.test(name))){
 const reportPath=join(work,directory,'QUOTE.json');if(!existsSync(reportPath))continue;
 const report=JSON.parse(readFileSync(reportPath,'utf8'));
 if(report.rateSelectionState!=='ONE_PUBLISHED_CANDIDATE'){assert.throws(()=>parseAwsEc2RateObservation(report));rejected++;continue;}
 // An unknown vendor memory format is deliberately retained by the reader,
 // but cannot be used as recognized GiB instance specifications in the TCO.
 if(report.products.some(product=>product.sku===report.selectedQuote.sku&&(product.memoryGiB===null||/[\u0000-\u001f\u007f]/.test(product.priceListVersion)))){assert.throws(()=>parseAwsEc2RateObservation(report));rejected++;continue;}
 const observation=parseAwsEc2RateObservation(report);imported++;regions.add(observation.region);
 if(observation.region==='us-east-1'&&!portfolioSources.has(observation.instanceType))portfolioSources.set(observation.instanceType,report);
 assert.equal(observation.usdPerInstanceHour,report.selectedQuote.usdPerHour);assert.equal(observation.instanceType,report.instanceType);assert.ok(!('quantity' in observation));
}
assert.equal(imported+rejected,JSON.parse(r.stdout.trim().split('\n').at(-1)).writtenReports);assert.equal(regions.size,4);assert.ok(imported>0&&rejected>0);
console.log(JSON.stringify({tcoComputeReportContract:{imported,rejected,regions:[...regions].sort()},allRatesSynthetic:true,awsCalls:false}));
assert.equal(portfolioSources.size,3);const observations=[...portfolioSources.values()].map((report,index)=>({id:'type-'+index,report}));
const portfolio=calculateAwsComputePortfolio({scope:EC2_PORTFOLIO_SCOPE,currency:'USD',mappingReviewed:true,observations,groups:observations.map((row,index)=>({id:'group-'+index,observationId:row.id,instances:index+1,hours:'730'}))});
assert.equal(portfolio.instanceCount,6);assert.equal(portfolio.monthlyComputeUsd,'540.7407358200');
console.log(JSON.stringify({actualReaderReportPortfolio:{types:portfolio.groups.length,instances:portfolio.instanceCount,monthlyComputeUsd:portfolio.monthlyComputeUsd},allRatesSynthetic:true,awsCalls:false}));
