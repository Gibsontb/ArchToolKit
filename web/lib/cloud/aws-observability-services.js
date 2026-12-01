import { error,              } from '../core/findings.js';
                                                     
import { output, res, x } from '../terraform/blueprints/migration/common.js';
import { quote } from '../terraform/hcl.js';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.js';
import {placementRegionOptions} from '../kit/placement-regions.js';

const choices = (values                   ) => values.map(value => ({ value, label: value }));
const statistics = ['Average', 'Sum', 'Minimum', 'Maximum', 'SampleCount'];
const comparisons = [
  { value: 'GreaterThanThreshold', label: 'Above threshold' },
  { value: 'GreaterThanOrEqualToThreshold', label: 'At or above threshold' },
  { value: 'LessThanThreshold', label: 'Below threshold' },
  { value: 'LessThanOrEqualToThreshold', label: 'At or below threshold' },
];
const missingModes = [
  { value: 'missing', label: 'Mark insufficient data when all points are missing' },
  { value: 'ignore', label: 'Keep current state' },
  { value: 'breaching', label: 'Treat missing points as breaching' },
  { value: 'notBreaching', label: 'Treat missing points as within threshold' },
];
const retentionDays = [0, 1, 3, 5, 7, 14, 30, 60, 90, 120, 150, 180, 365, 400, 545, 731, 1096, 1827, 2192, 2557, 2922, 3288, 3653];
const applyGuide = 'Run terraform init, terraform validate, and terraform plan -out=service.tfplan. Verify the AWS account and review all changes before applying the saved plan.';
const numeric=(value        )=>typeof value==='number'||typeof value==='string'&&value.trim()!=='';

