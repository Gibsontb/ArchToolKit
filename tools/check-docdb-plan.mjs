/** Private cluster native mock plans. No actual database, secret or network calls. */
import assert from'node:assert/strict';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DOCDB_SERVICE as blueprint}from'../src/cloud/aws-docdb-service.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const cases=[];let index=0;
for(const version of ['4.0.0','5.0.0','8.0.0'])for(const nodes of [1,2,3]){
 const region=['us-east-1','eu-west-1','us-gov-west-1'][index++%3],partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',key='arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32),custom=nodes!==1,storage=nodes===2?'iopt1':'standard',audit=['ddl','ddl,dml_write','all'][nodes-1],subnets=Array.from({length:Math.max(2,nodes)},(_,i)=>'subnet-'+(i+1).toString(16).padStart(17,'0')),group='sg-0123456789abcdef0';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application-documents',version,nodes,subnets:subnets.join(','),clients:group,storage,audit,kms:custom?key:''});assert.deepEqual(r.findings,[]);
 const vpc='vpc-0123456789abcdef0',subnet=(id,i)=>({id,vpc_id:vpc,state:'available',map_public_ip_on_launch:false,ipv6_native:false,available_ip_address_count:2,outpost_arn:'',availability_zone:region+String.fromCharCode(97+i)}),kms={arn:key,enabled:true,key_state:'Enabled',key_manager:'CUSTOMER',key_spec:'SYMMETRIC_DEFAULT',key_usage:'ENCRYPT_DECRYPT'};
 cases.push({id:version.replaceAll('.','-')+'-'+nodes,files:r.files,tests:`mock_provider "aws" {
 override_during = plan
 mock_data "aws_docdb_engine_version" { defaults = { version = "${version}", parameter_group_family = "docdb${version.slice(0,3)}" } }
 mock_data "aws_docdb_orderable_db_instance" { defaults = { instance_class = "db.r6g.large", availability_zones = ["${region}a","${region}b","${region}c"] } }
 mock_data "aws_vpc" { defaults = { id = "${vpc}", state = "available", enable_dns_support = true, enable_dns_hostnames = true } }
 mock_data "aws_security_group" { defaults = { vpc_id = "${vpc}" } }
 mock_data "aws_kms_key" { defaults = ${hcl(kms)} }
 mock_resource "aws_docdb_cluster" { defaults = { id = "application-documents", endpoint = "synthetic.docdb.amazonaws.com", reader_endpoint = "synthetic-reader.docdb.amazonaws.com", master_user_secret = [{ secret_arn = "arn:${partition}:secretsmanager:${region}:123456789012:secret:synthetic-admin-Ab1234", secret_status = "active", kms_key_id = "${key}" }] } }
 mock_resource "aws_docdb_cluster_instance" { defaults = { publicly_accessible = false } }
}
${subnets.map((id,i)=>`override_data {
 target = data.aws_subnet.selected[${JSON.stringify(id)}]
 values = ${hcl(subnet(id,i))}
}`).join('\n')}
run "private_managed_cluster" {
 command = plan
 assert {
  condition = aws_docdb_cluster.configured.manage_master_user_password && aws_docdb_cluster.configured.storage_encrypted && aws_docdb_cluster.configured.deletion_protection && aws_docdb_cluster.configured.skip_final_snapshot == false && aws_docdb_cluster.configured.storage_type == "${storage}" && length(aws_docdb_cluster_instance.configured) == ${nodes} && alltrue([for instance in aws_docdb_cluster_instance.configured : instance.publicly_accessible == false])
  error_message = "Private managed credentials, encryption, storage or protected recovery changed."
 }
 assert {
  condition = length(distinct([for instance in aws_docdb_cluster_instance.configured : instance.availability_zone])) == ${nodes} && aws_cloudwatch_log_group.audit.skip_destroy
  error_message = "Require distinct selected AZs and retained audit logs."
 }
}
run "public_subnet" {
 command = plan
 override_data {
  target = data.aws_subnet.selected[${JSON.stringify(subnets[0])}]
  values = ${hcl({...subnet(subnets[0],0),map_public_ip_on_launch:true})}
 }
 expect_failures = [aws_docdb_subnet_group.configured]
}
run "insufficient_spare_ips" {
 command = plan
 override_data {
  target = data.aws_subnet.selected[${JSON.stringify(subnets[0])}]
  values = ${hcl({...subnet(subnets[0],0),available_ip_address_count:1})}
 }
 expect_failures = [aws_docdb_subnet_group.configured]
}
run "dns_disabled" {
 command = plan
 override_data {
  target = data.aws_vpc.selected
  values = { id = "${vpc}", state = "available", enable_dns_support = false, enable_dns_hostnames = true }
 }
 expect_failures = [aws_docdb_subnet_group.configured]
}
run "public_instance_metadata" {
 command = plan
 override_resource {
  target = aws_docdb_cluster_instance.configured[0]
  override_during = plan
  values = { publicly_accessible = true }
 }
 expect_failures = [aws_docdb_cluster_instance.configured[0]]
}
${custom?`run "disabled_customer_key" {
 command = plan
 override_data {
  target = data.aws_kms_key.storage
  values = ${hcl({...kms,enabled:false,key_state:'Disabled'})}
 }
 expect_failures = [aws_docdb_cluster.configured]
}`:''}
`});
}
runMockServicePlans('docdb',cases);
