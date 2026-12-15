import {iotGroupJobFiles,IOT_GROUP_JOB_INSPECT} from './aws-iot-group-job-files.ts';
import type {IotJobConfig} from './aws-iot-job-files.ts';

interface ContinuousGroupConfig extends IotJobConfig {group:{id:string;version:number};futureMembershipAcknowledged:true}

/** Isolated derivative: existing SNAPSHOT and JobTemplate bytes stay unchanged. */
export const IOT_CONTINUOUS_GROUP_JOB_INSPECT=IOT_GROUP_JOB_INSPECT
 .replace("'authorization','request','group'}","'authorization','request','group','futureMembershipAcknowledged'}")
 .replace("    r=config['request'];", "    require(config['futureMembershipAcknowledged'] is True,'Explicit future membership execution acknowledgment required')\n    r=config['request'];")
 .replace("r['targetSelection']=='SNAPSHOT','Only explicit snapshots supported'", "r['targetSelection']=='CONTINUOUS','Only continuous static-group jobs supported'")
 .replace("'membershipLocked':False,'readOnly':True", "'membershipLocked':False,'futurePopulationBounded':False,'futureConcurrencyBounded':False,'futureCostBounded':False,'targetSelection':'CONTINUOUS','readOnly':True");

export function iotContinuousGroupJobFiles(config:ContinuousGroupConfig):Record<string,string>{
 const files=iotGroupJobFiles(config);
 return {...files,'INSPECT.py':IOT_CONTINUOUS_GROUP_JOB_INSPECT,'SERVICE-SETUP.md':`# Continuous job for one existing static thing group

Account ${config.account}, region ${config.region}; owner reference ${config.authorization}. This exports one retained AWS::IoT::Job with CONTINUOUS selection. Executing an approved change set can immediately notify devices. Future additions to the group or its descendants can receive the job without another export or per-device approval. The explicit acknowledgment in IOT-GROUP-JOB-SETUP.json is required by both generation and the read-only inspector.

1. Review the exact inline document, signed artifact and effective permissions, device compatibility, retry idempotency, recovery, current AND future membership administration, receiving boundary, data handling/retention and charges. No secret or classified payloads belong in this export. These commercial recipe regions do not establish government suitability, cryptographic validation or authorization.
2. Run python INSPECT.py preflight in an approved boto3 environment. It validates before credentials, pins regional STS/IoT endpoints, verifies the caller account, exact static group ARN/name/ID/version, recursive current membership, thing identities, abort minimum and absent JobId. Dynamic groups are blocked. Enumeration is limited to 20 pages and 100 unique CURRENT things. This software observation limit does not cap the future job population, total executions, concurrency, duration or cost. Notification rate is not concurrency control. Group version does not lock membership; members may change without a version change. Preflight does not freeze the group, reserve JobId, prove effective device/artifact permissions or provide an atomic snapshot.
3. Independently approve and control future membership changes, including descendants. Review a CloudFormation change set and verify BoundaryMatches=true and intended account/region. The condition only suppresses a mismatched resource; it does not authenticate or authorize the caller. Only an authorized owner may execute the change set. No scheduling/end time is configured, so this mode must not be treated as a fixed-duration rollout.
4. Run python INSPECT.py status after owner-approved deployment. It verifies exact job identity, group target, CONTINUOUS selection and rollout/abort/retry/timeout settings, then reads bounded execution summaries. Current group observations are separate from job history. Membership changes and future runs are not predicted or certified. Status fails if current enumeration exceeds its software limit; that failure does not stop an already running job or prevent future executions. The deployed document, devices and actual artifact permissions remain independently unverified.
5. Establish owner monitoring, escalation and a separately authorized stop/cancel runbook before creation. This inspector never calls CreateJob, CancelJob, DeleteJob, UpdateThingGroup or sends device commands. Cancellation, abort thresholds, timeouts, stack rollback/deletion and group removal do not undo device effects. Use the independently tested previous signed artifact/device recovery process and reconcile every affected device. Removing a retained stack resource does not cancel its job.
6. Obtain actual Jobs, device-message, retry, artifact transfer/storage, logs and support rates in TCO. Future membership can increase spend beyond the current observation. Keep approved evidence under retention policy. Dynamic groups, scheduling, S3/presigned documents, package versions and automated device recovery remain separate unqualified variants. Use SNAPSHOT mode when future-membership execution is not intended.

Primary reference: https://docs.aws.amazon.com/iot/latest/apireference/API_CreateJob.html (targetSelection).
`};
}