export const AWS_CLOUDWATCH_SERVICE            = {
  id: 'aws_service_cloudwatch',
  label: 'Set up a CloudWatch metric alarm',
  description: 'Evaluate one existing metric against a static threshold and optionally notify an existing SNS topic.',
  emits: ['aws_cloudwatch_metric_alarm'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'Alarm name', control: 'text' },
    { id: 'namespace', label: 'Metric namespace', control: 'combo', options: choices(['AWS/EC2', 'AWS/RDS', 'AWS/Lambda', 'AWS/ApplicationELB', 'CWAgent']) },
    { id: 'metric', label: 'Metric name', control: 'text', placeholder: 'CPUUtilization' },
    { id: 'dimensions', label: 'Metric dimensions', control: 'textarea', hint: 'One exact Name=Value pair per line, for example InstanceId=i-0123456789abcdef0. Leave blank for a metric published without dimensions.' },
    { id: 'statistic', label: 'Statistic', control: 'select', default: 'Average', options: choices(statistics) },
    { id: 'comparison', label: 'Comparison', control: 'select', default: 'GreaterThanThreshold', options: comparisons },
    { id: 'threshold', label: 'Threshold in metric units', control: 'number', default: 80 },
    { id: 'period', label: 'Period in seconds', control: 'number', default: 60, min: 10, hint: 'Use 10, 20 or 30 for a verified high-resolution metric, or a multiple of60. Match the source sampling interval; high-resolution alarms cost more.' },
    { id: 'evaluation', label: 'Evaluation periods', control: 'number', default: 3, min: 1 },
    { id: 'datapoints', label: 'Breaching periods required', control: 'number', default: 3, min: 1 },
    { id: 'missing', label: 'Missing data', control: 'select', default: 'missing', options: missingModes },
    { id: 'topic', label: 'Existing SNS topic ARN', control: 'text', hint: 'Optional. Sends notifications on transition to ALARM. Confirm the topic policy and subscriber delivery.' },
  ],
  build(values) {
    const findings            = [];
    const reject = (path        , message        ) => findings.push(error('aws.cloudwatch.' + path, message, { path }));
    const location = String(values.aws_region ?? '');
    const name = String(values.name ?? '').trim();
    const namespace = String(values.namespace ?? '').trim();
    const metric = String(values.metric ?? '').trim();
    if(!placementRegionOptions('aws').some(region=>region.value===location))reject('aws_region','Select a supported AWS region.');
    for (const [key, value] of [['name', name], ['namespace', namespace], ['metric', metric]]         ) {
      if (value.length < 1 || value.length > 255 || /[\x00-\x1f\x7f]/.test(value)) reject(key, 'Enter 1–255 characters without control characters.');
    }
    const dimensions = new Map                ();
    for (const line of String(values.dimensions ?? '').split(/\r?\n/).filter(line => line.trim())) {
      const separator = line.indexOf('=');
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim();
      if (separator < 1 || !/^(?!:)[\x20-\x7e]{1,255}$/.test(key) || !/^[\x20-\x7e]{1,1024}$/.test(value) || dimensions.has(key)) {
        reject('dimensions', 'Enter unique ASCII dimension names and nonempty values as Name=Value.');
        continue;
      }
      dimensions.set(key, value);
    }
    if (dimensions.size > 30) reject('dimensions', 'CloudWatch accepts up to 30 metric dimensions.');
    const period = Number(values.period), evaluation = Number(values.evaluation), datapoints = Number(values.datapoints);
    const threshold = Number(values.threshold);
    if (!numeric(values.period)||!Number.isSafeInteger(period) || ![10,20,30].includes(period)&&(period<60||period%60!==0)) reject('period', 'Use10,20,30 or a positive multiple of60 seconds.');
    if (!numeric(values.evaluation)||!Number.isSafeInteger(evaluation) || evaluation < 1 || period * evaluation > (period < 3600 ? 86400 : 604800)) {
      reject('evaluation', 'The evaluation window can span up to one day with periods under one hour, or seven days otherwise.');
    }
    if (!numeric(values.datapoints)||!Number.isSafeInteger(datapoints) || datapoints < 1 || datapoints > evaluation) reject('datapoints', 'Use 1 through the number of evaluation periods.');
    if (!numeric(values.threshold)||!Number.isFinite(threshold)) reject('threshold', 'Enter a finite threshold.');
    const statistic = String(values.statistic), comparison = String(values.comparison), missing = String(values.missing);
    if (!statistics.includes(statistic)) reject('statistic', 'Select a supported statistic.');
    if (!comparisons.some(option => option.value === comparison)) reject('comparison', 'Select a comparison.');
    if (!missingModes.some(option => option.value === missing)) reject('missing', 'Select a missing data behavior.');
    const topic = String(values.topic ?? '').trim();
    const partition = awsServicePartition(location);
    const topicArn = /^arn:([^:]+):sns:([^:]+):\d{12}:([A-Za-z0-9_-]+(?:\.fifo)?)$/.exec(topic);
    if (topic && (topicArn?.[1] !== partition || topicArn?.[2] !== location||topicArn[3] .length>256)) reject('topic', 'Enter a standard or FIFO SNS topic ARN in the selected region and partition.');
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};

    return awsServiceModule(location, [
      res('aws_cloudwatch_metric_alarm', 'configured', {
        alarm_name: name, namespace, metric_name: metric, statistic, period, threshold,
        evaluation_periods: evaluation, datapoints_to_alarm: datapoints, comparison_operator: comparison,
        treat_missing_data: missing, alarm_actions: topic ? [topic] : [],
        ...(dimensions.size ? { dimensions: x('{ ' + [...dimensions].map(([key, value]) => quote(key) + ' = ' + quote(value)).join(', ') + ' }') } : {}),
      }),
      output('alarm_arn', 'aws_cloudwatch_metric_alarm.configured.arn'),
    ], `# CloudWatch metric alarm

Confirm the metric is already publishing in the selected account and region. Match its exact namespace, name and dimension set, choose a period consistent with its sampling resolution, then review the threshold and missing-data behavior. If you use SNS, verify the topic policy, any KMS permissions and a confirmed subscriber.

${applyGuide}

Check the metric graph and the alarm history over a full evaluation window. Use a controlled test metric or approved test traffic to verify transitions and notification delivery. If the alarm stays in INSUFFICIENT_DATA, compare the dimension set and sampling interval with the source. Restore the previous threshold, period and actions through a reviewed plan if changes produce incorrect alerts.

https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/AlarmThatSendsEmail.html

This recipe uses one existing metric and a static threshold. The10/20/30-second periods require a metric published with one-second StorageResolution and incur high-resolution alarm pricing. They do not make a standard metric high resolution. The sliding evaluation window is limited to one day below one-hour periods, otherwise seven days; Metrics Insights, wall-clock windows and metric math need their own designs. Verify actual metric samples and M-out-of-N behavior before relying on alerts.

Both standard and FIFO SNS topics can receive CloudWatch alarm notifications. FIFO does not guarantee CloudWatch publishes notifications in order; validate consumer behavior. This export does not create topics, subscriptions or grants. Review scoped SourceArn/SourceAccount topic permissions, any KMS permissions and the approved subscriber/recipient boundary before an authorized end-to-end test. Only ALARM transition notifications are configured here; OK and INSUFFICIENT_DATA actions are separate.

Metric dimensions, names, alarm reasons and notifications can disclose workload details. For applicable civilian/DoD/State systems, record classification/privacy, approved account/region/topic/key/recipient and operational ownership/retention/authorization evidence. A valid alarm is not proof of telemetry, delivery, service health, an ATO or incident-response coverage. Review actual metric/alarm/high-resolution/SNS/logging rates and usage separately; no savings is inferred.

https://docs.aws.amazon.com/AmazonCloudWatch/latest/APIReference/API_PutMetricAlarm.html
https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Notify_Users_Alarm_Changes.html
`, findings);
  },
};

