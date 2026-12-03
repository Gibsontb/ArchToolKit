/** Validate a local rate observation; this does not authenticate an invoice or call AWS. */
                                     
                         
                             
                                                                                                                   
                                                                                                                                                                                                                                              
 

                                     
                                             
                                                
                         
                             
                               
                                     
                                
                                    
                              
                      
                          
                              
                              
                            
 
                                        
function object(value        ,label       )            {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error(label+' must be an object.');
  return value               ;
}
function text(value        ,label       ,max=256)       {
  if(typeof value!=='string'||!value||value.length>max||/[\u0000-\u001f\u007f]/.test(value))throw Error('Invalid '+label+'.');
  return value;
}
function instant(value        ,label       )       {
  const raw=text(value,label);
  if(!/(?:Z|[+-]\d{2}:\d{2})$/.test(raw)||!Number.isFinite(Date.parse(raw)))throw Error(label+' needs an explicit valid timestamp/timezone.');
  return Date.parse(raw);
}
function decimal(value        )                                             {
  const raw=text(value,'decimal rate',96);
  if(!/^[0-9]+(?:\.[0-9]+)?$/.test(raw))throw Error('Rates must be nonnegative decimal strings.');
  const [whole,fraction='']=raw.split('.');
  return {raw,coefficient:BigInt(whole +fraction),scale:fraction.length};
}

