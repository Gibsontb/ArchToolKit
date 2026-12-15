import {test} from 'node:test';import assert from 'node:assert/strict';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';
import {IOT_CONTINUOUS_GROUP_JOB_FIXTURE as fixture} from '../testing/iot-continuous-group-job-fixture.ts';
import {servicePlacementAccount} from './service-placement-account.ts';import {servicePlacementRegion} from './service-placement-region.ts';
test('continuous static group requires explicit future-membership acknowledgment and emits correct selection',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::Job')!;await b.load?.();
 for(const acknowledgment of [undefined,'false',true,'TRUE']){const r=b.build({...fixture,iot_job_future_membership:acknowledgment},'bad');assert.deepEqual(r.files,{});assert.ok(r.findings?.some(f=>f.severity==='error'));}
 const r=b.build(fixture,'continuous');assert.deepEqual(r.findings,[]);const template=JSON.parse(r.files['template.json']!),config=JSON.parse(r.files['IOT-GROUP-JOB-SETUP.json']!);
 assert.equal(template.Resources.Service.Properties.TargetSelection,'CONTINUOUS');assert.equal(config.request.targetSelection,'CONTINUOUS');assert.equal(config.futureMembershipAcknowledged,true);
 assert.match(r.files['INSPECT.py']!,/futureMembershipAcknowledged.*is True/);assert.match(r.files['INSPECT.py']!,/targetSelection.*CONTINUOUS/);assert.match(r.files['INSPECT.py']!,/futurePopulationBounded.*False/);assert.doesNotMatch(r.files['INSPECT.py']!,/\.create_job\(|\.cancel_job\(|\.update_thing/);
 assert.equal(servicePlacementAccount('aws',fixture,'owner',b.id).account,fixture.iot_job_account);assert.equal(servicePlacementRegion('aws',fixture,'us-west-2',b.id),'us-east-1');
});
