import{test}from'node:test';import assert from'node:assert/strict';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';import{resourceBlueprint}from'../terraform/schema-blueprints.ts';import{defaultValues}from'../kit/blueprint.ts';
const build=(type:string,v:Record<string,string|boolean>)=>{const b=resourceBlueprint(type,'res');return b.build({...defaultValues(b),...v},'reviewed');};
test('raw monitoring exposes actual grouping/log states and protects explicit positive fractional thresholds',()=>{
 const app=resourceBlueprint('aws_applicationinsights_application','res'),monitor=resourceBlueprint('aws_internetmonitor_monitor','res');
 assert.deepEqual(app.inputs.find(i=>i.id==='r.grouping_type')?.options?.map(i=>i.value),['ACCOUNT_BASED']);
 assert.deepEqual(monitor.inputs.find(i=>i.id==='r.internet_measurements_log_delivery.s3_config.log_delivery_status')?.options?.map(i=>i.value),['ENABLED','DISABLED']);
 const positive=build('aws_internetmonitor_monitor',{'r.monitor_name':'Reviewed.Monitor','b.health_events_config':true,'r.health_events_config.availability_score_threshold':'0.25','r.health_events_config.performance_score_threshold':'100'});assert.deepEqual(positive.findings,[]);assert.match(positive.files['main.tf']!,/availability_score_threshold = 0.25/);assert.match(positive.files['RESOURCE-REVIEW.md']!,/explicit 0 is rejected/);
 const invalidRaw:Record<string,string|boolean>[]=[{'r.status':'ERROR'},{'b.health_events_config':true,'r.health_events_config.performance_score_threshold':'0'},{'r.traffic_percentage_to_monitor':'1.5'},{'r.max_city_networks_to_monitor':'500001'}];
 for(const patch of invalidRaw)assert.deepEqual(build('aws_internetmonitor_monitor',patch).files,{});
 assert.deepEqual(build('aws_applicationinsights_application',{'r.grouping_type':'RESOURCE_GROUP_BASED'}).files,{});
 assert.deepEqual(build('aws_applicationinsights_application',{'r.grouping_type':'ACCOUNT_BASED','r.auto_create':'true','r.auto_config_enabled':'false'}).findings,[]);
});
test('native monitoring limits desired status and preserves explicit zero and IAM effects without inventing provisioning',async()=>{
 const monitor=awsCloudFormationBuild('AWS::InternetMonitor::Monitor')!,app=awsCloudFormationBuild('AWS::ApplicationInsights::Application')!;await monitor.load?.();await app.load?.();
 assert.deepEqual(monitor.inputs.find(i=>i.id==='Status')?.options?.map(i=>i.value),['ACTIVE','INACTIVE']);
 const vpc='arn:aws:ec2:us-east-1:123456789012:vpc/vpc-12345678',nlb='arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/net/reviewed/1234567890abcdef';
 const good=monitor.build({MonitorName:'ReviewedMonitor',Status:'INACTIVE',Resources:JSON.stringify([vpc]),HealthEventsConfig:JSON.stringify({AvailabilityScoreThreshold:0,PerformanceScoreThreshold:0.25})},'reviewed');assert.deepEqual(good.findings,[]);assert.equal(JSON.parse(good.files['template.json']!).Resources.Service.Properties.HealthEventsConfig.AvailabilityScoreThreshold,0);
 for(const patch of [{Status:'PENDING'},{Resources:JSON.stringify([vpc,nlb])},{Resources:JSON.stringify([vpc]),ResourcesToAdd:JSON.stringify([vpc])},{LinkedAccountId:'bad'}])assert.deepEqual(monitor.build({MonitorName:'ReviewedMonitor',...patch},'reviewed').files,{});
  assert.deepEqual(monitor.build({MonitorName:'ReviewedMonitor',HealthEventsConfig:'{"AvailabilityScoreThreshold":0,"AvailabilityScoreThreshold":100}'},'reviewed').files,{});
 const enabled=app.build({ResourceGroupName:'reviewed-group',AttachMissingPermission:'true',AutoConfigurationEnabled:'true',GroupingType:'ACCOUNT_BASED'},'reviewed');assert.deepEqual(enabled.findings,[]);assert.equal(JSON.parse(enabled.files['template.json']!).Resources.Service.Properties.AttachMissingPermission,true);assert.match(enabled.files['RESOURCE-REVIEW.md']!,/attach missing SSM\/CloudWatch managed policies/);
 assert.deepEqual(app.build({ResourceGroupName:'reviewed',CustomComponents:'[{"ComponentName":"x","ComponentName":"y"}]'},'reviewed').files,{});
});
