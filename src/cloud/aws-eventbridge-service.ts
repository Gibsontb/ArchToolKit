import { parseUniqueJson } from '../core/strict-json.ts';
import { error, type Finding } from '../core/findings.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, dat, e, jsonencode, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { awsServiceModule, awsServiceRegion } from './aws-service-module.ts';

export const AWS_EVENTBRIDGE_SERVICE = {
  id: 'aws_service_eventbridge', label: 'Route EventBridge events to Lambda',
  description: 'Configure a matching rule on a new or existing event bus, scoped Lambda permission and an optional new dead-letter queue.',
  emits: ['aws_cloudwatch_event_bus', 'aws_cloudwatch_event_rule', 'aws_cloudwatch_event_target', 'aws_lambda_permission', 'aws_sqs_queue', 'aws_sqs_queue_policy'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'Rule name', control: 'text' },
    { id: 'bus_mode', label: 'Event bus', control: 'select', default: 'existing', options: [{ value: 'existing', label: 'Existing event bus' }, { value: 'new', label: 'Create a custom event bus' }] },
    { id: 'bus_name', label: 'Event bus name', control: 'text', default: 'default' },
    { id: 'pattern', label: 'Event pattern (JSON)', control: 'textarea', default: '{\n  "source": ["com.example.orders"],\n  "detail-type": ["OrderCreated"]\n}', hint: 'Match the producer event envelope. Verify the pattern with EventBridge TestEventPattern before deployment.' },
    { id: 'function_name', label: 'Existing Lambda target name', control: 'text', hint: 'Function in this deployment account and region. Its handler must accept the original EventBridge event envelope.' },
    { id: 'attempts', label: 'Maximum delivery retries', control: 'number', default: 185, min: 0, max: 185 },
    { id: 'age', label: 'Maximum event age (seconds)', control: 'number', default: 86400, min: 60, max: 86400 },
    { id: 'dlq', label: 'Create an encrypted delivery dead-letter queue', control: 'toggle', default: true },
    { id: 'dlq_name', label: 'Delivery dead-letter queue name', control: 'text', hint: 'Optional. Blank uses rule-name-dlq when the rule name is valid for SQS; names with dots require an explicit queue name.',showWhen:{input:'dlq',equals:['true']} },
    { id: 'enabled', label: 'Enable the rule', control: 'toggle', default: true },
  ],
  build(values):ReturnType<typeof awsServiceModule> {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.eventbridge.' + path, message, { path }));
    const name = String(values.name ?? ''), bus = String(values.bus_name ?? ''), mode = String(values.bus_mode ?? ''), fn = String(values.function_name ?? '');
    const location=String(values.aws_region??'');
    for(const key of ['aws_region','name','bus_name','bus_mode','function_name','pattern'])if(values[key]!==undefined&&typeof values[key]!=='string')reject(key,'Enter text or select listed values.');
    if(!awsServiceRegion.options!.some(option=>option.value===location))reject('aws_region','Select a listed region.');
    const flag=(key:string)=>{const value=values[key];if(![true,false,'true','false'].includes(value as boolean|string))reject(key,'Select enabled or disabled.');return value===true||value==='true';};
    const deadletter=flag('dlq'),enabled=flag('enabled'),queueName=String(values.dlq_name??'').trim()||name+'-dlq';
    if(deadletter&&(values.dlq_name!==undefined&&typeof values.dlq_name!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(queueName)))reject('dlq_name','Use 1–80 letters, digits, underscores or hyphens for the new standard SQS queue.');
    if (!/^[A-Za-z0-9_.-]{1,64}$/.test(name)) reject('name', 'Use 1–64 letters, numbers, dots, hyphens or underscores.');
    if (!['existing', 'new'].includes(mode)) reject('bus_mode', 'Select an event bus option.');
    if (!/^[A-Za-z0-9_.-]{1,256}$/.test(bus) || (mode === 'new' && (bus === 'default' || bus.startsWith('aws.')))) reject('bus_name', 'Enter a bus name. New custom buses cannot use default or an aws. prefix.');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(fn)) reject('function_name', 'Enter an existing Lambda function name.');
    let pattern: unknown;
    try { pattern = parseUniqueJson(String(values.pattern ?? '')); if (!pattern || Array.isArray(pattern) || typeof pattern !== 'object' || !Object.keys(pattern).length) throw new Error(); }
    catch { reject('pattern', 'Enter a nonempty EventBridge event-pattern JSON object without duplicate keys or nonfinite numbers.'); }
    if (new TextEncoder().encode(JSON.stringify(pattern) ?? '').length > 4096) reject('pattern', 'Keep the event pattern within 4096 bytes.');
    const attempts = Number(values.attempts), age = Number(values.age);
    if (!['string','number'].includes(typeof values.attempts)||String(values.attempts).trim()==='' || !Number.isSafeInteger(attempts) || attempts < 0 || attempts > 185) reject('attempts', 'Enter 0–185 delivery retries.');
    if (!['string','number'].includes(typeof values.age)||String(values.age).trim()===''||!Number.isSafeInteger(age) || age < 60 || age > 86400) reject('age', 'Enter an event age from 60–86400 seconds.');
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    const result=awsServiceModule(location, [
      dat('aws_caller_identity','current',{}),
      ...(mode === 'new' ? [res('aws_cloudwatch_event_bus', 'configured', { name: bus })] : [dat('aws_cloudwatch_event_bus', 'configured', { name: bus })]),
      dat('aws_lambda_function', 'target', { function_name: fn }),
      res('aws_cloudwatch_event_rule', 'configured', {
        name, event_bus_name: x((mode === 'new' ? '' : 'data.') + 'aws_cloudwatch_event_bus.configured.name'), event_pattern: JSON.stringify(pattern ?? {}), state: enabled ? 'ENABLED' : 'DISABLED',
      }),
      res('aws_lambda_permission', 'events', { statement_id_prefix: 'AllowEventBridge-', action: 'lambda:InvokeFunction', function_name: x('data.aws_lambda_function.target.function_name'), principal: 'events.amazonaws.com', source_arn: x('aws_cloudwatch_event_rule.configured.arn'),source_account:x('data.aws_caller_identity.current.account_id') }),
      ...(deadletter ? [
        res('aws_sqs_queue', 'delivery_failures', { name: queueName, sqs_managed_sse_enabled: true, message_retention_seconds: 1209600,max_message_size:1048576 }),
        res('aws_sqs_queue_policy', 'delivery_failures', {
          queue_url: x('aws_sqs_queue.delivery_failures.id'),
          policy: x(jsonencode({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Principal: { Service: 'events.amazonaws.com' }, Action: 'sqs:SendMessage', Resource: e('aws_sqs_queue.delivery_failures.arn'), Condition: { ArnEquals: { 'aws:SourceArn': e('aws_cloudwatch_event_rule.configured.arn') } } }] })),
        }),
      ] : []),
      res('aws_cloudwatch_event_target', 'configured', {
        rule: x('aws_cloudwatch_event_rule.configured.name'), event_bus_name: x('aws_cloudwatch_event_rule.configured.event_bus_name'), target_id: 'lambda', arn: x('data.aws_lambda_function.target.arn'),
        depends_on: x('[aws_lambda_permission.events' + (deadletter ? ', aws_sqs_queue_policy.delivery_failures' : '') + ']'),
      }, [blk('retry_policy', { maximum_retry_attempts: attempts, maximum_event_age_in_seconds: age }), ...(deadletter ? [blk('dead_letter_config', { arn: x('aws_sqs_queue.delivery_failures.arn') })] : [])]),
      output('rule_arn', 'aws_cloudwatch_event_rule.configured.arn'),
      ...(deadletter ? [output('delivery_failure_queue', 'aws_sqs_queue.delivery_failures.id')] : []),
    ], `# EventBridge rule and Lambda target

## Prepare
Confirm the existing target Lambda accepts the producer's event envelope and handles duplicate delivery idempotently. This form routes events within the deployment account and region. Use a custom bus for application events or an appropriate existing bus for service events. Grant producers events:PutEvents on the intended bus separately. Validate representative matching and nonmatching event envelopes with aws events test-event-pattern before applying the rule.

## Implement
Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review the event pattern, bus, target, retries and delivery-failure retention. Apply the saved plan. Rule state follows the selected Enable setting. The optional new encrypted standard SQS queue has a rule-scoped policy; existing queue policies are not replaced. Dotted rule names require a separate valid queue name.

## Verify
Publish a representative application event to the selected bus, or trigger the intended AWS service event. Check rule matches, invocations, delivery failures and Lambda logs. Test nonmatching events. Test failure delivery and queue monitoring in an isolated environment. EventBridge delivery retries and its DLQ cover delivery failures; Lambda asynchronous execution failures need the function's own retry/destination policy. Monitor and handle both paths.

## Recovery
Disable the rule through a reviewed configuration change before making target corrections. Preserve failed events and redrive only after the cause is fixed, accounting for duplicate processing. Without the delivery DLQ, exhausted deliveries can be lost. Drain and export required failed messages before removing the queue. Scheduler jobs, Pipes, cross-account delivery and non-Lambda targets use their corresponding existing resource builders.

This recipe uses classic EventBridge bus/rule/target resources; it does not implement the newer Custom Event Bus subscriber API. The delivery DLQ is configured for1MiB and14days; EventBridge's event envelope and failure attributes still consume message capacity, so test the largest approved event plus metadata and monitor failed-to-DLQ metrics. A larger accepted PutEvents entry is not a guaranteed DLQ delivery. Some nonretryable delivery errors go directly to the DLQ. Lambda execution errors after accepted asynchronous delivery require separate function destinations/retries. Avoid event loops and unbounded redrive.

## Cost and data authorization
This standalone root requires AWS provider >=6.20,<7 for current SQS message-size support, including stable later edits with DLQ disabled. Review lock upgrades and keep incompatible roots separate; other service roots retain their own requirements. Model actual event/request volume, payload chunks, retries, Lambda duration/requests, SQS storage/requests and logs/metrics in the separate TCO module. No matching-pattern syntax check guarantees event coverage or an invoice.

For civilian, DoD and State events, confirm classification, producer/bus/function/DLQ/log boundaries, payload/error metadata, retention, redrive roles and exact regional offering authorization. Record applicable agency product approvals/exceptions, CDM, STIG/SRG, cryptographic module validation and DoDIN interoperability evidence. Encryption and scoped policies do not establish an ATO or authorize cross-boundary transfer. This generator performs no TestEventPattern, publication, Lambda invocation, queue reads or redrive.

https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-targets.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-use-resource-based.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-rule-dlq.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-putevents.html
`, findings);
    return {...result,files:{...result.files,'versions.tf':result.files['versions.tf']!.replace('~> 5.0','>= 6.20.0, < 7.0.0')}};
  },
} satisfies Blueprint;
