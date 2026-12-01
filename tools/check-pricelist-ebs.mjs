/** Real SDK shapes/Stubber; captured public product attributes, synthetic rates only. */
import{mkdtempSync,writeFileSync,readFileSync,readdirSync,existsSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{parseAwsEbsRateObservation}from'../src/vmware/aws-price-observation.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_EBS_PRICELIST_SERVICE as b}from'../src/cloud/aws-pricelist-ebs-service.ts';import{WORK_TMP,ROOT}from'./work.mjs';
import{calculateAwsGp3Layout,GP3_LAYOUT_SCOPE}from'../src/vmware/aws-gp3-layout.ts';
const work=mkdtempSync(join(WORK_TMP,'pricelist-ebs-')),variants=[];
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){
 const result=b.build({...defaultValues(b),aws_region:region,account:'123456789012',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'QUOTE.py'),result.files['QUOTE.py']);variants.push(JSON.parse(result.files['PRICE-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));writeFileSync(join(work,'PRODUCTS.json'),readFileSync(join(ROOT,'tools/fixtures/aws-ebs-gp3-products.json')));
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,decimal,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
def no_network(*args,**kwargs):raise RuntimeError('Network disabled in SDK model checks')
socket.create_connection=no_network;socket.getaddrinfo=no_network;socket.socket.connect=no_network
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;m=runpy.run_path(str(root/'QUOTE.py'));variants=json.loads((root/'VARIANTS.json').read_text());products=json.loads((root/'PRODUCTS.json').read_text())['products']
now=datetime.datetime(2026,11,30,tzinfo=datetime.timezone.utc);count=0;reports=0
families={'capacity':'Storage','extraIops':'System Operation','extraThroughput':'Provisioned Throughput'}
units={'capacity':'GB-Mo','extraIops':'IOPS-Mo','extraThroughput':'GiBps-mo'}
rates={'capacity':'0.0712345600','extraIops':'0.0034567000','extraThroughput':'12.8000000000'}
s=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
sts=s.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com');pricing=s.client('pricing',config=cfg,endpoint_url='https://api.pricing.us-east-1.amazonaws.com')
class Session:
    def client(self,name,config,endpoint_url):
        assert config.region_name=='us-east-1' and config.use_fips_endpoint is False and config.retries=={'total_max_attempts':1,'mode':'standard'}
        assert name in ('sts','pricing') and endpoint_url==('https://sts.us-east-1.amazonaws.com' if name=='sts' else 'https://api.pricing.us-east-1.amazonaws.com')
        return sts if name=='sts' else pricing
def product(c,component,alternate=False):
    captured=next(item for item in products if item['attributes']['regionCode']==c['region'] and item['productFamily']==families[component]);item=copy.deepcopy(captured)
    sku='MODELSKU'+str(list(families).index(component)+1+(10 if alternate else 0)).zfill(8);item['sku']=sku;term=sku+'.MODELTERM0';dimension=term+'.MODELDIM00'
    return {'serviceCode':'AmazonEC2','version':'SYNTHETIC_RATES_NOT_A_QUOTE','publicationDate':'2026-11-24T00:00:00Z','product':item,'terms':{'OnDemand':{term:{'sku':sku,'effectiveDate':'2026-11-01T00:00:00Z','termAttributes':{},'priceDimensions':{dimension:{'rateCode':dimension,'unit':units[component],'beginRange':'0','endRange':'Inf','appliesTo':[],'pricePerUnit':{'USD':rates[component]}}}}}}}
errors={'approval','bad-config','bad-owner','bad-region','wrong-account','wrong-arn-account','wrong-partition','sts-error','pricing-error','second-component-error','product-service','product-family','product-region','product-volume','product-location','product-az','product-group','product-usage','product-operation','product-media','product-volume-class','product-provisioned','product-root','product-attributes','missing-version','missing-publication','naive-effective','bad-term-owner','bad-dimension-ref','negative-rate','numeric-rate','nondecimal-rate','bad-terms','bad-dimensions','bad-currency-map','invalid-json','duplicate-json','conflicting-page','repeated-token','empty-token','cross-component-sku','duplicate-config','nonfinite-config','existing-output'}
unpriced={'no-products','missing-capacity','missing-iops','missing-throughput','future-publication','future-term','conditional-term','unknown-unit','hourly-unit','tier','applies-to','no-usd','ambiguous'}
def run(config,scenario='valid',cli=False):
    global count,reports
    count+=1;c=copy.deepcopy(config);approved=True;output=root/('quote-'+str(count));items={component:product(c,component) for component in families};target='extraThroughput' if scenario in ('unknown-unit','high-precision','product-provisioned') else 'capacity'
    item=items[target];attrs=item['product']['attributes'];term=next(iter(item['terms']['OnDemand'].values()));dimension=next(iter(term['priceDimensions'].values()))
    if scenario=='approval':approved=False
    if scenario=='bad-config':c['volumeType']='gp2'
    if scenario=='bad-owner':c['account']='bad'
    if scenario=='bad-region':c['region']='us-gov-west-1'
    for test,key,value in [('product-region','regionCode','us-gov-west-1'),('product-volume','volumeApiName','gp2'),('product-location','locationType','AWS Outposts'),('product-az','ebsAzConfiguration','dual-az'),('product-group','group','wrong'),('product-usage','usagetype','WRONG-EBS:VolumeUsage.gp3'),('product-operation','operation','wrong'),('product-media','storageMedia','HDD'),('product-volume-class','volumeType','Provisioned IOPS'),('product-provisioned','provisioned','No')]:
        if scenario==test:attrs[key]=value
    if scenario=='product-service':item['serviceCode']='AmazonS3'
    if scenario=='product-family':item['product']['productFamily']='Compute Instance'
    if scenario=='product-root':items[target]=[]
    if scenario=='product-attributes':item['product']['attributes']=[]
    if scenario=='missing-version':item.pop('version')
    if scenario=='missing-publication':item.pop('publicationDate')
    if scenario=='future-publication':item['publicationDate']='2099-01-01T00:00:00Z'
    if scenario=='future-term':term['effectiveDate']='2099-01-01T00:00:00Z'
    if scenario=='naive-effective':term['effectiveDate']='2026-11-01T00:00:00'
    if scenario=='conditional-term':term['termAttributes']={'condition':'MODEL_TEST_ONLY'}
    if scenario=='bad-term-owner':term['sku']='DIFFERENTSKU0001'
    if scenario=='bad-dimension-ref':dimension['rateCode']='DIFFERENTSKU0001.MODELTERM0.MODELDIM00'
    if scenario=='negative-rate':dimension['pricePerUnit']['USD']='-1'
    if scenario=='numeric-rate':dimension['pricePerUnit']['USD']=1.25
    if scenario=='nondecimal-rate':dimension['pricePerUnit']['USD']='NaN'
    if scenario=='unknown-unit':dimension['unit']='MiBps-mo'
    if scenario=='hourly-unit':dimension['unit']='Hrs'
    if scenario=='tier':dimension['beginRange']='10'
    if scenario=='applies-to':dimension['appliesTo']=['CONDITIONAL_SKU']
    if scenario=='no-usd':dimension['pricePerUnit']={'EUR':'0.01'}
    if scenario=='bad-terms':item['terms']['OnDemand']=[]
    if scenario=='bad-dimensions':term['priceDimensions']=[]
    if scenario=='bad-currency-map':dimension['pricePerUnit']=[]
    if scenario=='zero-rate':dimension['pricePerUnit']['USD']='0'
    if scenario=='high-precision':dimension['pricePerUnit']['USD']='123456789012345678901234567890.1234567890123456789'
    if scenario=='fence':attrs['location']=chr(96)*3+'\n<script>MODEL_NOT_EXECUTED</script>'
    if scenario=='different-rate':dimension['pricePerUnit']['USD']='0.91234567'
    if scenario=='cross-component-sku':
        replacement=copy.deepcopy(items['extraIops']);old=replacement['product']['sku'];new=items['capacity']['product']['sku'];items['extraIops']=json.loads(json.dumps(replacement).replace(old,new))
    a,b=Stubber(sts),Stubber(pricing)
    early=scenario in ('approval','bad-config','bad-owner','bad-region') or cli and scenario in ('duplicate-config','nonfinite-config','existing-output')
    identity={'Account':config['account'],'Arn':'arn:aws:sts::'+config['account']+':assumed-role/ModelTest/fixture','UserId':'MODEL_TEST_ONLY'}
    if scenario=='wrong-account':identity['Account']='222222222222'
    if scenario=='wrong-arn-account':identity['Arn']=identity['Arn'].replace(config['account'],'222222222222')
    if scenario=='wrong-partition':identity['Arn']=identity['Arn'].replace('arn:aws:','arn:aws-us-gov:')
    if not early:
        if scenario=='sts-error':a.add_client_error('get_caller_identity',service_error_code='AccessDenied',service_message='MODEL_SECRET_ERROR_NOT_TO_PRINT')
        else:a.add_response('get_caller_identity',identity,{})
    if not early and scenario not in ('wrong-account','wrong-arn-account','wrong-partition','sts-error'):
        for component in families:
            real=next(p for p in products if p['attributes']['regionCode']==config['region'] and p['productFamily']==families[component])
            expected={'productFamily':families[component],**{key:real['attributes'][key] for key in ('regionCode','volumeApiName','locationType','ebsAzConfiguration','group')}}
            sent=m['filters'](config,component);assert {f['Field']:f['Value'] for f in sent}==expected and all(f['Type']=='TERM_MATCH' for f in sent)
            params={'ServiceCode':'AmazonEC2','FormatVersion':'aws_v1','MaxResults':100,'Filters':sent}
            if scenario=='pricing-error' or scenario=='second-component-error' and component=='extraIops':
                b.add_client_error('get_products',service_error_code='AccessDeniedException',service_message='MODEL_SECRET_ERROR_NOT_TO_PRINT',expected_params=params);break
            listing=[json.dumps(items[component])]
            if scenario=='no-products' or scenario=='missing-'+{'capacity':'capacity','extraIops':'iops','extraThroughput':'throughput'}[component]:listing=[]
            if component=='capacity':
                if scenario=='ambiguous':listing.append(json.dumps(product(config,component,True)))
                if scenario=='duplicate-same-page':listing+=listing
                if scenario=='invalid-json':listing=['{BROKEN']
                if scenario=='duplicate-json':listing=['{"serviceCode":"AmazonEC2",'+json.dumps(items[component])[1:]]
            page={'FormatVersion':'aws_v1','PriceList':listing}
            if component=='capacity' and scenario in ('duplicate-page','conflicting-page','repeated-token','sparse-page','empty-token'):
                page['NextToken']='' if scenario=='empty-token' else 'MODEL_TOKEN'
                if scenario=='sparse-page':page['PriceList']=[]
                b.add_response('get_products',page,params)
                if scenario!='empty-token':
                    second=copy.deepcopy(items[component])
                    if scenario=='conflicting-page':next(iter(next(iter(second['terms']['OnDemand'].values()))['priceDimensions'].values()))['pricePerUnit']['USD']='0.999'
                    second_page={'FormatVersion':'aws_v1','PriceList':[json.dumps(second)]}
                    if scenario=='repeated-token':second_page['NextToken']='MODEL_TOKEN'
                    b.add_response('get_products',second_page,{**params,'NextToken':'MODEL_TOKEN'})
                if scenario in ('conflicting-page','repeated-token','empty-token'):break
                continue
            b.add_response('get_products',page,params)
            if scenario in errors and scenario not in ('cross-component-sku','second-component-error'):
                if component==target:break
            if scenario=='cross-component-sku' and component=='extraIops':break
    report=None;error=None
    with a,b:
        try:
            if cli:
                raw=json.dumps(c)
                if scenario=='duplicate-config':raw='{"account":"duplicate",'+raw[1:]
                if scenario=='nonfinite-config':raw=raw[:-1]+',"bad":NaN}'
                (root/'PRICE-CONFIG.json').write_text(raw)
                if scenario=='existing-output':output.mkdir();(output/'keep.txt').write_text('MODEL_SENTINEL')
                original=boto3.Session;boto3.Session=lambda **_:Session();old_argv=sys.argv
                try:
                    sys.argv=['QUOTE.py','--output',str(output)]+(['--approve-quote-retention'] if approved else []);m['main']()
                finally:boto3.Session=original;sys.argv=old_argv
                report=json.loads((output/'QUOTE.json').read_text())
            else:report=m['collect'](c,approved,Session(),now);m['write_report'](output,report)
        except Exception as caught:error=caught
        a.assert_no_pending_responses();b.assert_no_pending_responses()
    if scenario in errors:
        assert error is not None,(scenario,report)
        assert isinstance(error,(ValueError,RuntimeError,FileExistsError)),(scenario,type(error),str(error))
        assert 'MODEL_SECRET_ERROR_NOT_TO_PRINT' not in str(error)
        assert not (output/'QUOTE.json').exists(),scenario
        if scenario=='existing-output':assert (output/'keep.txt').read_text()=='MODEL_SENTINEL'
        return
    assert error is None,(scenario,type(error),str(error))
    reports+=1;assert report['scope']=='EBS_GP3_REGIONAL_SINGLE_AZ_MONTHLY_LIST_RATES_ONLY'
    assert report['purchaseOrDeploymentRequested'] is False and report['tcoFieldsChanged'] is False and report['hourlyMultiplierApplied'] is False and report['estateQuantitiesImported'] is False
    if scenario in unpriced:
        assert report['rateSelectionState']=='UNPRICED_OR_AMBIGUOUS_COMPONENTS'
        assert any(row['selectedQuote'] is None for row in report['components'].values())
    else:
        assert report['rateSelectionState']=='THREE_UNAMBIGUOUS_COMPONENTS'
        throughput=report['components']['extraThroughput']['selectedQuote'];assert throughput['vendorUnit']=='GiBps-mo' and throughput['normalizationDivisor']=='1024'
        with decimal.localcontext() as context:
            context.prec=96;assert decimal.Decimal(throughput['normalizedUsdPerUnit'])*decimal.Decimal(1024)==decimal.Decimal(throughput['vendorUsdPerUnit'])
        if scenario!='high-precision':assert decimal.Decimal(throughput['normalizedUsdPerUnit'])==decimal.Decimal('0.0125')
        capacity=report['components']['capacity']['selectedQuote'];assert capacity['vendorUnit']=='GB-Mo'
        assert decimal.Decimal(capacity['normalizedUsdPerUnit'])==decimal.Decimal('0' if scenario=='zero-rate' else '0.91234567' if scenario=='different-rate' else rates['capacity'])
        assert report['includedPerVolumeBaseline']=={'iops':3000,'throughputMiBps':125}
    if scenario.startswith('duplicate-') or scenario=='sparse-page':assert len(report['components']['capacity']['products'])==1
    assert (output/'QUOTE.md').read_text().count(chr(96)*3)==2
for c in variants:run(c);run(c,cli=True)
scenarios=['approval','bad-config','bad-owner','bad-region','wrong-account','wrong-arn-account','wrong-partition','sts-error','pricing-error','second-component-error','product-service','product-family','product-region','product-volume','product-location','product-az','product-group','product-usage','product-operation','product-media','product-volume-class','product-provisioned','product-root','product-attributes','missing-version','missing-publication','future-publication','future-term','naive-effective','conditional-term','bad-term-owner','bad-dimension-ref','negative-rate','numeric-rate','nondecimal-rate','unknown-unit','hourly-unit','tier','applies-to','no-usd','bad-terms','bad-dimensions','bad-currency-map','invalid-json','duplicate-json','conflicting-page','repeated-token','empty-token','cross-component-sku','no-products','missing-capacity','missing-iops','missing-throughput','ambiguous','duplicate-same-page','duplicate-page','sparse-page','zero-rate','high-precision','fence','different-rate']
for scenario in scenarios:run(variants[0],scenario);run(variants[0],scenario,True)
for scenario in ['duplicate-config','nonfinite-config','existing-output']:run(variants[0],scenario,True)
try:m['load'](b'x'*1048577);raise AssertionError('oversized JSON accepted')
except ValueError:pass
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'configurations':len(variants),'writtenReports':reports,'allRatesSynthetic':True,'publicProductMetadataOnly':True,'networkDisabled':True,'awsCalls':False,'work':str(root)}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.status!==0)throw Error('EBS Price List SDK checks failed: '+work);
// Exercise the actual Python report contract against the production TCO importer.
// Incomplete reports must stay unpriced; never repair them with a fixture/default.
let imported=0,rejected=0;const regions=new Set(),layoutReports=new Map();
for(const directory of readdirSync(work).filter(name=>/^quote-\d+$/.test(name))){
 const reportPath=join(work,directory,'QUOTE.json');
 // The existing-output rejection case deliberately creates an empty directory.
 if(!existsSync(reportPath))continue;
 const report=JSON.parse(readFileSync(reportPath,'utf8'));
 if(report.rateSelectionState!=='THREE_UNAMBIGUOUS_COMPONENTS'){
  assert.throws(()=>parseAwsEbsRateObservation(report));rejected++;continue;
 }
 const observation=parseAwsEbsRateObservation(report);imported++;regions.add(observation.region);
 if(!layoutReports.has(observation.region))layoutReports.set(observation.region,report);
 assert.equal(observation.rates.capacityGiBMonth,report.components.capacity.selectedQuote.normalizedUsdPerUnit);
 assert.equal(observation.rates.extraIopsMonth,report.components.extraIops.selectedQuote.normalizedUsdPerUnit);
 assert.equal(observation.rates.extraMiBpsMonth,report.components.extraThroughput.selectedQuote.normalizedUsdPerUnit);
 assert.equal(observation.sources.length,3);assert.ok(!('quantity' in observation));
}
assert.equal(regions.size,4);assert.ok(imported>0&&rejected>0);
assert.equal(imported+rejected,JSON.parse(result.stdout.trim().split('\n').at(-1)).writtenReports);
console.log(JSON.stringify({tcoReportContract:{imported,rejected,regions:[...regions].sort()},allRatesSynthetic:true,awsCalls:false}));
for(const[region,rateReport]of layoutReports){const result=calculateAwsGp3Layout({scope:GP3_LAYOUT_SCOPE,currency:'USD',layoutReviewed:true,rateReport,groups:[{id:'baseline',volumes:2,sizeGiB:100,iops:3000,throughputMiBps:125},{id:'performance',volumes:3,sizeGiB:200,iops:6000,throughputMiBps:250}]});assert.equal(result.region,region);assert.equal(result.volumeCount,5);assert.equal(result.billableExtraIops,9000);assert.equal(result.billableExtraMiBps,375);assert.equal(result.monthlyStorageUsd,'92.7854480000');}
console.log(JSON.stringify({actualReaderPerVolumeLayouts:{regions:layoutReports.size,volumesPerLayout:5,perVolumeBaselines:true},allRatesSynthetic:true,awsCalls:false}));
