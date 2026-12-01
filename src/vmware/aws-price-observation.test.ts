import{test}from'node:test';import assert from'node:assert/strict';import{awsGp3RateFixture,awsEc2RateFixture}from'../testing/aws-price-fixture.ts';import{parseAwsEbsRateObservation,parseAwsEc2RateObservation,provisionedPerformanceMonthly}from'./aws-price-observation.ts';

test('EC2 bundled import preserves exact hourly rate and per-instance metadata, without inferring estate count',()=>{
 for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){
  const input=awsEc2RateFixture(region),before=JSON.stringify(input),result=parseAwsEc2RateObservation(input);
  assert.equal(result.region,region);assert.equal(result.usdPerInstanceHour,'0.1234500');assert.equal(result.instanceVcpus,2);assert.equal(result.instanceMemoryGiB,'8');assert.equal(result.instanceType,'m5.large');assert.equal(result.reportHours,730);assert.ok(!('quantity' in result));assert.equal(JSON.stringify(input),before);
 }
});

test('EC2 import rejects incompatible platforms, units, ambiguous candidates and unreconciled amounts/specifications',()=>{
 const mutations:((quote:Record<string,any>)=>void)[]=[
  q=>q.currency='EUR',q=>q.workloadRegion='us-gov-west-1',q=>q.rateSelectionState='AMBIGUOUS_MULTIPLE_CANDIDATES',q=>q.cpuAndRamIncludedTogether=false,q=>q.separateCpuOrRamChargesAdded=true,q=>q.usageHoursAssumed=0,q=>q.instanceType='bad/type',q=>q.candidates.push({...q.selectedQuote}),q=>q.selectedQuote=null,q=>q.products=[],
  q=>q.products[0].operatingSystem='Windows',q=>q.products[0].tenancy='Dedicated',q=>q.products[0].regionCode='us-west-2',q=>q.products[0].memoryGiB='8192',q=>q.products[0].vendorMemoryText='8 GB',q=>q.products[0].defaultInstanceVcpus=0,q=>q.products[0].publicationDate='2099-01-01T00:00:00Z',
  q=>{for(const item of [q.selectedQuote,...q.candidates])item.unit='per-vcpu-hour';},q=>{for(const item of [q.selectedQuote,...q.candidates])item.usdForSelectedHours='0.1234500';},q=>{for(const item of [q.selectedQuote,...q.candidates])item.usdPerHour='-1';},q=>{for(const item of [q.selectedQuote,...q.candidates])item.effectiveDate='2099-01-01T00:00:00Z';},q=>{for(const item of [q.selectedQuote,...q.candidates])item.dimensionReference=item.sku+'.OTHERTERM.DIMENSION';},
 ];
 for(const mutate of mutations){const quote=awsEc2RateFixture();mutate(quote);assert.throws(()=>parseAwsEc2RateObservation(quote));}
});
test('AWS gp3 import preserves monthly rates and provenance without estate quantities',()=>{
 for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){
  const source=awsGp3RateFixture(region),before=JSON.stringify(source),quote=parseAwsEbsRateObservation(source);assert.equal(JSON.stringify(source),before);
  assert.equal(quote.region,region);assert.deepEqual(quote.rates,{capacityGiBMonth:'0.1234500',extraIopsMonth:'0.006700',extraMiBpsMonth:'0.040000'});assert.equal(quote.sources.length,3);assert.equal(quote.sources[2]!.vendorUnit,'GiBps-mo');assert.equal(quote.sources[2]!.vendorRate,'40.960000');assert.ok(!('quantity' in quote));
 }
});
test('AWS rate import rejects ambiguous, mismatched, future and incorrectly normalized observations',()=>{
 const mutations:((quote:Record<string,any>)=>void)[]=[
  q=>q.scope='EC2_LINUX_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY',q=>q.currency='EUR',q=>q.workloadRegion='us-gov-west-1',q=>q.hourlyMultiplierApplied=true,q=>q.includedPerVolumeBaseline.iops=0,q=>q.accountInvoiceOrContractPriceProven=true,q=>q.capacityOrRegionalAvailabilityProven=true,q=>q.atomicPriceSnapshotGuaranteed=true,
  q=>q.components.capacity.candidates.push({...q.components.capacity.selectedQuote}),q=>q.components.capacity.selectedQuote=null,q=>q.components.capacity.selectedQuote.normalizedUsdPerUnit='0.1',
  q=>{for(const item of [q.components.extraThroughput.selectedQuote,...q.components.extraThroughput.candidates])item.normalizedUsdPerUnit='40.960000';},
  q=>{for(const item of [q.components.extraThroughput.selectedQuote,...q.components.extraThroughput.candidates])item.normalizationDivisor='1';},
  q=>{for(const item of [q.components.capacity.selectedQuote,...q.components.capacity.candidates])item.vendorUnit='Hrs';},
  q=>q.components.capacity.products[0].attributes.regionCode='us-west-2',q=>q.components.capacity.products[0].attributes.ebsAzConfiguration='dual-az',
  q=>q.components.capacity.products[0].sku='DIFFERENTSKU0001',q=>q.components.capacity.products[0].publicationDate='2099-01-01T00:00:00Z',
  q=>{for(const item of [q.components.capacity.selectedQuote,...q.components.capacity.candidates])item.effectiveDate='2099-01-01T00:00:00Z';},
  q=>q.observedAt='2026-11-30T00:00:00',q=>q.components.capacity.products[0].priceListVersion='',
 ];
 for(const mutate of mutations){const quote=awsGp3RateFixture();mutate(quote);assert.throws(()=>parseAwsEbsRateObservation(quote));}
});
test('provisioned performance is monthly, includes no baseline charge and keeps unknown billable rates unpriced',()=>{
 assert.equal(provisionedPerformanceMonthly({billableIops:500,usdPerIopsMonth:0.005,billableMiBps:50,usdPerMiBpsMonth:0.04}),4.5);
 assert.equal(provisionedPerformanceMonthly({billableIops:0,usdPerIopsMonth:null,billableMiBps:0,usdPerMiBpsMonth:null}),0);
 assert.equal(provisionedPerformanceMonthly({billableIops:500,usdPerIopsMonth:null,billableMiBps:0,usdPerMiBpsMonth:null}),null);
 assert.equal(provisionedPerformanceMonthly({billableIops:1,usdPerIopsMonth:0,billableMiBps:1,usdPerMiBpsMonth:0}),0);
 for(const value of [-1,Infinity,NaN])assert.equal(provisionedPerformanceMonthly({billableIops:value,usdPerIopsMonth:1,billableMiBps:0,usdPerMiBpsMonth:0}),null);
});
