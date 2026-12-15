import {test} from 'node:test';import assert from 'node:assert/strict';
import {iotJobSchedule} from './aws-iot-job-schedule.ts';import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';import {iotScheduledJobFixture} from '../testing/iot-scheduled-job-fixture.ts';
const now=Date.parse('2027-01-01T00:00:00Z');
test('scheduled snapshot UTC timing and explicit end/review are bounded without local-time inference',()=>{
 const f=iotScheduledJobFixture(true,now);assert.equal(iotJobSchedule(f,now).startTime,'2027-01-03T00:00:00Z');
 for(const patch of [{iot_job_start_utc:'2027-02-30T00:00:00Z'},{iot_job_start_utc:'2027-01-03T00:00:00+00:00'},{iot_job_start_utc:'2027-01-01T00:29:00Z'},{iot_job_start_utc:'2028-01-02T00:00:00Z'},{iot_job_end_utc:'2027-01-03T00:29:00Z'},{iot_job_end_utc:'2030-01-01T00:00:00Z'},{iot_job_end_behavior:''},{iot_job_end_behavior:'BAD'},{iot_job_schedule_reviewed:'false'}])assert.throws(()=>iotJobSchedule({...f,...patch},now));
 for(const endBehavior of ['STOP_ROLLOUT','CANCEL','FORCE_CANCEL'])assert.equal(iotJobSchedule({...f,iot_job_end_behavior:endBehavior},now).endBehavior,endBehavior);
});
test('unfinished scheduling is not exposed or accepted by the qualified Job builder',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::Job')!;await b.load?.();
 assert.ok(!b.inputs.find(i=>i.id==='iot_job_setup')?.options?.some(o=>o.value.startsWith('SCHEDULED_')));
 for(const group of [false,true]){const r=b.build(iotScheduledJobFixture(group),'scheduled');assert.deepEqual(r.files,{});assert.ok(r.findings?.some(f=>f.severity==='error'));}
});
