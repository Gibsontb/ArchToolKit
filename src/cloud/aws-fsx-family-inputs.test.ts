import{test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';
import{AWS_FSX_LUSTRE_SERVICE as lustre}from'./aws-fsx-lustre-service.ts';import{AWS_FSX_OPENZFS_SERVICE as openzfs}from'./aws-fsx-openzfs-service.ts';import{AWS_FSX_ONTAP_SERVICE as ontap}from'./aws-fsx-ontap-service.ts';
for(const blueprint of[lustre,openzfs,ontap])test(blueprint.id+' rejects corrupt saved fields before emitting a package',()=>{
 const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'application-storage',account:'123456789012',subnet:'subnet-00000001',subnets:'subnet-00000001,subnet-00000002',groups:'sg-00000001',clients:blueprint===ontap?'sg-00000001':'10.0.0.0/24',admins:'sg-00000002',client_cidrs:'10.0.0.0/24',routes:'rtb-00000001'};
 assert.deepEqual(blueprint.build(values).findings,[]);
 for(const[key,value]of Object.entries({name:['application-storage'],storage:true,retention:null,aws_region:'invalid',kms:'arn:aws:kms:us-east-1:123456789012:key/invalid'})){
  const result=blueprint.build({...values,[key]:value});assert.ok(result.findings.some(f=>f.path===key),key);assert.deepEqual(result.files,{},key);
 }
});
