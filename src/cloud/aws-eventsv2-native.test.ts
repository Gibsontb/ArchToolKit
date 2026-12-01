import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaultValues} from '../kit/blueprint.ts';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';
import {addServicesFor} from './add-service-catalog.ts';
import {EVENTS_V2_TYPES, EVENTS_V2_US_REGIONS} from './aws-eventsv2-native.ts';
const arn=(region:string)=>'arn:aws:events:'+region+':123456789012:event-busv2/approved/'+ 'a'.repeat(25);
const fixture=(type:string,region='us-east-1')=>({aws_region:region,events_approved:'true',Name:'approved',events_retention_days:7,EventBusArn:arn(region),State:'STOPPED',StartingPosition:'LATEST',
 InvokeConfiguration:JSON.stringify({TargetArn:'arn:aws:sqs:'+region+':123456789012:approved',RoleArn:'arn:aws:iam::123456789012:role/approved-events-delivery'}),
 Configuration:JSON.stringify({AwsServiceEventsConfiguration:{AwsService:'aws.s3'}}),
 PolicyDocument:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{AWS:'arn:aws:iam::210987654321:root'},Action:'events:CreateSubscriber',Resource:arn(region)}]})});

test('V2 exposes four actual schema forms without substituting Classic rules or targets',async()=>{
 const rows=addServicesFor('aws'),row=rows.find(row=>row.id==='amazon-eventbridgev2')!;
 assert.deepEqual(row.native,EVENTS_V2_TYPES);assert.equal(row.terraform.length,0);
 assert.equal(row.category,'integration-messaging');assert.ok(row.categories?.includes('integration-messaging'));
 for(const type of row.native){const b=awsCloudFormationBuild(type)!;await b.load!();assert.ok(b.inputs.length);assert.ok(!b.inputs.some(input=>['EventBusArn','State','CreationTime'].includes(input.id)&&type.endsWith('::EventBus')));}
 const classic=rows.find(row=>row.terraform.some(form=>form.id==='aws_service_eventbridge'))!;
 assert.ok(classic);assert.ok(!classic.native.some(type=>type.startsWith('AWS::EventsV2::')));
});

