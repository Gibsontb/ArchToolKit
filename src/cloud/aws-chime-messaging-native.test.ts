import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';
import {defaultValues} from '../kit/blueprint.ts';
import {CHIME_MESSAGING_REGIONS} from './aws-chime-messaging-native.ts';
test('messaging native templates preserve published resources and explicit regional placement',async()=>{
 for(const type of ['AppInstance','AppInstanceUser','Channel','ChannelFlow']){
  const build=awsCloudFormationBuild('AWS::Chime::'+type)!;await build.load!();
  for(const region of CHIME_MESSAGING_REGIONS){
   const app=`arn:aws:chime:${region}:123456789012:app-instance/11111111-2222-3333-4444-555555555555`,user=app+'/user/synthetic-user';
   const values={...defaultValues(build),aws_region:region,Name:'Synthetic test',AppInstanceArn:app,AppInstanceUserId:'synthetic-user',ChimeBearer:user,MemberArns:JSON.stringify([user]),ModeratorArns:JSON.stringify([user]),Processors:JSON.stringify([{Name:'approved',ExecutionOrder:1,FallbackAction:'ABORT',Configuration:{Lambda:{ResourceArn:`arn:aws:lambda:${region}:123456789012:function:approved`,InvocationType:'ASYNC'}}}])};
   const result=build.build(values,'test');assert.deepEqual(result.findings,[]);
   const resource=JSON.parse(result.files['template.json']!).Resources.Service;assert.equal(resource.Type,'AWS::Chime::'+type);assert.equal(resource.DeletionPolicy,'Retain');
   if(type==='Channel'){assert.equal(resource.Properties.Privacy,'PRIVATE');assert.equal(resource.Properties.AppInstanceArn,app);}
   assert.equal(JSON.parse(result.files['PLACEMENT.json']!).region,region);assert.match(result.files['SERVICE-SETUP.md']!,/does not implement this client/);
   for(const overrides of [{aws_region:'us-west-2'},{aws_region:'us-gov-east-1'},...(type!=='AppInstance'?[{AppInstanceArn:app.replace(region,'us-west-2')}]:[]),...(type==='Channel'?[{ChimeBearer:user.replace('123456789012','222222222222')},{MemberArns:'[42]'},{ModeratorArns:'{}'},{Privacy:''}]:[]),...(type==='ChannelFlow'?[{Processors:'[]'},{Processors:values.Processors.replace('123456789012','222222222222')},{Processors:values.Processors.replace(region,'us-west-2')},{Processors:values.Processors.replace('ASYNC','SYNC')}]:[])]){
    const invalid=build.build({...values,...overrides},'test');assert.deepEqual(invalid.files,{});assert.ok(invalid.findings?.some(f=>f.severity==='error'));
   }
  }
 }
});
