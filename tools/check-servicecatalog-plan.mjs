/** Actual provider mock plans; no product publication, IAM/access grants, shares or provisioning in AWS. */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_SERVICECATALOG_SERVICE as blueprint} from '../src/cloud/aws-servicecatalog-service.ts';
import {terraformEnv} from './terraform-init.mjs';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'servicecatalog-plan-')),account='123456789012',name='migration-products',product='prod-abcdefghijklm',pid='port-abcdefghijklm';
const cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const access of ['staged','consumer']){
 const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',launch='arn:'+partition+':iam::'+account+':role/catalog/ApprovedLaunch',consumer='arn:'+partition+':iam::'+account+':role/catalog/ApprovedConsumer',productArn='arn:'+partition+':catalog:'+region+':'+account+':product/'+product,portfolioArn='arn:'+partition+':catalog:'+region+':'+account+':portfolio/'+pid;
 const directory=join(work,region+'-'+access);mkdirSync(directory);
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,account,name,provider:'Approved Platform Team',product,launch_role:launch,consumer_role:consumer,access,approved:'true',grant_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));
 for(const[file,body]of Object.entries(result.files))if(file.endsWith('.tf'))writeFileSync(join(directory,file),body);
 const consumerOverride=(value=consumer)=>access==='consumer'?`override_data {
 target = data.aws_iam_role.consumer
 values = { arn = "${value}" }
}`:'';
 writeFileSync(join(directory,'catalog.tftest.hcl'),`mock_provider "aws" {}
${[['catalog',portfolioArn],['foreign',portfolioArn.replace(account,'000000000000')]].map(([alias,arn])=>`mock_provider "aws" {
 alias = "${alias}"
 override_during = plan
 mock_data "aws_caller_identity" { defaults = { account_id = "${account}" } }
 mock_data "aws_servicecatalog_product" { defaults = { arn = "${productArn}", type = "CLOUD_FORMATION_TEMPLATE", status = "AVAILABLE" } }
 mock_data "aws_iam_role" { defaults = { arn = "${launch}" } }
 mock_resource "aws_servicecatalog_portfolio" { defaults = { id = "${pid}", arn = "${arn}" } }
}`).join('\n')}
run "exact_publication" {
 command = plan
 ${consumerOverride()}
 assert {
  condition = aws_servicecatalog_portfolio.configured.name == "${name}" && aws_servicecatalog_product_portfolio_association.configured.product_id == "${product}" && aws_servicecatalog_constraint.configured.type == "LAUNCH" && jsondecode(aws_servicecatalog_constraint.configured.parameters).RoleArn == "${launch}" ${access==='consumer'?'&& aws_servicecatalog_principal_portfolio_association.configured.principal_arn == "'+consumer+'" && aws_servicecatalog_principal_portfolio_association.configured.principal_type == "IAM"':''}
  error_message = "Require the exact owned product, existing launch role and explicitly selected consumer association."
 }
}
run "foreign_caller" {
 command = plan
 ${consumerOverride()}
 override_data {
  target = data.aws_caller_identity.current
  values = { account_id = "000000000000" }
 }
 expect_failures = [aws_servicecatalog_portfolio.configured]
}
${[['foreign_product',productArn.replace(account,'000000000000'),'CLOUD_FORMATION_TEMPLATE','AVAILABLE'],['external_product',productArn,'EXTERNAL','AVAILABLE'],['unavailable_product',productArn,'CLOUD_FORMATION_TEMPLATE','CREATING']].map(([label,arn,type,status])=>`run "${label}" {
 command = plan
 ${consumerOverride()}
 override_data {
  target = data.aws_servicecatalog_product.existing
  values = { arn = "${arn}", type = "${type}", status = "${status}" }
 }
 expect_failures = [aws_servicecatalog_portfolio.configured]
}`).join('\n')}
run "foreign_launch_role" {
 command = plan
 ${consumerOverride()}
 override_data {
  target = data.aws_iam_role.launch
  values = { arn = "${launch.replace(account,'000000000000')}" }
 }
 expect_failures = [aws_servicecatalog_portfolio.configured]
}
run "foreign_portfolio" {
 command = plan
 ${consumerOverride()}
 providers = { aws = aws, aws.catalog = aws.foreign }
 expect_failures = [aws_servicecatalog_portfolio.configured]
}
${access==='consumer'?`run "foreign_consumer_role" {
 command = plan
 ${consumerOverride(consumer.replace(account,'000000000000'))}
 expect_failures = [aws_servicecatalog_portfolio.configured]
}`:''}
`);
 for(const command of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
  const check=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...command],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(work,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
  writeFileSync(join(directory,command[0]+'.log'),(check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+join(directory,command[0]+'.log'));
 }
}
console.log('90 publication/product/role/consumer/owner mock plans passed. '+work);
