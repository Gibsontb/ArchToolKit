/** Native mock plans with synthetic metadata only; no FSx, AD or SMB calls. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_FSX_WINDOWS_SERVICE as blueprint}from'../src/cloud/aws-fsx-windows-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const inputs=[];for(const ad of ['MANAGED','SELF'])for(const deployment of ['MULTI_AZ_1','SINGLE_AZ_2'])for(const storage of ['SSD','HDD'])inputs.push({ad,deployment,storage,throughput:64});for(const throughput of [4608,6144,9216])inputs.push({ad:'MANAGED',deployment:'MULTI_AZ_1',storage:'SSD',throughput});
const cases=[];
for(const [index,input]of inputs.entries()){
 const key='arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32),subnets=['subnet-00000001',...(input.deployment==='MULTI_AZ_1'?['subnet-00000002']:[])],vpc='vpc-00000001';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'shares',subnet:subnets[0],standby:subnets[1]??'',groups:'sg-00000001',directory:'d-0123456789',domain:'corp.example.org',dns:'10.0.0.10',username:'fsxjoin',ou:'OU=FSx,DC=corp,DC=example,DC=org',admin_group:'FSxAdmins',capacity:input.storage==='HDD'?2000:1024,kms:key,...input});assert.deepEqual(r.findings,[]);
 const subnet=(i)=>({id:subnets[i],vpc_id:vpc,state:'available',map_public_ip_on_launch:false,ipv6_native:false,available_ip_address_count:2,outpost_arn:'',availability_zone:'us-east-1'+['a','b'][i]});
 cases.push({id:'variant-'+index,files:r.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_vpc" { defaults = { id = "${vpc}", state = "available", enable_dns_support = true, enable_dns_hostnames = true } }
 mock_data "aws_security_group" { defaults = { vpc_id = "${vpc}" } }
 mock_data "aws_availability_zones" { defaults = { names = ["us-east-1a","us-east-1b","us-east-1c"] } }
 mock_data "aws_directory_service_directory" { defaults = { type = "MicrosoftAD", vpc_settings = [{ vpc_id = "${vpc}" }] } }
 mock_data "aws_kms_key" { defaults = { arn = "${key}", enabled = true, key_state = "Enabled", key_manager = "CUSTOMER", key_spec = "SYMMETRIC_DEFAULT", key_usage = "ENCRYPT_DECRYPT" } }
 mock_resource "aws_fsx_windows_file_system" { defaults = { id = "fs-0123456789abcdef0", arn = "arn:aws:fsx:us-east-1:123456789012:file-system/fs-0123456789abcdef0", owner_id = "123456789012", dns_name = "amznfsx01.corp.example.org", remote_administration_endpoint = "amznfsx01.corp.example.org" } }
}
${input.ad==='SELF'?'variables { fsx_ad_password = "synthetic-only-not-a-credential" }':''}
${subnets.map((id,i)=>`override_data {
 target = data.aws_subnet.selected["${id}"]
 values = ${hcl(subnet(i))}
}`).join('\n')}
run "selected_storage_topology" {
 command = plan
 assert {
  condition = aws_fsx_windows_file_system.configured.deployment_type == "${input.deployment}" && aws_fsx_windows_file_system.configured.storage_type == "${input.storage}" && aws_fsx_windows_file_system.configured.throughput_capacity == ${input.throughput} && aws_fsx_windows_file_system.configured.skip_final_backup == false && output.smb_administration.owner == "123456789012" && output.smb_administration.id == "fs-0123456789abcdef0"
  error_message = "Selected topology/storage/protected recovery or admin identity changed."
 }
}
run "public_subnet" {
 command = plan
 override_data {
  target = data.aws_subnet.selected["${subnets[0]}"]
  values = ${hcl({...subnet(0),map_public_ip_on_launch:true})}
 }
 expect_failures = [aws_fsx_windows_file_system.configured]
}
run "disabled_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.storage
  values = { arn = "${key}", enabled = false, key_state = "Disabled", key_manager = "CUSTOMER", key_spec = "SYMMETRIC_DEFAULT", key_usage = "ENCRYPT_DECRYPT" }
 }
 expect_failures = [aws_fsx_windows_file_system.configured]
}
`});
}
runMockServicePlans('fsx-windows',cases);
