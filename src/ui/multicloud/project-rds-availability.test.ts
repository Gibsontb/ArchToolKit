import{test}from'node:test';import assert from'node:assert/strict';
import{awsNewManagedRdsEnvironmentTargets}from'./project-execution-targets.ts';
test('RDS availability metadata requires a unique actual resource and literal availability flag',()=>{
 const db=[{id:'d:reviewed',name:'reviewed',ha:'pg-streaming'}],roots=[{platform:'aws',env:'prod',dir:'apps/aws/prod'}],text='resource "aws_db_instance" "reviewed" {\n multi_az = true\n}\n',file='apps/aws/prod/database.tf';
 const target=awsNewManagedRdsEnvironmentTargets(db,roots,{[file]:text})[0]!;assert.equal(target.id,'d:reviewed');assert.equal(target.multiAz,true);assert.equal(target.managedAvailability,'RDS_MULTI_AZ_STANDBY');
 for(const bad of ['',text+text,text.replace('true','var.unknown'),text.replace('multi_az','replicate_source_db')])assert.throws(()=>awsNewManagedRdsEnvironmentTargets(db,roots,{[file]:bad}),/missing, ambiguous or not source-free/);
});
