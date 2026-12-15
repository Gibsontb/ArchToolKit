import {test} from 'node:test';
import assert from 'node:assert/strict';
import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';
import {IOT_TEMPLATE_FIXTURE} from '../testing/iot-job-template-fixture.ts';
import {servicePlacementAccount} from './service-placement-account.ts';
import {servicePlacementRegion} from './service-placement-region.ts';

test('reusable inline template preserves controls without creating Jobs or device targets',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::JobTemplate')!;await b.load?.();const result=b.build(IOT_TEMPLATE_FIXTURE,'reusable');assert.deepEqual(result.findings,[]);
 const t=JSON.parse(result.files['template.json']!),r=t.Resources.Service;assert.equal(r.Type,'AWS::IoT::JobTemplate');assert.equal(r.DeletionPolicy,'Retain');assert.equal(r.UpdateReplacePolicy,'Retain');assert.equal(r.Condition,'ApprovedBoundary');assert.equal(r.Properties.JobTemplateId,IOT_TEMPLATE_FIXTURE.iot_job_id);assert.equal(r.Properties.AbortConfig.CriteriaList[0].MinNumberOfExecutedThings,5);assert.ok(!Object.hasOwn(r.Properties,'Targets'));assert.ok(!Object.hasOwn(r.Properties,'TargetSelection'));assert.equal(Object.keys(t.Resources).length,1);
 const c=JSON.parse(result.files['IOT-JOB-TEMPLATE-SETUP.json']!);assert.equal(c.request.jobTemplateId,IOT_TEMPLATE_FIXTURE.iot_job_id);assert.equal(c.request.document,IOT_TEMPLATE_FIXTURE.iot_job_document);assert.ok(!Object.hasOwn(c.request,'targets'));assert.match(result.files['INSPECT.py']!,/describe_job_template/);assert.doesNotMatch(result.files['INSPECT.py']!,/\.create_job|\.delete_job|\.cancel_job|\.update_job/);
 assert.equal(servicePlacementAccount('aws',IOT_TEMPLATE_FIXTURE,'owner-review',b.id).account,IOT_TEMPLATE_FIXTURE.iot_job_account);assert.equal(servicePlacementAccount('aws',IOT_TEMPLATE_FIXTURE,'999999999999',b.id).conflict,true);assert.equal(servicePlacementRegion('aws',IOT_TEMPLATE_FIXTURE,'us-west-2',b.id,b.inputs.map(i=>i.id)),'us-east-1');
});
test('template bounds fail before any files and raw resource ignores stale guided placement',async()=>{
 const b=awsCloudFormationBuild('AWS::IoT::JobTemplate')!;await b.load?.();
 for(const patch of [{iot_job_setup:'SNAPSHOT_THINGS'},{iot_job_description:''},{iot_job_description:'x\u200b'},{iot_job_description:'a'.repeat(2029)},{iot_job_document:'{"x":1,"x":2}'},{iot_job_document:'{"x":NaN}'},{iot_job_document:'{"x":"${substitute}"}'},{iot_job_document:JSON.stringify({x:'é'.repeat(20000)})},{iot_job_abort_min:'101'},{iot_job_retries:'11'},{iot_job_rate:''},{iot_job_timeout:'0'},{iot_job_abort_percent:'0'},{iot_job_approved:'false'},{aws_region:'us-gov-west-1'}]){const r=b.build({...IOT_TEMPLATE_FIXTURE,...patch},'bad');assert.deepEqual(r.files,{},JSON.stringify(patch));assert.ok(r.findings?.some(f=>f.severity==='error'));}
 const raw={...IOT_TEMPLATE_FIXTURE,iot_job_setup:'RAW',JobTemplateId:'RawTemplate',Description:'Raw only',Document:'{}'};const r=b.build(raw,'raw');assert.deepEqual(r.findings,[]);assert.deepEqual(Object.keys(r.files),['template.json']);assert.equal(servicePlacementRegion('aws',raw,'us-west-2',b.id),'us-west-2');assert.equal(servicePlacementAccount('aws',raw,'owner-review',b.id).account,'owner-review');
});
