import { error,              } from '../core/findings.js';
                                                     
import { blk, dat, e, jsonencode, output, res, x } from '../terraform/blueprints/migration/common.js';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.js';

export const AWS_STEPFUNCTIONS_SERVICE = {
  id: 'aws_service_stepfunctions', label: 'Set up a Lambda orchestration workflow',
  description: 'Create a Standard or Express state machine with a Lambda task, bounded retries, execution timeout and retained logs.',
  emits: ['aws_sfn_state_machine', 'aws_cloudwatch_log_group'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'State machine name', control: 'text' },
    { id: 'type', label: 'Workflow type', control: 'select', default: 'STANDARD', options: [{ value: 'STANDARD', label: 'Standard — durable workflow' }, { value: 'EXPRESS', label: 'Express — short, high-volume workflow' }] },
    { id: 'function_name', label: 'Existing Lambda function name', control: 'text', hint: 'Function in the deployment account and region. Receives the execution input as its payload.' },
    { id: 'role', label: 'Existing execution IAM role ARN', control: 'text', hint: 'Trust states.amazonaws.com. Grant invocation of the selected Lambda, log delivery permissions and X-Ray permissions when tracing is enabled.' },
    { id: 'timeout', label: 'Workflow timeout (seconds)', control: 'number', default: 300, min: 1, max: 31536000 },
    { id: 'attempts', label: 'Transient Lambda error retries', control: 'number', default: 3, min: 0, max: 10 },
    { id: 'interval', label: 'Initial retry interval (seconds)', control: 'number', default: 2, min: 1, max: 60 },
    { id: 'log_level', label: 'Execution log level', control: 'select', default: 'ALL',options:['ALL','ERROR','FATAL','OFF'].map(value=>({value,label:value})),hint:'Express has no Step Functions execution history. Logs are best effort; Off removes this execution-log destination.' },
    { id: 'retention', label: 'Execution log retention', control: 'select', default: '30', options: [7, 14, 30, 60, 90, 180, 365].map(value => ({ value: String(value), label: value + ' days' })),showWhen:{input:'log_level',equals:['ALL','ERROR','FATAL']} },
    { id: 'tracing', label: 'Enable X-Ray tracing', control: 'toggle', default: true },
  ],
  build(values) {
    const findings            = [];
    const reject = (path        , message        ) => findings.push(error('aws.stepfunctions.' + path, message, { path }));
    const name = String(values.name ?? ''), type = String(values.type ?? ''), fn = String(values.function_name ?? '');
    const location = String(values.aws_region ?? ''), partition = awsServicePartition(location), role = String(values.role ?? '');
    for(const key of ['aws_region','name','type','function_name','role','log_level'])if(values[key]!==undefined&&typeof values[key]!=='string')reject(key,'Enter text or select a listed value.');
    if(!awsServiceRegion.options .some(option=>option.value===location))reject('aws_region','Select a listed region.');
    const tracing=values.tracing===true||values.tracing==='true';
    if(![true,false,'true','false'].includes(values.tracing                  ))reject('tracing','Select enabled or disabled.');
    const logLevel=values.log_level===undefined?'ALL':String(values.log_level);
    if(!['ALL','ERROR','FATAL','OFF'].includes(logLevel))reject('log_level','Select a supported execution log level.');
    const parsed = /^arn:([^:]+):iam::(\d{12}):role\/(?:[A-Za-z0-9+=,.@_-]+\/)*[A-Za-z0-9+=,.@_-]{1,64}$/.exec(role);
    const roleResource=role.split(':role/')[1]??'';
    if(roleResource.lastIndexOf('/')+2>512)reject('role','Use an IAM role path of at most512characters.');
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(name)) reject('name', 'Use 1–80 letters, numbers, hyphens or underscores.');
    if (!['STANDARD', 'EXPRESS'].includes(type)) reject('type', 'Select Standard or Express.');
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(fn)) reject('function_name', 'Enter an existing Lambda function name.');
    if (!parsed || parsed[1] !== partition) reject('role', 'Enter an existing execution role ARN in the selected partition.');
    const integer = (key        , min        , max        ) => { const raw=values[key],value = Number(raw); if (!['string','number'].includes(typeof raw)||String(raw).trim()==='' || !Number.isSafeInteger(value) || value < min || value > max) reject(key, 'Enter a whole number from ' + min + ' to ' + max + '.'); return value; };
    const timeout = integer('timeout', 1, type === 'EXPRESS' ? 300 : 31536000), attempts = integer('attempts', 0, 10), interval = integer('interval', 1, 60);
    const retention = Number(values.retention);
    if (logLevel!=='OFF'&&(!['string','number'].includes(typeof values.retention)||![7, 14, 30, 60, 90, 180, 365].includes(retention))) reject('retention', 'Select execution log retention.');
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    return awsServiceModule(location, [
      dat('aws_caller_identity', 'current', {}),
      dat('aws_lambda_function', 'task', { function_name: fn }),
      ...(logLevel==='OFF'?[]:[res('aws_cloudwatch_log_group', 'execution', { name: '/aws/vendedlogs/states/' + name, retention_in_days: retention,skip_destroy:true })]),
      res('aws_sfn_state_machine', 'configured', {
        name, type, role_arn: role,
        definition: x(jsonencode({ StartAt: 'InvokeLambda', TimeoutSeconds: timeout, States: {
          InvokeLambda: { Type: 'Task', Resource: 'arn:' + partition + ':states:::lambda:invoke', Parameters: { FunctionName: e('data.aws_lambda_function.task.arn'), 'Payload.$': '$' }, OutputPath: '$.Payload',
            Retry: [{ ErrorEquals: ['Lambda.ServiceException', 'Lambda.AWSLambdaException', 'Lambda.SdkClientException', 'Lambda.TooManyRequestsException'], IntervalSeconds: interval, MaxAttempts: attempts, BackoffRate: 2 }], End: true },
        } })),
      }, [
        blk('logging_configuration', { ...(logLevel==='OFF'?{}:{log_destination: x('"${aws_cloudwatch_log_group.execution.arn}:*"')}), include_execution_data: false, level: logLevel }),
        blk('tracing_configuration', { enabled: tracing }),
        blk('lifecycle', { prevent_destroy: true }, [blk('precondition', { condition: x('data.aws_caller_identity.current.account_id == ' + JSON.stringify(parsed?.[2] ?? '')), error_message: 'Use an execution role in the deployment account.' })]),
      ]),
      output('state_machine_arn', 'aws_sfn_state_machine.configured.arn'),
    ], `# Lambda orchestration with Step Functions

## Prepare
Confirm the selected function handles execution input and duplicate invocations safely. Prepare a states.amazonaws.com-trusted execution role with lambda:InvokeFunction on this function, CloudWatch Logs delivery permissions, and X-Ray permissions if enabled. Scope the trust to the intended source account and state machine. Grant operators the required Step Functions execution permissions separately. Confirm regional support and review Standard versus Express delivery and billing semantics. Express runs are limited to five minutes.

## Implement
Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review the task, execution role, overall timeout, transient-error retries, logs and tracing. Apply the saved plan. The generated Amazon States Language definition invokes Lambda synchronously and returns its Payload. Application errors and exhausted transient retries fail the execution. This form covers a single Lambda task; use the existing state-machine definition builder for branching, parallel states, callbacks and other service integrations.

## Verify
Read state_machine_arn. Start a test execution with representative JSON input using the AWS CLI or console. Check the returned payload and execution status. Exercise application errors, timeouts and transient failures in a test environment. Inspect execution logs and traces. Execution payload logging is disabled, but review handler logging and exception messages for sensitive data. Express execution history relies on its configured logs.

## Recovery
Select ALL, ERROR, FATAL or OFF logging according to the approved observability requirement. OFF creates no execution-log group and disables this destination; retained groups from earlier configurations require explicit import/disposal management. Other levels retain the group on Terraform removal. CloudWatch delivery is best effort and cannot guarantee complete Express history. Standard execution history remains in Step Functions even with CloudWatch logging OFF and execution payload logging disabled. X-Ray tracing is independently selectable and can also expose operational metadata.

Stop affected Standard executions where appropriate and correct the underlying task before retrying or redriving. Express executions cannot be stopped through StopExecution. Avoid duplicate side effects when replaying input. Keep the preceding workflow available through cutover. Type changes replace the state machine and are blocked by Terraform prevent_destroy until explicitly reviewed. Preserve required logs and drain executions before retirement.

## Cost and data authorization
Standard bills state transitions; Express bills executions, duration and memory. Asynchronous Express is at least once, synchronous Express at most once; Standard orchestration's exactly-once model does not remove duplicates introduced by configured task retries or application replay. This form defines the workflow, not its caller's execution API. Model actual attempts, Lambda duration/requests, logs and tracing in the separate TCO module; timeout and retry limits do not guarantee monthly cost.

For civilian, DoD and State inputs, record classification, function/execution/history/log/trace boundaries, retention, operator access and exact regional offering authorization. Review applicable agency product approvals or exceptions, CDM, STIG/SRG, cryptographic validation and DoDIN requirements. Disabled payload logs or tracing do not erase execution history or establish an ATO or classified boundary. Actual role trust, permissions, quotas, Lambda behavior and runtime success remain owner checks. This generator starts no executions and reads no real history, function output, logs or traces.

https://docs.aws.amazon.com/step-functions/latest/dg/connect-lambda.html
https://docs.aws.amazon.com/step-functions/latest/dg/cw-logs.html
https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html
`, findings);
  },
}                    ;
