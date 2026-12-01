import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_EVENTBRIDGE_SERVICE } from './aws-eventbridge-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_EVENTBRIDGE_SERVICE), aws_region: 'us-east-1', name: 'order-events', function_name: 'orders' };

test('EventBridge scopes Lambda and delivery DLQ permissions to its configured rule', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-eventbridge')?.terraform[0], AWS_EVENTBRIDGE_SERVICE);
  const result = AWS_EVENTBRIDGE_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  const code = result.files['main.tf']!;
  assert.match(code, /data "aws_cloudwatch_event_bus"/);
  assert.match(code, /source_arn\s+= aws_cloudwatch_event_rule.configured.arn/);
  assert.match(code, /aws:SourceArn/);
  assert.match(code, /Resource\s+= aws_sqs_queue.delivery_failures.arn/);
  assert.match(code, /sqs_managed_sse_enabled\s+= true/);
  assert.match(code, /maximum_retry_attempts\s+= 185/);
});

test('EventBridge supports a new bus and disabled rule without a DLQ', () => {
  const result = AWS_EVENTBRIDGE_SERVICE.build({ ...values, bus_mode: 'new', bus_name: 'application', dlq: false, enabled: false });
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /resource "aws_cloudwatch_event_bus"/);
  assert.match(result.files['main.tf']!, /state\s+= "DISABLED"/);
  assert.doesNotMatch(result.files['main.tf']!, /aws_sqs_queue/);
});

test('EventBridge rejects malformed patterns, reserved new bus names and retry ranges', () => {
  const invalid = AWS_EVENTBRIDGE_SERVICE.build({ ...values, pattern: '[]', bus_mode: 'new', attempts: '', age: 0 });
  for (const path of ['pattern', 'bus_name', 'attempts', 'age']) assert.ok(invalid.findings.some(finding => finding.path === path), path);
});

test('EventBridge blocks malformed controls and ambiguous JSON without files',()=>{
 for(const extra of [{aws_region:'unknown'},{attempts:false},{attempts:null},{age:true},{enabled:'yes'},{dlq:1},{pattern:'{"source":["a"],"source":["b"]}'},{pattern:'{"detail":{"value":[1e999]}}'},{pattern:true},{name:'order.events'},{dlq_name:true}]){
 const result=AWS_EVENTBRIDGE_SERVICE.build({...values,...extra} as typeof values);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});
 }
});

test('EventBridge supports dotted rules with explicit standard queue and literal patterns',()=>{
 const result=AWS_EVENTBRIDGE_SERVICE.build({...values,name:'order.events',dlq_name:'order-events-delivery',attempts:0,age:60,enabled:'false',dlq:'true',pattern:'{"detail":{"path":["${literal}"]}}'} as typeof values);assert.deepEqual(result.findings,[]);const code=result.files['main.tf']!;assert.match(code,/name\s+= "order-events-delivery"/);assert.match(code,/max_message_size\s+= 1048576/);assert.match(code,/state\s+= "DISABLED"/);assert.match(code,/\$\$\{literal\}/);assert.match(code,/source_account\s+= data.aws_caller_identity.current.account_id/);assert.match(result.files['versions.tf']!,/>= 6.20.0, < 7.0.0/);
 const hidden=AWS_EVENTBRIDGE_SERVICE.build({...values,name:'order.events',dlq:false,dlq_name:true} as typeof values);assert.deepEqual(hidden.findings,[]);assert.doesNotMatch(hidden.files['main.tf']!,/aws_sqs_queue/);
});
