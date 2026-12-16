import{test}from'node:test';import assert from'node:assert/strict';
import type{Blueprint}from'../kit/blueprint.ts';
import{withKinesisExpert,kinesisRawFindings,kinesisRawInputs,KINESIS_EXTRA_NATIVE}from'./aws-kinesis-expert.ts';
const base:Blueprint={id:'test',label:'test',description:'fixture',emits:[],inputs:[{id:'r.retention_period',label:'retention',control:'number'}],build(v){return{files:{'body.json':JSON.stringify(v)},findings:[]};}};
test('module preserves states and supports only its exact numeric contract',()=>{const b=withKinesisExpert(base,'community.aws.kinesis_stream');
 for(const retention of[1,3,14,8761])assert.deepEqual(b.build({'r.shards':1,'r.retention_period':retention},'').files,{});
 assert.deepEqual(b.build({},'').files,{});
 for(const retention of[24,48,168,2555,8760,'{{ reviewed_hours }}'])assert.ok(b.build({'r.shards':1,'r.retention_period':retention},'').files['body.json']);
 assert.deepEqual(b.build({'r.state':'absent'},'').files,{});
 assert.ok(b.build({'r.state':'absent',kinesis_effects_reviewed:'true'},'').files['body.json']);
 assert.deepEqual(b.inputs.find(i=>i.id==='r.retention_period')?.options?.map(o=>o.value),['24','48','72','168','730','2555','8760']);
});
test('channel has exactly one destination and deliberate active-delivery intent',()=>{const b=withKinesisExpert(base,'AWS::Kinesis::Channel');const common={kinesis_effects_reviewed:'true'};
 assert.deepEqual(b.build(common,'').files,{});
 assert.deepEqual(b.build({...common,S3DestinationConfiguration:'{}',S3TablesDestinationConfiguration:'{}'},'').files,{});
 assert.deepEqual(b.build({S3DestinationConfiguration:'{}'},'').files,{});
 for(const key of['S3DestinationConfiguration','S3TablesDestinationConfiguration'])assert.ok(b.build({...common,[key]:'{}'},'').files['RESOURCE-REVIEW.md']);
});
test('all seven extra forms have scoped guide/effect handling without canonical raw changes',()=>{
 for(const type of['aws_kinesis_account_settings','aws_kinesis_resource_policy']){assert.equal(kinesisRawFindings(type,{}).length,1);assert.equal(kinesisRawFindings(type,{kinesis_effects_reviewed:'true'}).length,0);assert.equal(kinesisRawInputs(type,[]).length,1);}
 assert.equal(kinesisRawInputs('aws_kinesis_stream',[]).length,1);assert.equal(kinesisRawFindings('aws_kinesis_stream',{'r.encryption_type':'NONE'}).length,1);assert.equal(kinesisRawFindings('aws_kinesis_stream',{'r.enforce_consumer_deletion':true}).length,1);
 assert.deepEqual(kinesisRawFindings('aws_kinesis_stream',{}),[]);
 for(const type of KINESIS_EXTRA_NATIVE.filter(t=>!t.endsWith('Channel')))assert.ok(withKinesisExpert(base,type).build({kinesis_effects_reviewed:'true'},'').files['RESOURCE-REVIEW.md']);
 let loaded=false;const lazy={...base,get inputs(){return loaded?base.inputs:[];}};const b=withKinesisExpert(lazy,'AWS::Kinesis::Stream');assert.deepEqual(b.inputs,[]);loaded=true;assert.ok(b.inputs.length>0);
});


