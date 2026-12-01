/** Actual Terraform mock plans of generated EC2 CPU configuration; no live EC2 calls. */
import{addServicesFor}from'../src/cloud/add-service-catalog.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{hcl}from'../src/terraform/blueprints/migration/common.ts';import{runMockServicePlans}from'./mock-service-plans.mjs';
const b=addServicesFor('aws').find(s=>s.id==='amazon-elastic-compute-cloud').terraform.find(b=>b.id==='aws_service_ec2'),cases=[];
for(const region of ['us-east-1','us-gov-west-1'])for(const threads of ['1','2']){
 const r=b.build({...defaultValues(b),aws_region:region,subnet_id:'subnet-0123456789abcdef0',instance_name:'approved-cpu-server',instance_type:'r7i.4xlarge',cpu_mode:'custom',cpu_cores:4,cpu_threads:threads},'cpu-server');if(r.findings.length)throw Error(JSON.stringify(r.findings));
 const type={default_cores:8,default_threads_per_core:2,default_vcpus:16,valid_cores:[1,2,4,8],valid_threads_per_core:[1,2]};
 const mock='mock_provider "aws" {\n mock_data "aws_subnet" { defaults = { vpc_id = "vpc-0123456789abcdef0" } }\n mock_data "aws_ssm_parameter" { defaults = { value = "ami-0123456789abcdef0" } }\n mock_data "aws_ec2_instance_type" { defaults = '+hcl(type)+' }\n}\n';
 const invalid=[['unsupported_cores',{...type,valid_cores:[1,2]}],['unsupported_threads',{...type,valid_threads_per_core:threads==='1'?[2]:[1]}],['no_custom_cores',{...type,valid_cores:[]}],['unknown_core_capability',{...type,valid_cores:null}]];
 const tests=mock+'run "supported_guest_cpu_configuration" {\n command = plan\n assert {\n condition = aws_instance.server.cpu_options[0].core_count == 4 && aws_instance.server.cpu_options[0].threads_per_core == '+threads+' && output.configured_active_vcpus == '+(4*Number(threads))+'\n error_message = "Preserve selected guest CPU cores/threads and correct vCPU product."\n }\n}\n'+invalid.map(([name,values])=>'run "'+name+'" {\n command = plan\n override_data {\n target = data.aws_ec2_instance_type.cpu\n values = '+hcl(values)+'\n }\n expect_failures = [aws_instance.server]\n}\n').join('');
 cases.push({id:region.replaceAll('-','_')+'_threads'+threads,files:r.files,tests});
}
runMockServicePlans('ec2-cpu',cases);
