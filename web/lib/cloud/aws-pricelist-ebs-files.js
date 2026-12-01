export const ebsPriceGuide=`# Regional EBS gp3 published-rate observation

1. Read separate USD monthly list rates for regional single-AZ gp3 capacity, extra IOPS and extra throughput. This is a rate observation, not a volume deployment, estate size, invoice or full TCO. Snapshots, backups, network, compute, IPv4, support, taxes, discounts and migration overlap are separate. No inventory, VM identifiers or customer quantities are sent to Pricing.
2. Approve the querying account, workload region and US-East1 metadata boundary/retention under the actual classification and agency rules. This initial recipe covers four US commercial workload regions; it does not qualify GovCloud/FIPS/classified processing or volume availability. STS and Pricing clients use fixed US-East1 endpoints with one-attempt reads. Owner and partition mismatches fail before price requests.
3. Install the approved requirements in a supported Python environment. Terraform checks account identity only. With approved credentials and pricing:GetProducts permission, run: python QUOTE.py --approve-quote-retention --output fresh-quote-directory. Keep the output directory protected. No existing directory/file is overwritten; failed reads or invalid metadata yield no combined report.
4. Each component keeps the exact SKU, product attributes, price-list version/publication date, effective term, dimension reference, raw unit and raw USD rate. Eligible prices require an unconditional full-range current On-Demand USD dimension. Duplicate conflicting metadata fails; empty, unknown-unit, future, conditional or ambiguous prices stay explicitly unpriced. The three requests are not an atomic vendor snapshot; reconcile dates/versions before using a quote.
5. Units are explicit. Capacity's vendor GB-Mo label refers to EBS provisioned GiB sizing; retain that vendor label alongside USD per provisioned GiB-month. IOPS-Mo is a monthly rate per extra provisioned IOPS. The verified throughput dimension is GiBps-mo: divide its rate by1024 to obtain USD per extra provisioned MiB/s-month. Do not multiply these monthly rates by730 hours or treat GiB/s as MiB/s.
6. gp3 includes3000 IOPS and125 MiB/s per actual volume with its capacity charge. Price only performance above each volume's included baseline; do not subtract one baseline from a whole estate or charge the baseline again. RVTools capacities do not establish required IOPS/throughput, the final volume count or performance utilization. Review actual volume sizing, limits, retention/proration and measured requirements separately. Capacity is provisioned storage, not merely used guest data; migration/rightsizing needs an explicit approved choice.
7. In the separate TCO calculator, select AWS and Capacity × monthly rate, match the Region or quote reference, then use Import AWS gp3 monthly-rate report to select QUOTE.json. Only one unambiguous complete report can supply the three monthly rates and provenance. Review the preserved destination capacity and, if needed, select Price billable extra IOPS / throughput and enter the measured quantities above each actual volume's baseline. Import preserves inventory quantities, compute inputs, manual performance quantities and other provider profiles; all rate fields remain editable. A complete monthly storage quote already includes its performance charges and is not combined with these unit-rate charges. This reader itself changes no calculator fields or exchange rates. Match backup/DR copies and existing shared disks once; an EC2 bundled instance quote already includes CPU and RAM together. No purchase, savings, cloud bill or complete migration is established here.

8. For an explicitly reviewed full-month target layout, use examples/aws-gp3-layout.json and docs/aws-gp3-layout.md in the toolkit. From the toolkit directory run node tools/build-aws-gp3-layout.mjs reviewed-layout.json fresh-output-directory (Node24+ and toolkit files required). Per-volume counts, GiB, IOPS and MiB/s are explicit; included performance is applied to each actual planned volume, never once to the estate. Import STORAGE-LAYOUT.json under AWS / Capacity × monthly rate / matching region. This intentionally updates target capacity/extras/rates, preserving source inventory/compute/other vendors; a rate-only import still preserves quantities. No volumes are provisioned. Qualify attachment/performance, encryption, backups, resilience and shared-disk/RDM compatibility separately; gp3 does not provide EBS Multi-Attach. Outposts, proration and other types are outside this layout calculator.

Primary references:
- https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/using-price-list-query-api.html
- https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_pricing_GetProducts.html
- https://aws.amazon.com/ebs/pricing/
- https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html
`;
export const ebsPriceProgram=String.raw`import argparse,datetime,decimal,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config

COMPONENTS={
 'capacity':('Storage','EBS Storage','EBS:VolumeUsage.gp3','GB-Mo','USD_per_provisioned_GiB_month'),
 'extraIops':('System Operation','EBS IOPS','EBS:VolumeP-IOPS.gp3','IOPS-Mo','USD_per_extra_provisioned_IOPS_month'),
 'extraThroughput':('Provisioned Throughput','EBS Throughput','EBS:VolumeP-Throughput.gp3','GiBps-mo','USD_per_extra_provisioned_MiBps_month')}
PREFIXES={'us-east-1':'','us-east-2':'USE2-','us-west-1':'USW1-','us-west-2':'USW2-'}
def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def load(raw):
    if len(raw)>1048576:raise ValueError('Oversized JSON entry')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate JSON key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def validate(c):
    if not isinstance(c,dict) or c.get('approved') is not True or not isinstance(c.get('region'),str) or c['region'] not in PREFIXES or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']) or c.get('volumeType')!='gp3':raise ValueError('Approved qualified querying account/region and gp3 scope required')
def clients(session=None):
    session=session or boto3.Session(region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {'sts':session.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com'),'pricing':session.client('pricing',config=cfg,endpoint_url='https://api.pricing.us-east-1.amazonaws.com')}
def filters(c,component):
    family,group,usage,unit,normalized=COMPONENTS[component]
    return [{'Type':'TERM_MATCH','Field':key,'Value':value} for key,value in [('productFamily',family),('regionCode',c['region']),('volumeApiName','gp3'),('locationType','AWS Region'),('ebsAzConfiguration','single-az'),('group',group)]]
def timestamp(value):
    if not isinstance(value,str):raise ValueError('Missing price timestamp')
    try:result=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except Exception:raise ValueError('Invalid price timestamp') from None
    if result.tzinfo is None:raise ValueError('Price timestamp lacks timezone')
    return result
def amount(value):
    if not isinstance(value,str) or len(value)>64 or not re.fullmatch(r'[0-9]+(?:\.[0-9]+)?',value):raise ValueError('Unexpected USD decimal rate')
    number=decimal.Decimal(value)
    if not number.is_finite() or number<0:raise ValueError('Invalid USD rate')
    return number
def collect(c,approved,session=None,now=None):
    validate(c)
    if not approved:raise ValueError('Approve quote retention before any request')
    now=now or datetime.datetime.now(datetime.timezone.utc)
    if now.tzinfo is None:raise ValueError('Observation timestamp lacks timezone')
    api=clients(session)
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Pricing caller metadata read failed') from None
    arn=re.fullmatch(r'arn:aws:(?:iam|sts)::([0-9]{12}):[^\s]+',str(identity.get('Arn','')))
    if identity.get('Account')!=c['account'] or not arn or arn.group(1)!=c['account']:raise ValueError('Wrong querying account/partition')
    components={};total=0;all_skus={}
    for component,(family,group,usage,expected_unit,normalized_unit) in COMPONENTS.items():
        token=None;tokens=set();seen={};products=[];quotes={};excluded=set()
        while True:
            try:page=api['pricing'].get_products(ServiceCode='AmazonEC2',FormatVersion='aws_v1',MaxResults=100,Filters=filters(c,component),**({'NextToken':token} if token else {}))
            except Exception:raise RuntimeError('Pricing component read failed; no combined quote available') from None
            if page.get('FormatVersion')!='aws_v1' or not isinstance(page.get('PriceList'),list):raise ValueError('Unexpected price-list response format')
            for raw in page['PriceList']:
                if not isinstance(raw,str):raise ValueError('Price entry must be JSON text')
                total+=len(raw.encode('utf-8'))
                if total>16*1024*1024:raise ValueError('Bounded price report limit reached')
                item=load(raw.encode('utf-8'))
                if not isinstance(item,dict) or not isinstance(item.get('product'),dict) or not isinstance(item['product'].get('attributes'),dict):raise ValueError('Invalid product metadata structure')
                product=item['product'];attributes=product['attributes'];sku=product.get('sku');version=item.get('version');publication=item.get('publicationDate')
                if not isinstance(sku,str) or not re.fullmatch(r'[A-Z0-9]{8,64}',sku) or item.get('serviceCode')!='AmazonEC2' or product.get('productFamily')!=family:raise ValueError('Unexpected service/SKU/product family')
                for field,value in [('regionCode',c['region']),('volumeApiName','gp3'),('locationType','AWS Region'),('ebsAzConfiguration','single-az'),('group',group),('usagetype',PREFIXES[c['region']]+usage),('operation','')]:
                    if attributes.get(field)!=value:raise ValueError('Returned product differs from exact regional gp3 component')
                if component=='capacity' and (attributes.get('storageMedia')!='SSD-backed' or attributes.get('volumeType')!='General Purpose'):raise ValueError('Unexpected gp3 capacity storage class')
                if component!='capacity' and attributes.get('provisioned')!='Yes':raise ValueError('Unexpected gp3 performance provisioned attribute')
                if not isinstance(version,str) or not version or len(version)>128:raise ValueError('Missing price-list version')
                timestamp(publication);digest=hashlib.sha256(encoded(item)).hexdigest()
                if sku in seen:
                    if seen[sku]!=digest:raise ValueError('Conflicting duplicate SKU across pages')
                    continue
                if sku in all_skus and all_skus[sku]!=digest:raise ValueError('Conflicting SKU across components')
                seen[sku]=digest;all_skus[sku]=digest
                if len(all_skus)>5000:raise ValueError('Bounded SKU report limit reached')
                products.append({'sku':sku,'priceListVersion':version,'publicationDate':publication,'productFamily':family,'attributes':{key:attributes.get(key) for key in ('regionCode','location','locationType','volumeApiName','ebsAzConfiguration','group','usagetype','operation','storageMedia','volumeType','provisioned')}})
                if timestamp(publication)>now:excluded.add('future-publication');continue
                terms=item.get('terms',{})
                if not isinstance(terms,dict) or not isinstance(terms.get('OnDemand',{}),dict):raise ValueError('Invalid On-Demand term structure')
                for term_key,term in terms.get('OnDemand',{}).items():
                    if not isinstance(term,dict):raise ValueError('Invalid term metadata')
                    if term.get('sku')!=sku or not isinstance(term_key,str) or not term_key.startswith(sku+'.'):raise ValueError('Unexpected On-Demand term SKU/reference')
                    effective=term.get('effectiveDate');when=timestamp(effective)
                    if when>now:excluded.add('future-effective-term');continue
                    if term.get('termAttributes'):excluded.add('conditional-term');continue
                    dimensions=term.get('priceDimensions',{})
                    if not isinstance(dimensions,dict):raise ValueError('Invalid price dimension structure')
                    for dimension_key,dimension in dimensions.items():
                        if not isinstance(dimension,dict):raise ValueError('Invalid dimension metadata')
                        if dimension.get('unit')!=expected_unit or dimension.get('beginRange')!='0' or dimension.get('endRange')!='Inf' or dimension.get('appliesTo')!=[]:excluded.add('unsupported-unit-tier-or-condition');continue
                        if dimension.get('rateCode')!=dimension_key or not isinstance(dimension_key,str) or not dimension_key.startswith(sku+'.'):raise ValueError('Unexpected dimension reference')
                        per_unit=dimension.get('pricePerUnit',{})
                        if not isinstance(per_unit,dict):raise ValueError('Invalid currency rate structure')
                        usd=per_unit.get('USD')
                        if usd is None:excluded.add('no-usd-rate');continue
                        raw_rate=amount(usd)
                        with decimal.localcontext() as context:
                            context.prec=96;normalized=raw_rate/decimal.Decimal(1024) if component=='extraThroughput' else raw_rate
                        row={'sku':sku,'termReference':term_key,'effectiveDate':effective,'dimensionReference':dimension_key,'currency':'USD','vendorUnit':expected_unit,'vendorUsdPerUnit':format(raw_rate,'f'),'normalizedUnit':normalized_unit,'normalizedUsdPerUnit':format(normalized,'f'),'normalizationDivisor':'1024' if component=='extraThroughput' else '1'}
                        if dimension_key in quotes and quotes[dimension_key]!=row:raise ValueError('Conflicting dimension rate')
                        quotes[dimension_key]=row
            if 'NextToken' not in page:break
            token=page['NextToken']
            if not isinstance(token,str) or not token or len(token)>8192 or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated/excessive price pagination')
            tokens.add(token)
        candidates=sorted(quotes.values(),key=lambda row:row['dimensionReference'])
        state='ONE_PUBLISHED_CANDIDATE' if len(candidates)==1 else 'AMBIGUOUS_MULTIPLE_CANDIDATES' if candidates else 'UNPRICED_NO_ELIGIBLE_MONTHLY_RATE' if products else 'UNPRICED_NO_MATCH'
        components[component]={'rateSelectionState':state,'selectedQuote':candidates[0] if len(candidates)==1 else None,'candidates':candidates,'products':sorted(products,key=lambda row:row['sku']),'excludedPriceReasons':sorted(excluded)}
    complete=all(component['selectedQuote'] is not None for component in components.values())
    return {'scope':'EBS_GP3_REGIONAL_SINGLE_AZ_MONTHLY_LIST_RATES_ONLY','observedAt':now.isoformat(),'pricingApiRegion':'us-east-1','workloadRegion':c['region'],'volumeType':'gp3','currency':'USD','rateSelectionState':'THREE_UNAMBIGUOUS_COMPONENTS' if complete else 'UNPRICED_OR_AMBIGUOUS_COMPONENTS','components':components,'includedPerVolumeBaseline':{'iops':3000,'throughputMiBps':125},'capacitySizingUnit':'GiB','vendorCapacityLabel':'GB-Mo','performanceRatesApplyOnlyAboveEachVolumeBaseline':True,'hourlyMultiplierApplied':False,'estateQuantitiesImported':False,'fullTcoCalculated':False,'tcoFieldsChanged':False,'purchaseOrDeploymentRequested':False,'accountInvoiceOrContractPriceProven':False,'capacityOrRegionalAvailabilityProven':False,'atomicPriceSnapshotGuaranteed':False}
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'QUOTE.json').open('xb') as target:target.write(encoded(report)+b'\n')
    literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060');fence=chr(96)*3
    text='# EBS gp3 monthly list-rate observation\n\nCapacity, extra IOPS and extra throughput are separate. Vendor GiB/s-month throughput rates are divided by1024 for MiB/s-month. These monthly rates are not multiplied by usage hours. Apply performance baselines per actual volume. No inventory/TCO inputs were changed or purchase/deployment requested.\n\n'+fence+'json\n'+literal+'\n'+fence+'\n'
    with (directory/'QUOTE.md').open('x',encoding='utf-8') as target:target.write(text)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--approve-quote-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if not args.approve_quote_retention:raise ValueError('Approve retained quote metadata')
    if Path(args.output).exists():raise FileExistsError('Use a fresh quote directory')
    c=load((Path(__file__).resolve().parent/'PRICE-CONFIG.json').read_bytes());report=collect(c,args.approve_quote_retention);write_report(args.output,report);print(json.dumps({'state':report['rateSelectionState'],'fullTcoCalculated':False,'purchaseOrDeploymentRequested':False}))
if __name__=='__main__':main()
`;
