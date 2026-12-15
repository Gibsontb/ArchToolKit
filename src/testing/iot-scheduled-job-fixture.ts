import {IOT_GROUP_JOB_FIXTURE} from './iot-group-job-fixture.ts';
export function iotScheduledJobFixture(group=true,now=Date.now()){
 const utc=(hours:number)=>new Date(Math.ceil((now+hours*3600000)/60000)*60000).toISOString().replace('.000Z','Z');
 return{...IOT_GROUP_JOB_FIXTURE,iot_job_setup:group?'SCHEDULED_STATIC_GROUP':'SCHEDULED_SNAPSHOT_THINGS',iot_job_targets:JSON.stringify(['arn:aws:iot:us-east-1:123456789012:thing/A','arn:aws:iot:us-east-1:123456789012:thing/B']),iot_job_start_utc:utc(48),iot_job_end_utc:utc(50),iot_job_end_behavior:'STOP_ROLLOUT',iot_job_schedule_reviewed:'true'};
}