/** Bundled shared On-Demand Linux or Windows LI; never infer estate instance count. */
export function parseAwsEc2RateObservation(value        )                   {
  const report=object(value,'Compute quote');
  const windows=report.scope==='EC2_WINDOWS_LICENSE_INCLUDED_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY';
  if(!windows&&report.scope!=='EC2_LINUX_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY'||report.currency!=='USD'||report.pricingApiRegion!=='us-east-1'||report.rateSelectionState!=='ONE_PUBLISHED_CANDIDATE'||report.cpuAndRamIncludedTogether!==true)throw Error('Use one unambiguous bundled Linux or Windows license-included On-Demand compute report from the AWS Price List reader.');
  if(windows&&(report.windowsServerLicenseIncluded!==true||report.sqlServerIncluded!==false||report.defaultInstanceCpuConfiguration!==true)||!windows&&report.windowsServerLicenseIncluded===true)throw Error('The quote does not establish the supported Windows license-included/default CPU scope.');
  for(const key of ['separateCpuOrRamChargesAdded','capacityOrRegionalAvailabilityProven','accountInvoiceOrContractPriceProven','fullTcoCalculated','tcoFieldsChanged','purchaseOrDeploymentRequested','atomicPriceSnapshotGuaranteed'])if(report[key]!==false)throw Error('Unexpected compute quote scope: '+key+'.');
  const region=text(report.workloadRegion,'workload region');
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))throw Error('This report is outside the qualified commercial workload regions.');
  const instanceType=text(report.instanceType,'instance type',64);
  if(!/^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/.test(instanceType))throw Error('Invalid EC2 instance type.');
  const observedAt=text(report.observedAt,'observation time'),observed=instant(observedAt,'Observation time');
  const hours=report.usageHoursAssumed;
  if(typeof hours!=='number'||!Number.isInteger(hours)||hours<1||hours>744)throw Error('Invalid compute observation hours.');
  if(!Array.isArray(report.candidates)||report.candidates.length!==1||!Array.isArray(report.products))throw Error('The compute report is missing or ambiguous.');
  const quote=object(report.selectedQuote,'Selected compute quote'),candidate=object(report.candidates[0],'Compute candidate');
  for(const field of ['sku','termReference','effectiveDate','dimensionReference','currency','unit','usdPerHour','selectedHours','usdForSelectedHours'])if(quote[field]!==candidate[field])throw Error('Selected compute quote differs from its sole candidate.');
  const sku=text(quote.sku,'SKU',64),term=text(quote.termReference,'term reference'),dimension=text(quote.dimensionReference,'dimension reference');
  if(!/^[A-Z0-9]{8,64}$/.test(sku)||!term.startsWith(sku+'.')||!dimension.startsWith(term+'.')||quote.currency!=='USD'||quote.unit!=='per-instance-hour'||quote.selectedHours!==hours)throw Error('Invalid compute SKU, term or billing unit.');
  const rate=decimal(quote.usdPerHour),amount=decimal(quote.usdForSelectedHours);
  if(rate.coefficient*BigInt(hours)*10n**BigInt(amount.scale)!==amount.coefficient*10n**BigInt(rate.scale))throw Error('Compute selected-hours cost does not reconcile to its hourly rate.');
  const matches=report.products.map(item=>object(item,'Compute product')).filter(item=>item.sku===sku);
  if(matches.length!==1)throw Error('The compute SKU needs one matching product.');
  const product=matches[0] ;
  for(const [field,expected] of [['regionCode',region],['instanceType',instanceType],['operatingSystem',windows?'Windows':'Linux'],['tenancy','Shared'],['preInstalledSw','NA'],['capacitystatus','Used'],['licenseModel','No License required']]         )if(product[field]!==expected)throw Error('Compute product differs from the requested platform.');
  if(windows&&product.operation!=='RunInstances:0002')throw Error('Windows pricing must match the Windows license-included usage operation; BYOL, SQL Server and custom CPU pricing are separate.');
  const vcpus=product.defaultInstanceVcpus;
  if(typeof vcpus!=='number'||!Number.isInteger(vcpus)||vcpus<1||vcpus>999999)throw Error('Invalid instance vCPU metadata.');
  const memory=decimal(product.memoryGiB),vendorMemory=text(product.vendorMemoryText,'vendor memory',128);
  const match=/^([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s+GiB$/.exec(vendorMemory);
  if(!match||memory.coefficient===0n)throw Error('Unrecognized instance memory metadata.');
  const vendor=decimal(match[1] .replaceAll(',',''));
  if(memory.coefficient*10n**BigInt(vendor.scale)!==vendor.coefficient*10n**BigInt(memory.scale))throw Error('Instance memory metadata does not reconcile.');
  const publishedAt=text(product.publicationDate,'publication time'),effectiveAt=text(quote.effectiveDate,'effective time');
  if(instant(publishedAt,'Publication time')>observed||instant(effectiveAt,'Effective time')>observed)throw Error('Future compute prices cannot be applied to an earlier observation.');
  return {operatingSystem:windows?'Windows':'Linux',windowsServerLicenseIncluded:windows,region,observedAt,instanceType,usdPerInstanceHour:rate.raw,instanceVcpus:vcpus,instanceMemoryGiB:memory.raw,reportHours:hours,sku,version:text(product.priceListVersion,'price-list version',128),publishedAt,effectiveAt,dimension};
}
export function parseAwsEbsRateObservation(value        )                   {
  const report=object(value,'Quote');
  if(report.scope!=='EBS_GP3_REGIONAL_SINGLE_AZ_MONTHLY_LIST_RATES_ONLY'||report.currency!=='USD'||report.volumeType!=='gp3'||report.pricingApiRegion!=='us-east-1'||report.rateSelectionState!=='THREE_UNAMBIGUOUS_COMPONENTS')throw Error('Use a complete, unambiguous EBS gp3 monthly-rate report from the AWS Price List storage reader.');
  const region=text(report.workloadRegion,'workload region');
  const prefixes                      ={'us-east-1':'','us-east-2':'USE2-','us-west-1':'USW1-','us-west-2':'USW2-'};
  if(!Object.hasOwn(prefixes,region))throw Error('This report is outside the qualified commercial workload regions.');
  for(const key of ['hourlyMultiplierApplied','estateQuantitiesImported','fullTcoCalculated','tcoFieldsChanged','purchaseOrDeploymentRequested','accountInvoiceOrContractPriceProven','capacityOrRegionalAvailabilityProven','atomicPriceSnapshotGuaranteed'])if(report[key]!==false)throw Error('Unexpected quote scope: '+key+'.');
  const baseline=object(report.includedPerVolumeBaseline,'gp3 baseline');
  if(baseline.iops!==3000||baseline.throughputMiBps!==125||report.performanceRatesApplyOnlyAboveEachVolumeBaseline!==true||report.capacitySizingUnit!=='GiB'||report.vendorCapacityLabel!=='GB-Mo')throw Error('The report must preserve gp3 per-volume baselines and EBS GiB sizing.');
  const observedAt=text(report.observedAt,'observation time'),observed=instant(observedAt,'Observation time'),components=object(report.components,'Components');
  const definitions=[
    ['capacity','Storage','EBS Storage','EBS:VolumeUsage.gp3','GB-Mo','USD_per_provisioned_GiB_month','1'],
    ['extraIops','System Operation','EBS IOPS','EBS:VolumeP-IOPS.gp3','IOPS-Mo','USD_per_extra_provisioned_IOPS_month','1'],
    ['extraThroughput','Provisioned Throughput','EBS Throughput','EBS:VolumeP-Throughput.gp3','GiBps-mo','USD_per_extra_provisioned_MiBps_month','1024'],
  ]         ;
  const rates         =[],sources                                        =[];
  for(const [key,family,group,usage,unit,normalizedUnit,divisor] of definitions){
    const component=object(components[key],key);
    if(component.rateSelectionState!=='ONE_PUBLISHED_CANDIDATE'||!Array.isArray(component.candidates)||component.candidates.length!==1||!Array.isArray(component.products))throw Error('Component '+key+' is missing or ambiguous.');
    const quote=object(component.selectedQuote,key+' selected quote'),candidate=object(component.candidates[0],key+' candidate');
    for(const field of ['sku','termReference','effectiveDate','dimensionReference','currency','vendorUnit','vendorUsdPerUnit','normalizedUnit','normalizedUsdPerUnit','normalizationDivisor'])if(quote[field]!==candidate[field])throw Error('Selected '+key+' quote differs from its sole candidate.');
    const sku=text(quote.sku,'SKU',64),term=text(quote.termReference,'term reference'),dimension=text(quote.dimensionReference,'dimension reference');
    if(!/^[A-Z0-9]{8,64}$/.test(sku)||!term.startsWith(sku+'.')||!dimension.startsWith(term+'.'))throw Error('Invalid SKU/term/dimension binding.');
    if(quote.currency!=='USD'||quote.vendorUnit!==unit||quote.normalizedUnit!==normalizedUnit||quote.normalizationDivisor!==divisor)throw Error('Unexpected '+key+' monthly billing unit.');
    const raw=decimal(quote.vendorUsdPerUnit),normalized=decimal(quote.normalizedUsdPerUnit);
    if(raw.coefficient*10n**BigInt(normalized.scale)!==normalized.coefficient*10n**BigInt(raw.scale)*BigInt(divisor))throw Error('The '+key+' rate does not reconcile to its vendor unit.');
    const matches=component.products.map(item=>object(item,'Product')).filter(item=>item.sku===sku);
    if(matches.length!==1)throw Error('The selected SKU needs one matching product.');
    const product=matches[0] ,attrs=object(product.attributes,'Product attributes');
    if(product.productFamily!==family||attrs.regionCode!==region||attrs.volumeApiName!=='gp3'||attrs.locationType!=='AWS Region'||attrs.ebsAzConfiguration!=='single-az'||attrs.group!==group||attrs.usagetype!==prefixes[region]+usage||attrs.operation!=='')throw Error('Product scope does not match the quoted regional gp3 component.');
    if(key==='capacity'&&(attrs.storageMedia!=='SSD-backed'||attrs.volumeType!=='General Purpose')||key!=='capacity'&&attrs.provisioned!=='Yes')throw Error('Unexpected gp3 storage/performance product.');
    const publishedAt=text(product.publicationDate,'publication time'),effectiveAt=text(quote.effectiveDate,'effective time');
    if(instant(publishedAt,'Publication time')>observed||instant(effectiveAt,'Effective time')>observed)throw Error('Future prices cannot be applied to an earlier observation.');
    rates.push(normalized.raw);sources.push({component:key,sku,version:text(product.priceListVersion,'price-list version',128),publishedAt,effectiveAt,dimension,vendorUnit:unit,vendorRate:raw.raw});
  }
  return {region,observedAt,rates:{capacityGiBMonth:rates[0] ,extraIopsMonth:rates[1] ,extraMiBpsMonth:rates[2] },sources};
}
/** Full-month equivalent billable quantities, after each actual volume's included baseline. */
export function provisionedPerformanceMonthly(values                                                                                                                                                  )            {
  if(Object.values(values).some(value=>value!==null&&(!Number.isFinite(value)||value<0)))return null;
  const cost=(quantity            ,rate            )=>quantity===null?null:quantity===0?0:rate===null?null:quantity*rate;
  const iops=cost(values.billableIops,values.usdPerIopsMonth),throughput=cost(values.billableMiBps,values.usdPerMiBpsMonth);
  const result=iops===null||throughput===null?null:iops+throughput;
  return result!==null&&Number.isFinite(result)?result:null;
}
