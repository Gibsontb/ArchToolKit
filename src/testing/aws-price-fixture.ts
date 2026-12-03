/** Synthetic rate observation for local tests only; never a vendor quote or UI default. */
export function awsGp3RateFixture(region='us-east-1'){
  const prefixes:Record<string,string>={'us-east-1':'','us-east-2':'USE2-','us-west-1':'USW1-','us-west-2':'USW2-'};
  if(!Object.hasOwn(prefixes,region))throw Error('Fixture region unsupported');
  const definitions=[
    ['capacity','Storage','EBS Storage','EBS:VolumeUsage.gp3','GB-Mo','USD_per_provisioned_GiB_month','0.1234500','0.1234500','1'],
    ['extraIops','System Operation','EBS IOPS','EBS:VolumeP-IOPS.gp3','IOPS-Mo','USD_per_extra_provisioned_IOPS_month','0.006700','0.006700','1'],
    ['extraThroughput','Provisioned Throughput','EBS Throughput','EBS:VolumeP-Throughput.gp3','GiBps-mo','USD_per_extra_provisioned_MiBps_month','40.960000','0.040000','1024'],
  ] as const;
  const components=Object.fromEntries(definitions.map(([component,family,group,usage,unit,normalizedUnit,raw,normalized,divisor],index)=>{
    const sku='MODELGP3'+String(index+1).padStart(8,'0'),term=sku+'.MODELTERM0',dimension=term+'.MODELDIM00';
    const quote={sku,termReference:term,effectiveDate:'2026-11-01T00:00:00Z',dimensionReference:dimension,currency:'USD',vendorUnit:unit,vendorUsdPerUnit:raw,normalizedUnit,normalizedUsdPerUnit:normalized,normalizationDivisor:divisor};
    return [component,{rateSelectionState:'ONE_PUBLISHED_CANDIDATE',selectedQuote:quote,candidates:[{...quote}],products:[{sku,priceListVersion:'SYNTHETIC_TEST_RATES_NOT_A_QUOTE',publicationDate:'2026-11-24T00:00:00Z',productFamily:family,attributes:{regionCode:region,volumeApiName:'gp3',locationType:'AWS Region',ebsAzConfiguration:'single-az',group,usagetype:prefixes[region]+usage,operation:'',storageMedia:component==='capacity'?'SSD-backed':null,volumeType:component==='capacity'?'General Purpose':null,provisioned:component==='capacity'?null:'Yes'}}],excludedPriceReasons:[]}];
  }));
  return {scope:'EBS_GP3_REGIONAL_SINGLE_AZ_MONTHLY_LIST_RATES_ONLY',observedAt:'2026-11-30T00:00:00+00:00',pricingApiRegion:'us-east-1',workloadRegion:region,volumeType:'gp3',currency:'USD',rateSelectionState:'THREE_UNAMBIGUOUS_COMPONENTS',components,includedPerVolumeBaseline:{iops:3000,throughputMiBps:125},capacitySizingUnit:'GiB',vendorCapacityLabel:'GB-Mo',performanceRatesApplyOnlyAboveEachVolumeBaseline:true,hourlyMultiplierApplied:false,estateQuantitiesImported:false,fullTcoCalculated:false,tcoFieldsChanged:false,purchaseOrDeploymentRequested:false,accountInvoiceOrContractPriceProven:false,capacityOrRegionalAvailabilityProven:false,atomicPriceSnapshotGuaranteed:false};
}

export function awsEc2RateFixture(region='us-east-1'){
  const sku='MODELEC200000001',term=sku+'.MODELTERM0';
  const selected={sku,termReference:term,effectiveDate:'2026-11-01T00:00:00Z',dimensionReference:term+'.MODELDIM00',currency:'USD',unit:'per-instance-hour',usdPerHour:'0.1234500',selectedHours:730,usdForSelectedHours:'90.1185000'};
  return {scope:'EC2_LINUX_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY',observedAt:'2026-11-30T00:00:00+00:00',pricingApiRegion:'us-east-1',workloadRegion:region,instanceType:'m5.large',usageHoursAssumed:730,currency:'USD',rateSelectionState:'ONE_PUBLISHED_CANDIDATE',selectedQuote:selected,candidates:[{...selected}],products:[{sku,priceListVersion:'SYNTHETIC_TEST_RATES_NOT_A_QUOTE',publicationDate:'2026-11-24T00:00:00Z',instanceType:'m5.large',regionCode:region,operatingSystem:'Linux',tenancy:'Shared',preInstalledSw:'NA',capacitystatus:'Used',licenseModel:'No License required',defaultInstanceVcpus:2,vendorMemoryText:'8 GiB',memoryGiB:'8',memoryGB:'8.589934592'}],cpuAndRamIncludedTogether:true,separateCpuOrRamChargesAdded:false,capacityOrRegionalAvailabilityProven:false,accountInvoiceOrContractPriceProven:false,fullTcoCalculated:false,tcoFieldsChanged:false,purchaseOrDeploymentRequested:false,atomicPriceSnapshotGuaranteed:false};
}

/** Synthetic Windows LI rate, not a vendor price or invoice. */
export function awsWindowsEc2RateFixture(region='us-east-1'){
  const source=awsEc2RateFixture(region),sku='MODELWIN00000001',term=sku+'.MODELTERM0';
  const selected={...source.selectedQuote,sku,termReference:term,dimensionReference:term+'.MODELDIM00',usdPerHour:'0.25',usdForSelectedHours:'182.50'};
  return {...source,scope:'EC2_WINDOWS_LICENSE_INCLUDED_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY',selectedQuote:selected,candidates:[{...selected}],products:source.products.map(product=>({...product,sku,operatingSystem:'Windows',operation:'RunInstances:0002'})),windowsServerLicenseIncluded:true,sqlServerIncluded:false,defaultInstanceCpuConfiguration:true};
}

export function awsComputePortfolioFixture(){
  const first=awsEc2RateFixture(),second=awsEc2RateFixture(),sku='MODELEC200000002',term=sku+'.MODELTERM0';
  second.instanceType='r5.xlarge';Object.assign(second.products[0]!,{sku,instanceType:'r5.xlarge',defaultInstanceVcpus:4,memoryGiB:'32',vendorMemoryText:'32 GiB'});
  for(const row of [second.selectedQuote,...second.candidates])Object.assign(row,{sku,termReference:term,dimensionReference:term+'.MODELDIM00',usdPerHour:'0.25',usdForSelectedHours:'182.50'});
  return {scope:'REVIEWED_REGIONAL_EC2_LINUX_ONDEMAND_INSTANCE_GROUP_MAPPING',currency:'USD',mappingReviewed:true,observations:[{id:'general',report:first},{id:'memory',report:second}],groups:[{id:'application',observationId:'general',instances:3,hours:'730'},{id:'database',observationId:'memory',instances:5,hours:'100.5'}]};
}

export function awsGp3LayoutFixture(){return{scope:'REVIEWED_REGIONAL_EBS_GP3_FULL_MONTH_VOLUME_LAYOUT',currency:'USD',layoutReviewed:true,rateReport:awsGp3RateFixture(),groups:[{id:'baseline',volumes:2,sizeGiB:100,iops:3000,throughputMiBps:125},{id:'performance',volumes:3,sizeGiB:200,iops:6000,throughputMiBps:250}]};}
