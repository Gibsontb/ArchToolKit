import assert from 'node:assert/strict';
import {addServicesFor} from '../src/cloud/add-service-catalog.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const blueprint=addServicesFor('aws').find(row=>row.id==='amazon-elastic-compute-cloud').terraform[0];
const result=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',instance_name:'image-check',instance_type:'r7i.4xlarge',subnet_id:'subnet-0123456789abcdef0',image_source:'custom',ami_id:'ami-0123456789abcdef0',cpu_mode:'custom',cpu_cores:4,cpu_threads:'2'},'image-check');
assert.deepEqual(result.findings,[]);
const negative=[['wrong_architecture','architecture','arm64'],['instance_store_root','root_device_type','instance-store'],['wrong_virtualization','virtualization_type','paravirtual'],['unavailable_image','state','pending']];
runMockServicePlans('ec2-image',[{id:'custom_image_cpu',files:result.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_subnet" { defaults = { vpc_id = "vpc-0123456789abcdef0" } }
 mock_data "aws_ami" {
  defaults = { architecture = "x86_64", root_device_type = "ebs", virtualization_type = "hvm", state = "available" }
 }
 mock_data "aws_ec2_instance_type" {
  defaults = { supported_architectures = ["x86_64"], supported_root_device_types = ["ebs"], supported_virtualization_types = ["hvm"], valid_cores = [4], valid_threads_per_core = [1,2] }
 }
}
run "compatible_image_and_cpu" {
 command = plan
 assert {
  condition = aws_instance.server.ami == "ami-0123456789abcdef0" && aws_instance.server.cpu_options[0].core_count == 4
  error_message = "Exact image and guest CPU settings must be retained."
 }
}
${negative.map(([name,key,value])=>`run "${name}" {
 command = plan
 override_data {
  target = data.aws_ami.selected
  values = { architecture = "${key==='architecture'?value:'x86_64'}", root_device_type = "${key==='root_device_type'?value:'ebs'}", virtualization_type = "${key==='virtualization_type'?value:'hvm'}", state = "${key==='state'?value:'available'}" }
 }
 expect_failures = [aws_instance.server]
}`).join('\n')}
run "unsupported_guest_cpu" {
 command = plan
 override_data {
  target = data.aws_ec2_instance_type.cpu
  values = { supported_architectures = ["x86_64"], supported_root_device_types = ["ebs"], supported_virtualization_types = ["hvm"], valid_cores = [2], valid_threads_per_core = [1,2] }
 }
 expect_failures = [aws_instance.server]
}
`}]);
