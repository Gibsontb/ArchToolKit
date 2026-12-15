import{test}from'node:test';import assert from'node:assert/strict';import{resourceBlueprint}from'../terraform/schema-blueprints.ts';import{defaultValues}from'../kit/blueprint.ts';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';
test('active/default expert forms require intent while disabled schedules remain staged',()=>{
 for(const type of ['aws_account_region','aws_networkmonitor_probe','aws_scheduler_schedule','aws_arczonalshift_zonal_autoshift_configuration']){const b=resourceBlueprint(type,'res'),v=defaultValues(b);assert.ok(b.build(v,'this').findings?.some(f=>f.code==='aws.expert.effects'));assert.equal(b.build({...v,expert_effects_reviewed:true},'this').findings?.some(f=>f.code==='aws.expert.effects'),false);}
 const b=resourceBlueprint('aws_scheduler_schedule','res');assert.equal(b.build({...defaultValues(b),'r.state':'DISABLED'},'this').findings?.some(f=>f.code==='aws.expert.effects'),false);
 const zonal=resourceBlueprint('aws_arczonalshift_zonal_autoshift_configuration','res');assert.ok(zonal.build({...defaultValues(zonal),'r.zonal_autoshift_status':'DISABLED','b.outcome_alarms':true},'this').findings?.some(f=>f.code==='aws.expert.effects'));
});
test('native observer/group have no irrelevant intent control and autoshift is not fake disabled staging',async()=>{
 for(const type of ['AWS::Scheduler::ScheduleGroup','AWS::ARCZonalShift::AutoshiftObserverNotificationStatus']){const b=awsCloudFormationBuild(type)!;await b.load!();assert.ok(!b.inputs.some(i=>i.id==='expert_effects_reviewed'));}
 const b=awsCloudFormationBuild('AWS::ARCZonalShift::ZonalAutoshiftConfiguration')!;await b.load!();assert.deepEqual(b.inputs.find(i=>i.id==='ZonalAutoshiftStatus')?.options?.map(i=>i.value),['ENABLED']);assert.ok(b.build({ResourceIdentifier:'arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/reviewed/1234567890123456'},'this').findings?.some(f=>f.code==='aws.expert.native-effects'));
});

