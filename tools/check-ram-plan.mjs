import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_RAM_SERVICE as b} from '../src/cloud/aws-ram-service.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cases=[],account='123456789012',vpc='vpc-0123456789abcdef0',subnet='subnet-0123456789abcdef0';
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const mode of ['staged','shared']){
 const result=b.build({...defaultValues(b),aws_region,mode,name:'pilot-subnet',account,organization:'o-abcdefghij',vpc,subnet,version:'1',recipient:'210987654321',approved:'true',grant_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 const subnetArn='arn:aws:ec2:'+aws_region+':'+account+':subnet/'+subnet,shareArn='arn:aws:ram:'+aws_region+':'+account+':resource-share/12345678-1234-1234-1234-123456789abc';
 const data=`mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_vpc" { defaults = { owner_id = "${account}", default = false } }
 mock_data "aws_subnet" { defaults = { arn = "${subnetArn}", vpc_id = "${vpc}", default_for_az = false, map_public_ip_on_launch = false } }`;
 const bad=[['foreign_caller','data.aws_caller_identity.current','account_id = "000000000000"'],['foreign_vpc','data.aws_vpc.existing','owner_id = "000000000000", default = false'],['default_vpc','data.aws_vpc.existing',`owner_id = "${account}", default = true`],['foreign_subnet','data.aws_subnet.existing',`arn = "${subnetArn.replace(account,'000000000000')}", vpc_id = "${vpc}", default_for_az = false, map_public_ip_on_launch = false`],['default_subnet','data.aws_subnet.existing',`arn = "${subnetArn}", vpc_id = "${vpc}", default_for_az = true, map_public_ip_on_launch = false`],['public_ip','data.aws_subnet.existing',`arn = "${subnetArn}", vpc_id = "${vpc}", default_for_az = false, map_public_ip_on_launch = true`]];
 const tests=`mock_provider "aws" { override_during = plan }
mock_provider "aws" {
 alias = "sharing"
 override_during = plan
 ${data}
 mock_resource "aws_ram_resource_share" { defaults = { arn = "${shareArn}" } }
}
mock_provider "aws" {
 alias = "foreign"
 override_during = plan
 ${data}
 mock_resource "aws_ram_resource_share" { defaults = { arn = "${shareArn.replace(account,'000000000000')}" } }
}
run "exact_scope" {
 command = plan
 assert {
  condition = aws_ram_resource_share.configured.allow_external_principals == false && aws_ram_resource_association.subnet.resource_arn == "${subnetArn}" && aws_ram_resource_share.configured.permission_arns == toset(["arn:aws:ram::aws:permission/AWSRAMDefaultPermissionSubnet"])${mode==='shared'?' && aws_ram_principal_association.recipient.principal == "210987654321"':''}
  error_message = "Wrong sharing scope or managed permission."
 }
}
${bad.map(([id,target,values])=>`run "${id}" {
 command = plan
 override_data {
  target = ${target}
  values = { ${values} }
 }
 expect_failures = [aws_ram_resource_share.configured]
}`).join('\n')}
run "foreign_share" {
 command = plan
 providers = { aws = aws, aws.sharing = aws.foreign }
 expect_failures = [aws_ram_resource_share.configured]
}
`;
 cases.push({id:aws_region+'-'+mode,files:result.files,tests});
}
runMockServicePlans('ram',cases);console.log('64 exact-scope and negative mock plans passed.');
