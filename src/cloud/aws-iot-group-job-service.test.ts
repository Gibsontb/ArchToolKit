import {test} from 'node:test';import assert from 'node:assert/strict';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';
import {IOT_GROUP_JOB_FIXTURE as f} from '../testing/iot-group-job-fixture.ts';
import {servicePlacementAccount} from './service-placement-account.ts';import{servicePlacementRegion}from'./service-placement-region.ts';
test('guided static group emits retained SNAPSHOT Job and bounded readonly observer, preserving exact owner/region',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::Job')!;await b.load?.();const r=b.build(f,'group');assert.deepEqual(r.findings,[]);const t=JSON.parse(r.files['template.json']!),p=t.Resources.Service.Properties;assert.deepEqual(p.Targets,[f.iot_job_group]);assert.equal(p.TargetSelection,'SNAPSHOT');assert.equal(p.AbortConfig.CriteriaList[0].MinNumberOfExecutedThings,2);assert.equal(t.Resources.Service.DeletionPolicy,'Retain');const c=JSON.parse(r.files['IOT-GROUP-JOB-SETUP.json']!);assert.deepEqual(c.group,{id:f.iot_job_group_id,version:1});assert.match(r.files['INSPECT.py']!,/recursive.*True/);assert.doesNotMatch(r.files['INSPECT.py']!,/\.create_job\(|\.cancel_job\(|\.update_thing/);
 assert.equal(servicePlacementAccount('aws',f,'owner-ref',b.id).account,f.iot_job_account);assert.equal(servicePlacementAccount('aws',f,'999999999999',b.id).conflict,true);assert.equal(servicePlacementRegion('aws',f,'us-west-2',b.id),'us-east-1');
});
test('group target metadata and common document/control bounds fail before export',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::Job')!;await b.load?.();for(const patch of [{iot_job_group:'arn:aws:iot:us-east-1:999999999999:thinggroup/G'},{iot_job_group:'arn:aws:iot:us-east-1:123456789012:thing/A'},{iot_job_group:'arn:aws:iot:us-west-2:123456789012:thinggroup/G'},{iot_job_group_id:''},{iot_job_group_id:'bad/id'},{iot_job_group_version:'0'},{iot_job_group_version:true},{iot_job_group_version:'9007199254740992'},{iot_job_document:'[]'},{iot_job_approved:'false'},{iot_job_abort_min:'101'}]){const r=b.build({...f,...patch},'bad');assert.deepEqual(r.files,{},JSON.stringify(patch));assert.ok(r.findings?.some(x=>x.severity==='error'));}
});
