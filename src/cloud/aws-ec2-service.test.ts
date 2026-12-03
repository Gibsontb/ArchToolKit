import {test} from 'node:test';import assert from 'node:assert/strict';import {addServicesFor} from './add-service-catalog.ts';import {defaultValues} from '../kit/blueprint.ts';
const form=()=>{const row=addServicesFor('aws').find(row=>row.id==='amazon-elastic-compute-cloud');assert.ok(row);const build=row.terraform[0];assert.ok(build);return build;};
const valid=()=>({...defaultValues(form()),aws_region:'us-gov-west-1',subnet_id:'subnet-1234abcd',instance_name:'server-01'});
test('EC2 service form is distinct, requires network and resolves its AMI in the selected region',()=>{
 const build=form();assert.equal(build.id,'aws_service_ec2');assert.ok((build.build(defaultValues(build),'server').findings??[]).some(f=>f.severity==='error'));
 const result=build.build(valid(),'server');assert.equal((result.findings??[]).filter(f=>f.severity==='error').length,0);
 assert.ok(result.files['providers.tf']!.includes('us-gov-west-1'));assert.ok(result.files['main.tf']!.includes('data.aws_ssm_parameter.image.value'));assert.ok(!result.files['main.tf']!.includes('resolve:ssm:'));assert.ok(!result.files['main.tf']!.includes('var.vpc_id'));assert.ok(result.files['main.tf']!.includes('http_tokens = "required"'));assert.ok(!result.files['main.tf']!.includes('  ingress {'));
});
test('EC2 Windows setup configures RDP and root disk; existing SG path omits new rules',()=>{
 const values={...valid(),image_source:'windows2022',admin_access:'rdp',admin_cidrs:'10.20.0.0/16'};const result=form().build(values,'server');assert.ok(result.files['main.tf']!.includes('from_port = 3389'));assert.ok(result.files['main.tf']!.includes('Windows_Server-2022-English-Full-Base'));assert.ok((form().build({...values,root_gib:8},'server').findings??[]).some(f=>f.severity==='error'));
 const existing=form().build({...values,security_mode:'existing',security_group_ids:'sg-1234abcd'},'server');assert.equal((existing.findings??[]).filter(f=>f.severity==='error').length,0);assert.ok(!existing.files['main.tf']!.includes('resource "aws_security_group"'));assert.ok(existing.files['main.tf']!.includes('["sg-1234abcd"]'));
});

test('EC2 custom guest CPU values are checked against regional instance type capabilities and defaults ignore stale fields',()=>{
 const build=form()!;
 for(const threads of ['1','2'])for(const cores of [1,2,4,8,1024]){
  const result=build.build({...valid(),instance_type:'r7i.4xlarge',cpu_mode:'custom',cpu_cores:cores,cpu_threads:threads},'server');assert.equal((result.findings??[]).length,0);
  assert.match(result.files['main.tf']!,/data "aws_ec2_instance_type" "cpu"/);assert.ok(result.files['main.tf']!.includes('core_count = '+cores));assert.ok(result.files['main.tf']!.includes('threads_per_core = '+threads));assert.match(result.files['main.tf']!,/contains\(data\.aws_ec2_instance_type\.cpu\.valid_cores/);assert.match(result.files['main.tf']!,/valid_threads_per_core/);assert.ok(result.files['outputs.tf']!.includes('value = '+(cores*Number(threads))));
 }
 const normal=build.build({...valid(),cpu_mode:'default',cpu_cores:NaN,cpu_threads:'bad'},'server');assert.equal((normal.findings??[]).length,0);assert.doesNotMatch(normal.files['main.tf']!,/cpu_options/);assert.match(normal.files['main.tf']!,/supported_architectures/);assert.doesNotMatch(normal.files['outputs.tf']!,/configured_active_vcpus/);
 for(const bad of [{cpu_mode:'unknown'},{cpu_cores:''},{cpu_cores:true},{cpu_cores:0},{cpu_cores:-1},{cpu_cores:1.5},{cpu_cores:1025},{cpu_threads:'0'},{cpu_threads:'4'}]){
  const result=build.build({...valid(),cpu_mode:'custom',cpu_cores:4,cpu_threads:'2',...bad},'server');assert.ok((result.findings??[]).some(f=>f.code.startsWith('aws.ec2.cpu-')),JSON.stringify(bad));assert.deepEqual(result.files,{});
 }
});
test('EC2 rejects malformed baseline selections and correctly preserves saved booleans',()=>{
 for(const extra of [{public_ip:'invalid'},{protect:'invalid'},{delete_root:1},{root_gib:true},{root_gib:null},{root_type:'invalid'},{security_mode:'invalid'},{admin_access:'invalid'},{architecture:'invalid'},{kms_key:'arn:aws:kms:us-gov-west-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},{subnet_id:'invalid'}]){const result=form().build({...valid(),...extra} as ReturnType<typeof valid>,'server');assert.ok(result.findings?.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});}
 const result=form().build({...valid(),public_ip:true,protect:false,delete_root:true,kms_key:' alias/application-root ',key_name:'${literal}'},'server');assert.equal(result.findings?.length,0);const code=result.files['main.tf']!;for(const text of ['associate_public_ip_address = true','disable_api_termination = false','delete_on_termination = true','kms_key_id = "alias/application-root"','key_name = "$${literal}"'])assert.ok(code.includes(text),text);
});
test('EC2 existing groups are deduplicated and checked against the selected subnet VPC',()=>{
 const result=form().build({...valid(),security_mode:'existing',security_group_ids:'sg-1234abcd, sg-1234abcd',admin_access:'ignored',admin_cidrs:'ignored',image_source:'custom',ami_id:'ami-1234abcd',architecture:'ignored'},'server');assert.equal(result.findings?.length,0);assert.match(result.files['main.tf']!,/data "aws_security_group" "selected"/);assert.match(result.files['main.tf']!,/group.vpc_id == data.aws_subnet.selected.vpc_id/);assert.match(result.files['main.tf']!,/vpc_security_group_ids = \["sg-1234abcd"\]/);assert.ok(!result.files['main.tf']!.includes('resource "aws_security_group"'));
});
