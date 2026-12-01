import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_SQS_SERVICE,AWS_SNS_SERVICE} from './aws-messaging-services.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const complete=(result:ReturnType<typeof AWS_SQS_SERVICE.build>)=>({...result,findings:result.findings??[],code:result.files['main.tf']??''});
const sqs=(extra={})=>complete(AWS_SQS_SERVICE.build({...defaultValues(AWS_SQS_SERVICE),aws_region:'us-east-1',name:'app-work',...extra},'queue'));
const sns=(extra={})=>complete(AWS_SNS_SERVICE.build({...defaultValues(AWS_SNS_SERVICE),aws_region:'us-east-1',name:'app-notifications',...extra},'topic'));
test('queue and topic select distinct service forms and configure different resources',()=>{
 assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-simple-queue-service')?.terraform[0],AWS_SQS_SERVICE);assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-simple-notification-service')?.terraform[0],AWS_SNS_SERVICE);
 assert.equal(sqs().findings.filter(f=>f.severity==='error').length,0);assert.equal(sns().findings.filter(f=>f.severity==='error').length,0);
 assert.ok(sqs().code.includes('aws_sqs_queue'));assert.ok(!sqs().code.includes('aws_sns_topic'));assert.ok(sns().code.includes('aws_sns_topic'));
});
test('SQS FIFO, encryption and matching DLQ settings reach the generated files',()=>{
 const result=sqs({queue_type:'fifo',dlq:'new',encryption:'kms',kms_key:'alias/queue-key'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=result.code;for(const expected of ['app-work.fifo','app-work-dlq.fifo','content_based_deduplication = true','maxReceiveCount = 5','byQueue','kms_master_key_id = "alias/queue-key"'])assert.ok(code.includes(expected),expected);
 assert.ok(sqs({poll_seconds:30}).findings.some(f=>f.severity==='error'));assert.ok(sqs({encryption:'kms',kms_key:''}).findings.some(f=>f.severity==='error'));assert.ok(sqs({queue_type:'fifo',name:'a'.repeat(76)}).findings.some(f=>f.severity==='error'));
});
test('SNS validates endpoint type and FIFO restrictions before export',()=>{
 assert.ok(sns({topic_type:'fifo',subscription_protocol:'email',endpoint:'owner@example.org'}).findings.some(f=>f.code==='aws.sns.fifo-endpoint'));
 assert.ok(sns({subscription_protocol:'https',endpoint:'http://example.org'}).findings.some(f=>f.code==='aws.sns.https'));
 assert.ok(sns({subscription_protocol:'sqs',endpoint:'https://sqs.us-east-1.amazonaws.com/123456789012/app'}).findings.some(f=>f.code==='aws.sns.arn'));
 const result=sns({topic_type:'fifo',subscription_protocol:'sqs',endpoint:'arn:aws:sqs:us-east-1:123456789012:app-work.fifo'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(result.code.includes('aws_sns_topic_subscription'));assert.ok(result.code.includes('app-notifications.fifo'));
});

test('SQS supports current payload and FIFO throughput choices without accepting malformed saved fields',()=>{
 const large=sqs({max_message_bytes:1048576,queue_type:'fifo',fifo_throughput:'high',content_deduplication:false,dlq:'new',encryption:'kms',kms_key:'alias/queue-key'});assert.deepEqual(large.findings,[]);assert.match(large.files['versions.tf']!,/>= 6\.20\.0, < 7\.0\.0/);assert.equal((large.code.match(/max_message_size = 1048576/g)??[]).length,2);assert.equal((large.code.match(/fifo_throughput_limit = "perMessageGroupId"/g)??[]).length,2);assert.match(large.code,/content_based_deduplication = false/);
 assert.match(sqs().files['versions.tf']!,/>= 6\.20\.0, < 7\.0\.0/);assert.match(sqs({queue_type:'fifo',fifo_throughput:'standard'}).code,/deduplication_scope = "queue"/);
 for(const changed of [{visibility_seconds:false},{delay_seconds:' '},{poll_seconds:null},{max_message_bytes:1048577},{dlq:'unknown'},{queue_type:'fifo',fifo_throughput:null},{queue_type:'fifo',content_deduplication:'unknown'},{encryption:'kms',kms_key:'arn:aws:kms:eu-west-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}]){const invalid=sqs(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'));assert.deepEqual(invalid.files,{});}
 assert.deepEqual(sqs({fifo_throughput:'ignored',content_deduplication:'ignored',kms_key:'ignored',max_receive_count:'ignored'}).findings,[]);
});

test('SNS topic size, protocol, partition and FIFO choices generate compatible configurations',()=>{
 const queue='arn:aws:sqs:us-east-1:123456789012:application',lambda='arn:aws:lambda:us-east-1:123456789012:function:handler',stream='arn:aws:firehose:us-east-1:123456789012:deliverystream/application',role='arn:aws:iam::123456789012:role/SnsFirehose';
 assert.match(sns({max_message_bytes:262144}).code,/maximum_message_size = 262144/);
 const large=sns({max_message_bytes:1048576,subscription_protocol:'lambda',endpoint:lambda});assert.deepEqual(large.findings,[]);assert.match(large.code,/maximum_message_size = 1048576/);assert.match(large.files['versions.tf']!,/>= 6\.74\.0, < 7\.0\.0/);
 assert.match(sns({max_message_bytes:1024}).code,/maximum_message_size = 1024/);assert.match(sns().files['versions.tf']!,/>= 6\.74\.0, < 7\.0\.0/);
 const fifo=sns({topic_type:'fifo',fifo_scope:'MessageGroup',content_deduplication:false,subscription_protocol:'sqs',endpoint:queue,raw_delivery:true});assert.deepEqual(fifo.findings,[]);assert.match(fifo.code,/fifo_throughput_scope = "MessageGroup"/);assert.match(fifo.code,/content_based_deduplication = false/);assert.match(fifo.code,/raw_message_delivery = true/);assert.match(fifo.files['versions.tf']!,/>= 6\.74\.0, < 7\.0\.0/);
 const firehose=sns({max_message_bytes:1000000,subscription_protocol:'firehose',endpoint:stream,subscription_role:role});assert.deepEqual(firehose.findings,[]);assert.ok(firehose.code.includes('subscription_role_arn = "'+role+'"'));
 for(const changed of [{max_message_bytes:null},{max_message_bytes:1048577},{max_message_bytes:1048576,subscription_protocol:'https',endpoint:'https://example.org/notify'},{max_message_bytes:1048576,subscription_protocol:'email',endpoint:'owner@example.org'},{max_message_bytes:1048576,subscription_protocol:'firehose',endpoint:stream,subscription_role:role},{subscription_protocol:'firehose',endpoint:stream},{subscription_protocol:'sqs',endpoint:queue+'.fifo'},{subscription_protocol:'sqs',endpoint:queue+'#fifo'},{aws_region:'us-gov-west-1',subscription_protocol:'lambda',endpoint:lambda},{topic_type:'fifo',fifo_scope:'unknown'},{subscription_protocol:'sqs',endpoint:queue,raw_delivery:'unknown'}]){const invalid=sns(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'),JSON.stringify(changed));assert.deepEqual(invalid.files,{});}
 assert.deepEqual(sns({raw_delivery:'ignored',fifo_scope:'ignored',content_deduplication:'ignored',endpoint:'ignored',subscription_role:'ignored'}).findings,[]);
});
