import {test}from'node:test';import assert from'node:assert/strict';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';
test('native Profiler preserves explicit cross-account principals and distinguishes native telemetry scope',async()=>{
 const b=awsCloudFormationBuild('AWS::CodeGuruProfiler::ProfilingGroup')!;await b.load?.();
 for(const platform of ['Default','AWSLambda']){
  const result=b.build({ProfilingGroupName:'reviewed',ComputePlatform:platform,AgentPermissions:JSON.stringify({Principals:['arn:aws:iam::234567890123:role/ApprovedCrossAccount']})},'reviewed');
  assert.deepEqual(result.findings,[]);const t=JSON.parse(result.files['template.json']!);assert.equal(t.Resources.Service.Properties.ComputePlatform,platform);assert.equal(t.Resources.Service.Properties.AgentPermissions.Principals[0],'arn:aws:iam::234567890123:role/ApprovedCrossAccount');assert.equal(t.Resources.Service.DeletionPolicy,'Retain');assert.match(result.files['RESOURCE-REVIEW.md']!,/does not expose the Terraform orchestration-disabled block/);
 }
 for(const permissions of [{Principals:[]},{Principals:['*']},{Principals:['arn:aws:iam::123456789012:role/*']},{Principals:Array(51).fill('arn:aws:iam::123456789012:role/Reader')}])assert.deepEqual(b.build({ProfilingGroupName:'reviewed',AgentPermissions:JSON.stringify(permissions)},'reviewed').files,{});
 assert.deepEqual(b.build({ProfilingGroupName:'reviewed',AgentPermissions:'{"Principals":[],"Principals":[]}'},'reviewed').files,{});
 assert.deepEqual(b.build({ProfilingGroupName:'bad.name'},'reviewed').files,{});
 assert.deepEqual(b.build({ProfilingGroupName:'reviewed',ComputePlatform:'Bad'},'reviewed').files,{});
 assert.deepEqual(b.build({ProfilingGroupName:'reviewed',AnomalyDetectionNotificationConfiguration:'[{"channelUri":"arn:aws:sns:us-east-1:123456789012:reviewed","channelId":"invalid"}]'},'reviewed').files,{});
});
