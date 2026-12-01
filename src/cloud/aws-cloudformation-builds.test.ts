import {test} from 'node:test';import assert from 'node:assert/strict';import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';import {cfnTypes} from '../editor/cloudformation-schema.ts';import {addServicesFor} from './add-service-catalog.ts';
test('every known AWS native service type opens its real writable schema',async()=>{
 const types=new Set(addServicesFor('aws').flatMap(row=>row.native));let loaded=0;
 for(const type of types){const build=awsCloudFormationBuild(type);if(!build)continue;await build.load?.();assert.ok(Array.isArray(build.inputs),type);assert.ok(build.inputs.every(input=>input.id),type);loaded++;}
 assert.ok(loaded>100);
});
test('CloudFormation required, nested and typed properties block invalid generation',async()=>{
 const build=awsCloudFormationBuild('AWS::SQS::Queue')!;await build.load?.();
 const valid=build.build({QueueName:'test-queue',FifoQueue:'false'},'test');assert.equal((valid.findings??[]).filter(f=>f.severity==='error').length,0);assert.equal(JSON.parse(valid.files['template.json']!).Resources.Service.Properties.FifoQueue,false);
 const invalid=build.build({VisibilityTimeout:'not-a-number'},'test');assert.ok(invalid.findings?.some(f=>f.severity==='error'));
 const nested=awsCloudFormationBuild('AWS::EC2::Instance')!;await nested.load?.();assert.ok(nested.build({NetworkInterfaces:'[{"DeviceIndex":0,"UnknownField":true}]'},'test').findings?.some(f=>f.severity==='error'));
 assert.equal(awsCloudFormationBuild('AWS::NotReal::Nope'),undefined);
});
test('IVS real-time native forms generate their selected stage resource without channel substitution',async()=>{
 const row=addServicesFor('aws').find(service=>service.id==='amazon-interactive-video-service-realtime')!;
 for(const type of row.native){
  const build=awsCloudFormationBuild(type)!;await build.load!();
  const values=type==='AWS::IVS::StorageConfiguration'?{S3:JSON.stringify({BucketName:'approved-recording-bucket'})}:type==='AWS::IVS::PublicKey'?{PublicKeyMaterial:'-----BEGIN PUBLIC KEY-----\nQUJD\n-----END PUBLIC KEY-----\n'}:type==='AWS::IVS::IngestConfiguration'?{IngestProtocol:'RTMPS',InsecureIngest:'false'}:{Name:'reviewed-stage'};
  const result=build.build(values,'test');assert.equal((result.findings??[]).filter(f=>f.severity==='error').length,0,type);
  const resource=JSON.parse(result.files['template.json']!).Resources.Service;assert.equal(resource.Type,type);assert.equal(resource.DeletionPolicy,'Retain');
 }
 const storage=awsCloudFormationBuild('AWS::IVS::StorageConfiguration')!;assert.ok(storage.build({},'test').findings?.some(f=>f.severity==='error'));
});
test('ARC routing-control native cluster uses actual schema and omits read-only outputs',async()=>{
 const row=addServicesFor('aws').find(service=>service.id==='aws-route53-recovery-control-config')!;
 assert.deepEqual([...row.native].sort(),['Cluster','ControlPanel','RoutingControl','SafetyRule'].map(type=>'AWS::Route53RecoveryControl::'+type).sort());
 const b=awsCloudFormationBuild('AWS::Route53RecoveryControl::Cluster')!;await b.load?.();
 assert.ok(!b.inputs.some(input=>['ClusterArn','ClusterEndpoints','Status'].includes(input.id)));
 assert.ok(b.build({},'test').findings?.some(f=>f.severity==='error'));
 const result=b.build({Name:'reviewed-recovery-cluster'},'test');assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['template.json']!).Resources.Service.Type,'AWS::Route53RecoveryControl::Cluster');
});