export const AWS_CLOUDWATCH_LOGS_SERVICE            = {
  id: 'aws_service_cloudwatch_logs',
  label: 'Set up a CloudWatch Logs group',
  description: 'Create a Standard log group with a retention policy and optional customer-managed KMS encryption.',
  emits: ['aws_cloudwatch_log_group'],
  inputs: [
    awsServiceRegion,
    { id: 'name', label: 'Log group name', control: 'text', placeholder: '/apps/production/api' },
    { id: 'retention', label: 'Retention', control: 'select', default: '30', options: retentionDays.map(days => ({ value: String(days), label: days ? days + ' days' : 'Never expire' })) },
    { id: 'kms_key', label: 'Existing KMS key ARN', control: 'text', hint: 'Optional. Use an enabled symmetric key in this region whose policy permits CloudWatch Logs.' },
  ],
  build(values) {
    const findings            = [];
    const location = String(values.aws_region ?? '');
    const name = String(values.name ?? '').trim();
    const retention = Number(values.retention);
    const key = String(values.kms_key ?? '').trim();
    if (!/^[A-Za-z0-9_./#-]{1,512}$/.test(name) || name.startsWith('aws/')) {
      findings.push(error('aws.logs.name', 'Enter a supported log group name that does not start with aws/.', { path: 'name' }));
    }
    if (!numeric(values.retention) || !retentionDays.includes(retention)) {
      findings.push(error('aws.logs.retention', 'Select a supported retention period.', { path: 'retention' }));
    }
    const partition = awsServicePartition(location);
    const arn = /^arn:([^:]+):kms:([^:]+):\d{12}:key\/(?:mrk-[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(key);
    if (key && (arn?.[1] !== partition || arn?.[2] !== location)) {
      findings.push(error('aws.logs.kms', 'Enter a KMS key ARN in the selected region and partition.', { path: 'kms_key' }));
    }
    if(!placementRegionOptions('aws').some(region=>region.value===location))findings.push(error('aws.logs.region','Select a supported AWS region.',{path:'aws_region'}));
    if(findings.some(f=>f.severity==='error'))return{files:{},findings};
    return awsServiceModule(location, [
      res('aws_cloudwatch_log_group', 'configured', {
        name, log_group_class:'STANDARD', retention_in_days: retention, ...(key ? { kms_key_id: key } : {}),
        skip_destroy: true,
      }),
      output('log_group_name', 'aws_cloudwatch_log_group.configured.name'),
      output('log_group_arn', 'aws_cloudwatch_log_group.configured.arn'),
    ], `# CloudWatch Logs group

Check whether the producer has already created a log group with this name. Import an existing group before managing it. Configure the producer with the output log group name and permissions to create streams and publish events. When using KMS, grant the regional Logs service principal access to the enabled symmetric key, scoped to this group.

${applyGuide}

Confirm retention and encryption in the group details. Emit a test event through the producer and verify it appears in the expected stream and can be read by an authorized reader. Check the producer IAM permissions and KMS policy if ingestion fails.

The deployment preserves the group on Terraform destroy. If the group leaves state, import it before managing it again. Export needed logs before reducing retention. Keep old KMS keys available for events previously encrypted with them.

https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html

This recipe explicitly creates the Standard class; the other log classes and delivery/subscription destinations are separate designs. Log-group class cannot be changed after creation. Retention0 means no expiry. Shortening retention can permanently remove existing events after service processing; skip_destroy keeps a group at Terraform removal but does not stop retention or authorized API deletion. Verify a tested export/restore and records disposition before reducing retention.

KMS ARN validation checks location and syntax only. Verify the enabled symmetric key, actual key policy and scoped regional Logs principal/encryption context before ingestion; preserve prior keys while their encrypted data must remain readable. Changing the key does not re-encrypt older events. The export does not inspect or change keys, producer permissions, streams or log data.

For applicable civilian/DoD/State workloads, review actual log content for classification/privacy/secrets, approved account/region/key/reader/export boundaries, monitoring ownership, retention/legal holds and authorization evidence. A log group or encryption selection does not grant an ATO or cryptographic validation. Review actual ingestion, storage, query, export, delivery and KMS usage/rates separately; inventory counts do not establish log volume or cost.
`, findings);
  },
};

