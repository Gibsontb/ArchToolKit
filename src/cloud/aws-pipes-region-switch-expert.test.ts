import{test}from'node:test';import assert from'node:assert/strict';
import{resourceBlueprint}from'../terraform/schema-blueprints.ts';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';import{defaultValues}from'../kit/blueprint.ts';
import{pipesRegionRawFindings}from'./aws-pipes-region-switch-expert.ts';import{PIPES_REGION_RAW_FIXTURES as raw,PIPES_REGION_NATIVE_FIXTURES as native}from'../testing/aws-pipes-region-expert-fixtures.ts';
const empty=(o:{files:Readonly<Record<string,string>>})=>assert.deepEqual(Object.keys(o.files),[]);
test('Pipes stages STOPPED and active or unresolved state requires explicit effect intent',()=>{
 const b=resourceBlueprint('aws_pipes_pipe','res');assert.equal(defaultValues(b)['r.desired_state'],'STOPPED');assert.equal(b.inputs.find(i=>i.id==='r.source_parameters.kinesis_stream_parameters.starting_position')!.options!.some(o=>o.value==='AT_TIMESTAMP'),true);
 for(const state of['RUNNING','var.reviewed_state']){empty(b.build({...raw.aws_pipes_pipe,'r.desired_state':state},'reviewed'));const accepted=b.build({...raw.aws_pipes_pipe,'r.desired_state':state,expert_activation_reviewed:'true'},'reviewed');assert.ok(accepted.files['main.tf']);assert.match(accepted.files['RESOURCE-REVIEW.md']!,/acknowledged records/);}
 empty(b.build({...raw.aws_pipes_pipe,'r.desired_state':''},'reviewed'));empty(b.build({...raw.aws_pipes_pipe,'r.desired_state':'RUNNING',expert_activation_reviewed:'false'},'reviewed'));
});
test('Kinesis AT_TIMESTAMP needs a timestamp, preserves reference syntax and does not change MSK defaults',()=>{
 const b=resourceBlueprint('aws_pipes_pipe','res');empty(b.build({...raw.aws_pipes_pipe,'r.source_parameters.kinesis_stream_parameters.starting_position_timestamp':''},'reviewed'));
 const result=b.build({...raw.aws_pipes_pipe,'r.source_parameters.kinesis_stream_parameters.starting_position_timestamp':'var.reviewed_start'},'reviewed');assert.match(result.files['main.tf']!,/starting_position_timestamp\s*=\s*var.reviewed_start/);
 const msk=b.inputs.find(i=>i.id==='r.source_parameters.managed_streaming_kafka_parameters.starting_position');assert.deepEqual(msk?.options?.map(o=>o.value),['TRIM_HORIZON','LATEST']);
});
test('Region Switch automatic triggers require distinct reviewed intent; no-trigger authoring stays usable',()=>{
 const b=resourceBlueprint('aws_arcregionswitch_plan','res');assert.ok(b.build(raw.aws_arcregionswitch_plan!,'reviewed').files['main.tf']);empty(b.build({...raw.aws_arcregionswitch_plan,'b.triggers':true},'reviewed'));
 assert.deepEqual(pipesRegionRawFindings('aws_arcregionswitch_plan',{...raw.aws_arcregionswitch_plan,'b.triggers':true,expert_automatic_execution_reviewed:'true'}),[]);
 assert.deepEqual(pipesRegionRawFindings('aws_s3_bucket',{}),[]);
});
test('native exports preserve nested config, STOPPED staging and current trigger/timestamp intent guards',async()=>{
 for(const[type,values]of Object.entries(native)){const b=awsCloudFormationBuild(type)!;await b.load?.();const result=b.build(values,'this');assert.ok(result.files['template.json']);assert.ok(result.files['RESOURCE-REVIEW.md']);assert.ok(!(result.findings??[]).some(f=>f.severity==='error'));}
 const pipes=awsCloudFormationBuild('AWS::Pipes::Pipe')!;await pipes.load?.();const baseline=native['AWS::Pipes::Pipe']!;
 empty(pipes.build({...baseline,DesiredState:'RUNNING'},'this'));assert.ok(pipes.build({...baseline,DesiredState:'RUNNING',expert_activation_reviewed:'true'},'this').files['template.json']);
 const omitted=pipes.build({...baseline,DesiredState:''},'this');assert.equal(JSON.parse(omitted.files['template.json']!).Resources.Service.Properties.DesiredState,'STOPPED');
 empty(pipes.build({...baseline,SourceParameters:'{"KinesisStreamParameters":{"StartingPosition":"AT_TIMESTAMP"}}'},'this'));empty(pipes.build({...baseline,SourceParameters:'{"KinesisStreamParameters":{},"KinesisStreamParameters":{}}'},'this'));
 const arc=awsCloudFormationBuild('AWS::ARCRegionSwitch::Plan')!;await arc.load?.();empty(arc.build({...native['AWS::ARCRegionSwitch::Plan'],Triggers:'[{"Action":"activate"}]'},'this'));empty(arc.build({...native['AWS::ARCRegionSwitch::Plan'],Triggers:'{bad'},'this'));
});
