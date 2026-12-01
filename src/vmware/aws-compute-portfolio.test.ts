import{test}from'node:test';import assert from'node:assert/strict';import{calculateAwsComputePortfolio}from'./aws-compute-portfolio.ts';import{awsEc2RateFixture,awsComputePortfolioFixture as portfolioFixture}from'../testing/aws-price-fixture.ts';
test('EC2 portfolio uses explicit instance counts/hours and exact bundled decimal math across multiple types',()=>{
 const input=portfolioFixture(),before=JSON.stringify(input),result=calculateAwsComputePortfolio(input);assert.equal(result.monthlyComputeUsd,'395.9805000');assert.equal(result.instanceCount,8);assert.equal(result.region,'us-east-1');assert.equal(result.groups[1]!.observation.instanceType,'r5.xlarge');assert.equal(result.groups[1]!.monthlyComputeUsd,'125.625');assert.equal(JSON.stringify(input),before);
 input.groups[0]!.hours='0';assert.equal(calculateAwsComputePortfolio(input).monthlyComputeUsd,'125.6250000');
});
test('EC2 portfolio rejects unreviewed, duplicated, unpriced, mixed-region and invalid count/hour mappings',()=>{
 const mutations:((input:Record<string,any>)=>void)[]=[q=>q.mappingReviewed=false,q=>q.currency='EUR',q=>q.groups=[],q=>q.observations=[],q=>q.groups.push({...q.groups[0]}),q=>q.observations.push({...q.observations[0]}),q=>q.groups[0].observationId='missing',q=>q.groups[0].instances=0,q=>q.groups[0].instances=1.5,q=>q.groups[0].instances=1000001,q=>q.groups[0].hours=730,q=>q.groups[0].hours='744.0001',q=>q.groups[0].hours='-1',q=>q.groups[0].hours='1e2',q=>q.observations[0].report.rateSelectionState='AMBIGUOUS_MULTIPLE_CANDIDATES',q=>q.observations[1].report=awsEc2RateFixture('us-west-2'),q=>q.groups.pop()];
 for(const mutate of mutations){const input=portfolioFixture();mutate(input);assert.throws(()=>calculateAwsComputePortfolio(input));}
});
