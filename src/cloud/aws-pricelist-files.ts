export const priceListGuide=`# EC2 bundled Linux or Windows Server LI list-price observation

1. This reads AWS Price List for one shared-tenancy Linux or Windows Server license-included EC2 instance type without SQL Server, Used capacity status and On-Demand USD instance-hour pricing. CPU and RAM are bundled in that instance price. In the Windows selection, the matched Windows Server license is included too; do not charge it again. Do not add a separate RAM or vCPU rate to it. EBS, snapshots, IPv4, data transfer, support, taxes, additional software fees, discounts, reservations, Savings Plans and Spot are not included. This is a compute-only input, not a full TCO or invoice. Windows BYOL, SQL Server and Optimize CPUs/custom CPU configurations require separate qualified quotes.
2. Select the workload region, operating-system/licensing profile and actual instance type, expected querying account and assumed usage hours. The Price List API is queried through api.pricing.us-east-1.amazonaws.com, independently of the workload-region product filter. Approve the actual identity/read access, US-East1 query metadata, selected region, classification/agency boundary and quote retention. This recipe does not qualify GovCloud/FIPS/classified processing, workload authorization, capacity or regional offering availability.
3. Install the reviewed requirements in an approved Python environment. Terraform verifies account identity only and performs no quote lookup, purchase or resource deployment. Run python QUOTE.py --approve-quote-retention --output fresh-quote-directory with approved credentials and scoped pricing:GetProducts access. The SDK uses explicit regional endpoints, matching signing region and one-attempt reads. No workload or account inventory is uploaded. An AWS_ENDPOINT_URL environment setting cannot redirect these pinned clients.
4. QUOTE.json and QUOTE.md contain observed SKU/version/publication/term/effective-time/price-dimension references, exact matching product attributes, default instance vCPU/memory metadata and eligible USD per-instance-hour rates. Memory vendor text is retained; a recognized GiB value also shows decimal GB. These are instance specifications, not allocated estate totals or physical host cores. Vendor text is literal JSON. Protect the exclusively created directory; no output is overwritten. API errors, invalid metadata or conflicting duplicate SKU pages yield no mixed report.
5. A single unambiguous currently effective, unconditional Hrs dimension can yield hourly and selected-hours compute amounts. Empty matches, missing hourly rates and multiple candidates remain explicitly unpriced or ambiguous, never zero and never silently the cheapest candidate. Future terms, other units, tiered ranges and conditional prices are not selected. Published list prices and account/contract invoices can differ; observation is not a purchasing commitment or guaranteed current bill.
6. Match the actual instance count, region, OS/software, tenancy, purchase term, usage hours, EBS performance/capacity, egress and other charges before using the quote in the separate TCO calculator. Review any CPU optimization and license components independently. This program changes no TCO fields or exchange rates and buys no instance. Record source/effective/observation dates and quote assumptions with the project; calculate the full estate and migration/overlap costs separately. A lower cloud bill or saving is not promised.
7. To transfer a complete report locally, select AWS, Hourly instance rate and On-demand in the separate TCO calculator, match Region or quote reference, and use the AWS bundled EC2 compute report import to select QUOTE.json. The import applies only the bundled hourly rate, region and provenance. Confirm Billable compute units is the actual destination instance count; it is not the RVTools vCPU total. Current billable hours, instance count, inventory quantities, storage rates and other vendor profiles are preserved. Report hours are not substituted into your scenario. CPU and RAM are included in this compute rate; do not add them separately. One instance-type quote is not a full heterogeneous estate sizing plan. Rate fields remain editable, with imported-source and edited-rate indicators.
8. For several Linux and/or Windows Server license-included instance groups in one region, select AWS / Monthly compute quote / On-demand in the separate TCO calculator. Build reviewed EC2 compute groups with strict quote-file imports and explicit OS/licensing, matching instance quote, counts and hours; preview, review and apply or export the portable portfolio. Windows Server licensing is already bundled once. For RVTools identities, Assign RVTools VMs to EC2 targets is a separate one-source-VM/one-instance flow: explicit OS/quote/hours or reasoned exclusion for every selected identity, exact scope coverage and reviewed target fit. It does not infer OS/licensing, consolidate VMs or prove capacity. Export coverage to resume later; restore requires the matching current identities/capacities/guest OS/scope and renewed owner review. Historical out-of-scope rows are report-only. Inventory/storage/shared RDM quantities stay separate. The local command alternative is node tools/build-aws-compute-portfolio.mjs reviewed-mapping.json fresh-output-directory; see docs/aws-compute-portfolio.md. Its original scope remains Linux-only for compatibility; the explicit mixed-OS scope supports LINUX and WINDOWS_LI groups. The toolkit command requires toolkit files and Node24+, not just this extracted Python package. Counts are not RVTools vCPU totals; other regions/purchase models, paid Linux/SQL/BYOL/software and full migration suitability remain separate.

https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/using-price-list-query-api.html
https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_pricing_GetProducts.html
https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/billing-info-fields.html
https://docs.aws.amazon.com/prescriptive-guidance/latest/migration-microsoft-workloads-aws/licensing-microsoft-workloads.html
`;
export const priceListProgram=String.raw`import argparse,datetime,decimal,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config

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
    if not isinstance(c,dict) or c.get('platform','LINUX') not in ('LINUX','WINDOWS_LI'):raise ValueError('Select shared Linux or Windows Server license included without SQL Server')
    if c.get('approved') is not True or c.get('region') not in ('us-east-1','us-east-2','us-west-1','us-west-2') or not re.fullmatch(r'[0-9]{12}',c.get('account','')) or not re.fullmatch(r'[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*',c.get('instance','')) or len(c['instance'])>64 or type(c.get('hours')) is not int or not 1<=c['hours']<=744:raise ValueError('Approved qualified owner/region/instance and1–744usage hours required')
def clients(session=None):
    session=session or boto3.Session(region_name='us-east-1');cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {'sts':session.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com'),'pricing':session.client('pricing',config=cfg,endpoint_url='https://api.pricing.us-east-1.amazonaws.com')}
def product_values(c):return [('regionCode',c['region']),('instanceType',c['instance']),('operatingSystem','Windows' if c.get('platform')=='WINDOWS_LI' else 'Linux'),('tenancy','Shared'),('preInstalledSw','NA'),('capacitystatus','Used'),('licenseModel','No License required')]+([('operation','RunInstances:0002')] if c.get('platform')=='WINDOWS_LI' else [])
def filters(c):return [{'Type':'TERM_MATCH','Field':key,'Value':value} for key,value in [('productFamily','Compute Instance'),*product_values(c)]]
def timestamp(value):
    if not isinstance(value,str):raise ValueError('Missing price timestamp')
    try:result=datetime.datetime.fromisoformat(value.replace('Z','+00:00'))
    except Exception:raise ValueError('Invalid price timestamp') from None
    if result.tzinfo is None:raise ValueError('Price timestamp lacks timezone')
    return result
def amount(value):
    if not isinstance(value,str) or not re.fullmatch(r'[0-9]+(?:\.[0-9]+)?',value) or len(value)>64:raise ValueError('Unexpected USD decimal price')
    number=decimal.Decimal(value)
    if not number.is_finite() or number<0:raise ValueError('Invalid USD price')
    return number
def collect(c,approved,session=None,now=None):
    validate(c)
    if not approved:raise ValueError('Approve selected quote metadata retention before any request')
    now=now or datetime.datetime.now(datetime.timezone.utc)
    if now.tzinfo is None:raise ValueError('Observation timestamp lacks timezone')
    api=clients(session)
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Pricing caller metadata read failed') from None
    if identity.get('Account')!=c['account'] or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Wrong querying account/partition')
    token=None;tokens=set();seen={};products=[];quotes={};excluded=set();total=0
    while True:
        try:page=api['pricing'].get_products(ServiceCode='AmazonEC2',FormatVersion='aws_v1',MaxResults=100,Filters=filters(c),**({'NextToken':token} if token else {}))
        except Exception:raise RuntimeError('Pricing read failed; no quote or zero-cost assumption is available') from None
        if page.get('FormatVersion')!='aws_v1' or 'PriceList' not in page:raise ValueError('Unexpected price-list response format')
        for raw in page['PriceList']:
            if not isinstance(raw,str):raise ValueError('Price entry must be JSON text')
            total+=len(raw.encode('utf-8'))
            if total>16*1024*1024:raise ValueError('Bounded price report limit reached')
            item=load(raw.encode('utf-8'));product=item.get('product',{});attributes=product.get('attributes',{});sku=product.get('sku');version=item.get('version');publication=item.get('publicationDate')
            if not isinstance(sku,str) or not re.fullmatch(r'[A-Z0-9]{8,64}',sku) or item.get('serviceCode')!='AmazonEC2' or product.get('productFamily')!='Compute Instance':raise ValueError('Unexpected service/SKU/product family')
            for field,value in product_values(c):
                if attributes.get(field)!=value:raise ValueError('Returned product differs from exact workload/platform filters')
            if not isinstance(version,str) or not version or len(version)>128:raise ValueError('Missing price-list version')
            timestamp(publication)
            digest=hashlib.sha256(encoded(item)).hexdigest()
            if sku in seen:
                if seen[sku]!=digest:raise ValueError('Conflicting duplicate SKU; prices changed across pages')
                continue
            seen[sku]=digest
            if len(seen)>5000:raise ValueError('Bounded SKU report limit reached')
            vcpu=attributes.get('vcpu');memory=attributes.get('memory')
            if not isinstance(vcpu,str) or not re.fullmatch(r'[1-9][0-9]{0,5}',vcpu) or not isinstance(memory,str) or len(memory)>128:raise ValueError('Missing instance vCPU/memory metadata')
            match=re.fullmatch(r'([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s+GiB',memory);gib=decimal.Decimal(match.group(1).replace(',','')) if match else None
            selected={key:attributes.get(key) for key in ('instanceType','regionCode','location','operatingSystem','tenancy','preInstalledSw','capacitystatus','operation','usagetype','licenseModel')};selected.update(sku=sku,priceListVersion=version,publicationDate=publication,defaultInstanceVcpus=int(vcpu),vendorMemoryText=memory,memoryGiB=format(gib,'f') if gib is not None else None,memoryGB=format(gib*decimal.Decimal(1073741824)/decimal.Decimal(1000000000),'f') if gib is not None else None)
            products.append(selected)
            if timestamp(publication)>now:excluded.add('future-publication');continue
            for term_key,term in item.get('terms',{}).get('OnDemand',{}).items():
                if term.get('sku')!=sku or not isinstance(term_key,str) or not term_key.startswith(sku+'.'):raise ValueError('Unexpected On-Demand term SKU/reference')
                effective=term.get('effectiveDate');when=timestamp(effective)
                if when>now:excluded.add('future-effective-term');continue
                if term.get('termAttributes'):excluded.add('conditional-term');continue
                for dimension_key,dimension in term.get('priceDimensions',{}).items():
                    if dimension.get('unit')!='Hrs' or dimension.get('beginRange')!='0' or dimension.get('endRange')!='Inf' or dimension.get('appliesTo')!=[]:excluded.add('non-hourly-tiered-or-conditional-dimension');continue
                    if dimension.get('rateCode')!=dimension_key or not isinstance(dimension_key,str) or not dimension_key.startswith(sku+'.'):raise ValueError('Unexpected price dimension reference')
                    usd=dimension.get('pricePerUnit',{}).get('USD')
                    if usd is None:excluded.add('no-usd-price');continue
                    price=amount(usd);row={'sku':sku,'termReference':term_key,'effectiveDate':effective,'dimensionReference':dimension_key,'currency':'USD','unit':'per-instance-hour','usdPerHour':format(price,'f'),'selectedHours':c['hours'],'usdForSelectedHours':format(price*decimal.Decimal(c['hours']),'f')}
                    if dimension_key in quotes and quotes[dimension_key]!=row:raise ValueError('Conflicting price dimension')
                    quotes[dimension_key]=row
        token=page.get('NextToken')
        if not token:break
        if not isinstance(token,str) or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated/excessive price pagination')
        tokens.add(token)
    candidates=sorted(quotes.values(),key=lambda row:row['dimensionReference']);state='ONE_PUBLISHED_CANDIDATE' if len(candidates)==1 else 'AMBIGUOUS_MULTIPLE_CANDIDATES' if candidates else 'UNPRICED_NO_ELIGIBLE_HOURLY_RATE' if products else 'UNPRICED_NO_MATCH'
    report={'scope':'EC2_WINDOWS_LICENSE_INCLUDED_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY' if c.get('platform')=='WINDOWS_LI' else 'EC2_LINUX_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY','observedAt':now.isoformat(),'pricingApiRegion':'us-east-1','workloadRegion':c['region'],'instanceType':c['instance'],'usageHoursAssumed':c['hours'],'currency':'USD','rateSelectionState':state,'selectedQuote':candidates[0] if len(candidates)==1 else None,'candidates':candidates,'products':sorted(products,key=lambda row:row['sku']),'excludedPriceReasons':sorted(excluded),'cpuAndRamIncludedTogether':True,'separateCpuOrRamChargesAdded':False,'capacityOrRegionalAvailabilityProven':False,'accountInvoiceOrContractPriceProven':False,'fullTcoCalculated':False,'tcoFieldsChanged':False,'purchaseOrDeploymentRequested':False,'atomicPriceSnapshotGuaranteed':False}
    if c.get('platform')=='WINDOWS_LI':report.update(windowsServerLicenseIncluded=True,sqlServerIncluded=False,defaultInstanceCpuConfiguration=True)
    return report
def write_report(path,report):
    directory=Path(path);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'QUOTE.json').open('xb') as target:target.write(encoded(report)+b'\n')
    literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060');fence=chr(96)*3
    platform='Windows Server license-included' if report.get('windowsServerLicenseIncluded') is True else 'Linux'
    licensing=' Windows Server licensing is included in this matched full-instance rate; do not add a separate Windows license charge. SQL Server and custom CPU configurations are not priced.' if report.get('windowsServerLicenseIncluded') is True else ''
    text='# EC2 '+platform+' compute list-price observation\n\nCPU and RAM are bundled together. This report adds no separate CPU/RAM charge.'+licensing+' Selected-hours compute estimate only; EBS, network, IPv4, backup, support, taxes, discounts and other charges are separate. Missing or ambiguous prices remain unpriced, not zero. Published list prices are not account invoices, capacity guarantees or full TCO. No purchase, deployment or TCO change was requested.\n\n'+fence+'json\n'+literal+'\n'+fence+'\n'
    with (directory/'QUOTE.md').open('x',encoding='utf-8') as target:target.write(text)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--approve-quote-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if not args.approve_quote_retention:raise ValueError('Approve retained query/product/quote metadata')
    if Path(args.output).exists():raise FileExistsError('Use a fresh quote directory')
    c=load((Path(__file__).resolve().parent/'PRICE-CONFIG.json').read_bytes());report=collect(c,args.approve_quote_retention);write_report(args.output,report);print(json.dumps({'state':report['rateSelectionState'],'purchaseOrDeploymentRequested':False,'fullTcoCalculated':False}))
if __name__=='__main__':main()
`;
