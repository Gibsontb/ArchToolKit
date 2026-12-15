import type {BlueprintValues} from '../kit/blueprint.ts';

// STAGED ONLY: deliberately not registered in the user-facing Job builder.
// Python/SDK/GUI qualification is unfinished; resume after the core release.

export interface IotJobSchedule{startTime:string;endTime:string;endBehavior:'STOP_ROLLOUT'|'CANCEL'|'FORCE_CANCEL'}
const day=86400000;
/** Deliberately conservative 365/730-day software horizons within AWS's one/two-year bounds. */
export function iotJobSchedule(values:BlueprintValues,now=Date.now()):IotJobSchedule{
 const parse=(key:string)=>{const value=values[key];if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00Z$/.test(value))throw Error('Use exact UTC YYYY-MM-DDTHH:mm:00Z for scheduled times.');const date=Date.parse(value);if(!Number.isFinite(date)||new Date(date).toISOString().replace('.000Z','Z')!==value)throw Error('Use a valid calendar date and UTC minute.');return date;};
 const start=parse('iot_job_start_utc'),end=parse('iot_job_end_utc'),behavior=values.iot_job_end_behavior;
 if(start<now+1800000||start>now+365*day||end<start+1800000||end>now+730*day)throw Error('Start must be at least 30 minutes ahead and within 365 days; end must be at least 30 minutes after start and within 730 days from now.');
 if(!['STOP_ROLLOUT','CANCEL','FORCE_CANCEL'].includes(String(behavior)))throw Error('Explicitly select the scheduled end behavior.');
 if(values.iot_job_schedule_reviewed!=='true')throw Error('Review exact UTC timing, end behavior, recovery and charges before scheduled export.');
 return{startTime:String(values.iot_job_start_utc),endTime:String(values.iot_job_end_utc),endBehavior:behavior as IotJobSchedule['endBehavior']};
}

const schedulePython=String.raw`
import datetime
def validate_schedule(value,future=False,now=None):
    require(type(value) is dict and set(value)=={'startTime','endTime','endBehavior'},'Unexpected schedule fields')
    def timestamp(v):
        require(type(v) is str and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:00Z',v),'Use canonical minute UTC schedule')
        return datetime.datetime.strptime(v,'%Y-%m-%dT%H:%M:00Z').replace(tzinfo=datetime.timezone.utc)
    start,end=timestamp(value['startTime']),timestamp(value['endTime'])
    require(value['endBehavior'] in ('STOP_ROLLOUT','CANCEL','FORCE_CANCEL') and datetime.timedelta(minutes=30)<=end-start<=datetime.timedelta(days=730),'Invalid duration or end behavior')
    if future:
        now=now or datetime.datetime.now(datetime.timezone.utc)
        require(now+datetime.timedelta(minutes=30)<=start<=now+datetime.timedelta(days=365) and end<=now+datetime.timedelta(days=730),'Schedule expired or outside future bounds; regenerate and review')

`;

/** Scheduled-only derivative, preserving all unscheduled program/config bytes. */
export function iotScheduledJobFiles(original:Record<string,string>,group:boolean):Record<string,string>{
 const configFile=group?'IOT-GROUP-JOB-SETUP.json':'IOT-JOB-SETUP.json',config=JSON.parse(original[configFile]!);
 config.scheduleReviewed=true;
 let program=original['INSPECT.py']!;
 program=program.replace('def validate(config):',schedulePython+'def validate(config):')
  .replace("set(config)=={'version','account','region','authorization','request'","set(config)=={'version','account','region','authorization','scheduleReviewed','request'")
  .replace("'jobExecutionsRetryConfig','timeoutConfig'},'Unexpected request fields')","'jobExecutionsRetryConfig','timeoutConfig','schedulingConfig'},'Unexpected request fields')")
  .replace('    return config',"    require(config['scheduleReviewed'] is True,'Schedule owner review required')\n    validate_schedule(config['request']['schedulingConfig'])\n    return config")
  .replace("c=validate(config);require(mode in ('preflight','status'),'Use preflight or status')","c=validate(config);require(mode in ('preflight','status'),'Use preflight or status')\n    if mode=='preflight':validate_schedule(c['request']['schedulingConfig'],True)")
  .replace('    counts=Counter()',"    require(job.get('schedulingConfig')==r['schedulingConfig'],'Schedule configuration drift')\n    counts=Counter()");
 const guide=original['SERVICE-SETUP.md']!.replace(/can immediately notify devices and trigger their (?:job )?agents/g,'schedules notifications and device-agent execution for the selected future UTC start').replace('No scheduled start is configured; it may begin immediately.','The exact future start, end and end behavior below are configured; recheck timing before creation.').replace('scheduling,','recurring maintenance windows,');
 return{...original,[configFile]:JSON.stringify(config,null,2)+'\n','INSPECT.py':program,'SERVICE-SETUP.md':guide+`

## One UTC scheduled SNAPSHOT rollout

The schedulingConfig records exact canonical UTC minute timestamps and an explicit end behavior. Start is locally restricted to at least 30 minutes ahead and at most 365 days; end must be at least 30 minutes later and within 730 days of generation/preflight. These conservative software bounds sit within the published AWS one/two-year limits. The host clock must be accurate. Leave a practical margin for review and change-set execution; the vendor checks timing again at creation. Generate and review a new package if preflight expires. No service clock or successful scheduling is independently verified here.

STOP_ROLLOUT stops new rollout but lets queued/in-progress executions finish. CANCEL additionally cancels queued executions; in-progress work can finish. FORCE_CANCEL also cancels in-progress executions at the service level. None reverses device commands or restores firmware. Review the selected behavior and independently tested recovery with the owner. The acknowledgment is a declaration, not authorization.

Run the read-only preflight immediately before an owner-approved change set. Future timing is checked before credentials. Status deliberately permits elapsed times, verifies the exact deployed schedulingConfig, and reads existing metadata; a past start is normal after launch. A scheduled job can notify devices automatically at start time after deployment; the inspector never creates/cancels it. Group membership is still a point-in-time observation, not an atomic future snapshot. No recurring maintenance window, dynamic group, continuous schedule, S3 document or package-version workflow is introduced. Existing scope, limits and recovery caveats above remain in effect.

References: https://docs.aws.amazon.com/iot/latest/apireference/API_SchedulingConfig.html and https://docs.aws.amazon.com/iot/latest/developerguide/jobs-configurations-details.html .
`};
}
