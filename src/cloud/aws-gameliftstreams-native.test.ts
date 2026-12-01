import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awsCloudFormationBuild } from './aws-cloudformation-builds.ts';
import { defaultValues } from '../kit/blueprint.ts';
import { STREAMS_CLASSES, STREAMS_RUNTIMES, STREAMS_US_PRIMARY_REGIONS } from './aws-gameliftstreams-native.ts';
import { addServicesFor } from './add-service-catalog.ts';
const application=awsCloudFormationBuild('AWS::GameLiftStreams::Application')!;
const group=awsCloudFormationBuild('AWS::GameLiftStreams::StreamGroup')!;
const appValues=()=>({...defaultValues(application),aws_region:'us-east-2',Description:'Approved application',ApplicationSourceUri:'s3://approved-builds/release/',ExecutablePath:'bin/application',streams_runtime:'UBUNTU:22_04_LTS',streams_approved:'true'});
const groupValues=()=>({...defaultValues(group),aws_region:'us-east-2',Description:'Approved capacity',StreamClass:'gen6n_high',LocationConfigurations:JSON.stringify([{LocationName:'us-east-2',AlwaysOnCapacity:0,MaximumCapacity:2,TargetIdleCapacity:0}]),streams_approved:'true'});

test('Streams exposes its two actual regional native types separately from Servers', async()=>{
 await application.load!();await group.load!();
 const rows=addServicesFor('aws'),streams=rows.find(row=>row.id==='amazon-gamelift-streams')!;
 assert.deepEqual(streams.native,['AWS::GameLiftStreams::Application','AWS::GameLiftStreams::StreamGroup']);
 assert.equal(streams.terraform.length,0);
 assert.ok(!rows.find(row=>row.id==='amazon-gamelift')!.native.some(type=>type.startsWith('AWS::GameLiftStreams::')));
 for(const build of [application,group])assert.ok(!build.inputs.some(input=>['Arn','Id'].includes(input.id)));
 assert.equal(application.inputs.find(input=>input.id==='streams_runtime')?.control,'select');
 assert.equal(group.inputs.find(input=>input.id==='StreamClass')?.control,'select');
});

test('application templates preserve actual runtime pairs, placement, retention and source with no API calls',async()=>{
 await application.load!();
 for(const region of STREAMS_US_PRIMARY_REGIONS)for(const runtime of STREAMS_RUNTIMES){
  const values={...appValues(),aws_region:region,streams_runtime:runtime,ExecutablePath:runtime.startsWith('UBUNTU')?'bin/application':'bin/application.exe'};
  const result=application.build(values,'test');assert.deepEqual(result.findings,[]);
  const resource=JSON.parse(result.files['template.json']!).Resources.Service;
  assert.equal(resource.Type,'AWS::GameLiftStreams::Application');
  assert.deepEqual(resource.Properties.RuntimeEnvironment,{Type:runtime.split(':')[0],Version:runtime.split(':')[1]});
  assert.equal(resource.Properties.ApplicationSourceUri,values.ApplicationSourceUri);
  assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');
  assert.equal(JSON.parse(result.files['PLACEMENT.json']!).primaryRegion,region);
  assert.match(result.files['SERVICE-SETUP.md']!,/No resource, content copy, GPU allocation or stream session is started/);
 }
 for(const overrides of [{aws_region:'us-east-1'},{aws_region:'us-gov-west-1'},{aws_region:''},{streams_approved:'false'},{streams_runtime:'WINDOWS:2019'},{ExecutablePath:'../outside'},{ExecutablePath:'C:\\outside.exe'},{ExecutablePath:'/outside'},{streams_runtime:'WINDOWS:2022',ExecutablePath:'app.sh'},{ApplicationSourceUri:'https://not-s3.invalid/app'},{ApplicationLogPaths:'["logs/app.log"]'},{ApplicationLogPaths:'[42]'},{Tags:'{"key":42}'},{Description:'<unsafe>'}]){
  const result=application.build({...appValues(),...overrides},'test');assert.ok(result.findings?.some(f=>f.severity==='error'),JSON.stringify(overrides));assert.deepEqual(result.files,{});
 }
 assert.deepEqual(application.build({...appValues(),ApplicationLogPaths:'[]'},'test').findings,[]);
});

test('stream-group capacity uses stream tenancy, requires its primary and validates default application identity',async()=>{
 await group.load!();
 for(const region of STREAMS_US_PRIMARY_REGIONS)for(const [streamClass,tenancy] of Object.entries(STREAMS_CLASSES)){
  const locations=[{LocationName:region,AlwaysOnCapacity:tenancy,MaximumCapacity:tenancy*2,TargetIdleCapacity:tenancy}];
  const result=group.build({...groupValues(),aws_region:region,StreamClass:streamClass,LocationConfigurations:JSON.stringify(locations)},'test');assert.deepEqual(result.findings,[]);
  const resource=JSON.parse(result.files['template.json']!).Resources.Service;assert.deepEqual(resource.Properties.LocationConfigurations,locations);assert.equal(resource.Type,'AWS::GameLiftStreams::StreamGroup');
 }
 for(const locations of [[],[{LocationName:'us-east-1',MaximumCapacity:2}],[{LocationName:'us-east-2',MaximumCapacity:2},{LocationName:'us-east-2',MaximumCapacity:2}],[{LocationName:'us-east-2'}],[{LocationName:'us-east-2',MaximumCapacity:1}],[{LocationName:'us-east-2',MaximumCapacity:-2}],[{LocationName:'us-east-2',MaximumCapacity:2,AlwaysOnCapacity:4}],[{LocationName:'us-east-2',MaximumCapacity:2,OnDemandCapacity:0}],[{LocationName:'us-east-2',MaximumCapacity:2,Unknown:true}]]){
  const result=group.build({...groupValues(),LocationConfigurations:JSON.stringify(locations)},'test');assert.ok(result.findings?.some(f=>f.severity==='error'));assert.deepEqual(result.files,{});
 }
 for(const defaultApp of [{},{Id:'sg-wrong'},{Arn:'arn:aws:gameliftstreams:us-west-2:123456789012:application/a-approved'},{Id:'a-first',Arn:'arn:aws:gameliftstreams:us-east-2:123456789012:application/a-second'}])assert.deepEqual(group.build({...groupValues(),DefaultApplication:JSON.stringify(defaultApp)},'test').files,{});
 assert.deepEqual(group.build({...groupValues(),DefaultApplication:JSON.stringify({Id:'a-approved',Arn:'arn:aws:gameliftstreams:us-east-2:123456789012:application/a-approved'})},'test').findings,[]);
});