test('all V2 native resource types generate in the three qualified US regions with selected scope and guide',async()=>{
 for(const type of EVENTS_V2_TYPES){const b=awsCloudFormationBuild(type)!;await b.load!();
  for(const region of EVENTS_V2_US_REGIONS){const values={...defaultValues(b),...fixture(type,region)};
   const result=b.build(values,'test');assert.deepEqual(result.findings,[],type);
   const resource=JSON.parse(result.files['template.json']!).Resources.Service;
   assert.equal(resource.Type,type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');
   assert.equal(JSON.parse(result.files['PLACEMENT.json']!).region,region);
   assert.match(result.files['SERVICE-SETUP.md']!,/classic.*do not create/i);
   if(type.endsWith('::EventBus')){assert.deepEqual(resource.Properties.StorageConfiguration,{RetentionPeriodInDays:7});assert.equal(resource.Properties.EventBusArn,undefined);assert.equal(resource.Properties.State,undefined);}
   if(type.endsWith('::Subscriber'))assert.equal(resource.Properties.State,'STOPPED');
  }
  for(const overrides of [{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{aws_region:'('},{events_approved:'false'},{Description:'bad\ncontrol'}]){
   const result=b.build({...defaultValues(b),...fixture(type),...overrides},'test');assert.ok(result.findings?.some(f=>f.severity==='error'));assert.deepEqual(result.files,{});
  }
 }
});

test('webhook source authentication is exclusive and generated details cannot become template inputs',async()=>{
 const b=awsCloudFormationBuild('AWS::EventsV2::EventSource')!;await b.load!();
 assert.ok(!b.inputs.some(input=>input.id==='Details'));
 const base={...defaultValues(b),...fixture(b.id)};
 const config=(AuthConfiguration:unknown)=>JSON.stringify({WebhookEventsConfiguration:{RoleArn:'arn:aws:iam::123456789012:role/approved',AuthConfiguration}});
 for(const auth of [{StaticTokenAuthConfiguration:{TokenHttpHeader:'X-Approved-Token'}},{BasicHttpAuthConfiguration:{}},{HmacAuthConfiguration:{Algorithm:'SHA256',Encoding:'HEX',SignatureHttpHeader:'X-Signature',SignedMessageComposition:'BODY'}}])assert.deepEqual(b.build({...base,Configuration:config(auth)},'test').findings,[]);
 for(const overrides of [{Details:'{"WebhookDetails":{"WebhookUrl":"https://synthetic.invalid"}}'},{Configuration:config({})},{Configuration:config([])},{Configuration:config({BasicHttpAuthConfiguration:{},StaticTokenAuthConfiguration:{TokenHttpHeader:'X-Approved-Token'}})}]){const result=b.build({...base,...overrides},'test');assert.deepEqual(result.files,{});assert.ok(result.findings?.some(f=>f.severity==='error'));}
});

test('retention is explicit bounded integer capacity and accepts both one day and one year',async()=>{
 const b=awsCloudFormationBuild(EVENTS_V2_TYPES[0]!)!;await b.load!();
 for(const days of [1,7,30,365])assert.deepEqual(b.build({...defaultValues(b),...fixture(b.id),events_retention_days:days},'test').findings,[]);
 for(const days of ['',0,-1,1.5,366,'NaN'])assert.deepEqual(b.build({...defaultValues(b),...fixture(b.id),events_retention_days:days},'test').files,{});
});

test('subscriber validates actual V2 identifiers, delivery ownership, filters and replay boundaries',async()=>{
 const b=awsCloudFormationBuild('AWS::EventsV2::Subscriber')!;await b.load!();
 assert.equal(defaultValues(b).State,'STOPPED');
 const base={...defaultValues(b),...fixture(b.id)};
 const filter=JSON.stringify({Filters:[{Scope:'DATA',Pattern:'{"detail":{"kind":["approved"]}}'}]});
 assert.deepEqual(b.build({...base,FilterConfiguration:filter},'test').findings,[]);
 assert.deepEqual(b.build({...base,StartingPosition:'POINT_IN_TIME',PointInTimeConfiguration:'{"PointType":"HORIZON"}'},'test').findings,[]);
 assert.deepEqual(b.build({...base,StartingPosition:'POINT_IN_TIME',PointInTimeConfiguration:'{"PointType":"TIMESTAMP","StartingPoint":0}'},'test').findings,[]);
 for(const overrides of [
  {EventBusArn:'arn:aws:events:us-east-1:123456789012:event-bus/approved'},
  {EventBusArn:arn('us-east-2')},{EventBusArn:arn('us-east-1').slice(0,-1)},
  {State:''},{State:'ACTIVE'},
  {InvokeConfiguration:'{"TargetArn":"arn:aws:sqs:us-east-1:210987654321:target","RoleArn":"arn:aws:iam::123456789012:role/delivery"}'},
  {InvokeConfiguration:'{"TargetArn":"https://example.invalid","RoleArn":"not-a-role"}'},
  {FilterConfiguration:'{"Filters":[]}'},
  {FilterConfiguration:'{"Filters":[{"Scope":"DATA","Pattern":"{}"},{"Scope":"DATA","Pattern":"{}"}]}'},
  {FilterConfiguration:'{"Filters":[{"Scope":"DATA","Pattern":"not JSON"}]}'},
  {StartingPosition:'POINT_IN_TIME',PointInTimeConfiguration:'{"PointType":"TIMESTAMP"}'},
  {PointInTimeConfiguration:'{"PointType":"HORIZON"}'},
 ])assert.deepEqual(b.build({...base,...overrides},'test').files,{},JSON.stringify(overrides));
});

test('event-source variants are mutually exclusive and resource policy requires a reviewable statement',async()=>{
 const source=awsCloudFormationBuild('AWS::EventsV2::EventSource')!,policy=awsCloudFormationBuild('AWS::EventsV2::ResourcePolicy')!;await source.load!();await policy.load!();
 for(const configuration of ['{}','[]','{"AwsServiceEventsConfiguration":{"AwsService":"aws.s3"},"PartnerEventsConfiguration":{"PartnerEventSourceArn":"example"}}'])assert.deepEqual(source.build({...defaultValues(source),...fixture(source.id),Configuration:configuration},'test').files,{});
 assert.deepEqual(source.build({...defaultValues(source),...fixture(source.id),Name:'aws.reserved'},'test').files,{});
 for(const document of ['[]','{}','{"Statement":[]}'])assert.deepEqual(policy.build({...defaultValues(policy),...fixture(policy.id),PolicyDocument:document},'test').files,{});
});
