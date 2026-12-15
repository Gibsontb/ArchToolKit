                                                                                                                                                       
                                                                                                                                                  
export function awsServiceDelivery(input                                                                                                                                                                    )       {
 const link=(name       )=>'['+name.replace(/[\[\]]/g,'')+']('+name.split('/').map(encodeURIComponent).join('/')+')';
 const names=Object.keys(input.files).filter(name=>name!=='IMPLEMENTATION.md').sort();
 const guides=names.filter(name=>/\.(md|html)$/i.test(name));
 const procedures=names.filter(name=>/\.(ps1|py|sh)$/i.test(name));
 const artifacts=names.filter(name=>!guides.includes(name)&&!procedures.includes(name));
 const lines=['# AWS service implementation', '', 'Service: '+input.service,'Region: '+input.region,'Expected account: '+(input.account||'Set and verify before deployment'),'',
 '## Included setup and procedures','Read the service-specific setup before the general deployment sequence below. It defines supported variants, dependencies, read-only checks, explicit execution steps and recovery limits. Files listed here are generated artifacts; none has been executed by exporting this package.','',
 ...guides.map(name=>'- Setup guide: '+link(name)),...procedures.map(name=>'- Procedure: '+link(name)),...artifacts.map(name=>'- Build or configuration: '+link(name)),'',
 '## 1. Prerequisites','Use an authenticated AWS CLI profile for the intended account and partition. Confirm service availability, quotas, IAM permissions and required existing VPCs, subnets, security groups, keys and dependent resources for the selected resource. The catalog does not establish regional availability.','',
 'Run in this service directory. Keep credentials outside these files.','', '    aws sts get-caller-identity','',
 'Compare the returned Account and Arn with the intended deployment account and partition. Configure AWS_REGION for the selected region in your shell or profile.','',
 '## 2. Configure and validate','Review all generated inputs and resource files. Replace example values, resolve dependencies and select the intended backend/state boundary.',''];
 if(input.engine==='terraform'&&procedures.length&&!names.some(name=>/\.tf(?:\.json)?$/i.test(name))){
 const start=lines.indexOf('## 1. Prerequisites');
 lines.splice(start);
 lines.push('## Run the service procedure','This package contains SDK or command-line procedures and no Terraform configuration. Follow the linked service-specific setup guide for dependencies, identity verification, approval flags and exact execution commands. Exporting this package runs none of them.','',
 '## Verify and retain evidence','Review the procedure result and its completeness/provenance fields. Check the guide for partial results, retries and failure handling. Keep retained evidence within its approved data boundary.','',
 '## Recovery','Use the service-specific procedure. Re-running a reader does not reverse changes made by another system; never infer rollback or document acceptance from a metadata result.');
 }
 else if(input.engine==='terraform')lines.push(
 '    terraform init','    terraform fmt -check','    terraform validate','    terraform plan -out=service.tfplan','    terraform show service.tfplan','',
 '## 3. Implement','Review the saved plan, including replacements, deletion, IAM and network changes. After approval, execute exactly that plan. Applying a saved plan does not prompt again.','',
 '    terraform apply service.tfplan','',
 '## 4. Verify','    terraform output','    terraform plan -detailed-exitcode','',
 'Confirm resource health in AWS and run the service-specific application/connectivity test. A second plan should show no unintended changes. Record resource IDs, outputs and test results.','',
 '## 5. Recovery','Use backups/snapshots and the service recovery procedure for data. Restore the previous reviewed configuration and plan before applying corrections. Terraform state alone is not a data backup; do not use destroy as rollback.','',
 'References: https://developer.hashicorp.com/terraform/cli/commands/plan and https://developer.hashicorp.com/terraform/cli/commands/apply');
 else if(input.engine==='cloudformation'){
 lines.push('Choose a unique stack name and authenticated CLI profile. Pass --region for this deployment in every command. The following commands use the example stack name service-stack.','',
 '    aws cloudformation validate-template --template-body file://template.json',
 '    aws cloudformation deploy --template-file template.json --stack-name service-stack --no-execute-changeset','',
 '## 3. Implement','Inspect the returned change-set ID using describe-change-set. Add IAM capabilities only when required and reviewed. Execute the approved change set using execute-change-set with that exact ID; then monitor describe-stack-events and describe-stacks.','',
 '## 4. Verify','Confirm CREATE_COMPLETE or UPDATE_COMPLETE and verify each resource and its application behavior. Record the stack ID, change-set ID and test results.','',
 '## 5. Recovery','Inspect failed stack events and rollback status before retrying. The template retains resources on deletion/replacement; retained resources continue to incur costs and require explicit lifecycle management. Retention is not a data backup.','',
 'Reference: https://docs.aws.amazon.com/cli/latest/reference/cloudformation/deploy.html');
 }
 else{
 const playbooks=Object.keys(input.files).filter(name=>/\.ya?ml$/.test(name));
 lines.push('Playbook and inventory files: '+playbooks.join(', '),'',
 '## 3. Implement','Use the generated README to identify the entry playbook, install its declared collections and configure its inventory. Run ansible-playbook --syntax-check, then --check --diff where the selected modules support check mode. Review changes before running the same entry playbook without --check.','',
 '## 4. Verify','Verify task results and resulting AWS resource health. Re-run supported idempotence checks and record resource identifiers and application/connectivity test results.','',
 '## 5. Recovery','Use the selected service backup/restore procedure and a reviewed configuration change. Do not assume reversing a task restores deleted data.');
 }
 if(input.accountBinding){
  const binding=input.accountBinding;
  const paragraph=binding.status==='literal-single'||binding.status==='literal-set'
   ?'The raw Terraform provider restricts the caller to these allowed account IDs: '+(binding.allowedAccounts??[]).join(', ')+'. Terraform must verify the actual caller when the provider runs. Exporting this package has not verified credentials, permissions or resource ownership.'
   :binding.status==='unresolved'
    ?'The raw Terraform provider account restriction uses an unresolved expression. Review its actual value before planning. The placement account is a label and does not establish the runtime caller.'
    :'The raw Terraform provider has no account restriction. The placement account is a label; it does not bind the runtime caller. Set and review allowed_account_ids before planning against the intended account.';
  lines.splice(6,0,'## Raw provider account restriction',paragraph,'');
 }
 if(input.regionBinding){
  const binding=input.regionBinding;
  lines.splice(6,0,'## Raw Terraform region binding',binding.status==='literal'
   ?'The generated '+binding.source+' region is '+binding.region+'. This is a configuration declaration, not service availability, resource residency or authorization verification.'
   :binding.status==='unresolved'?'The generated '+binding.source+' region is unresolved. Resolve and review the actual expression before planning. The page region is only a label/seed and is not the generated destination.'
   :'The generated provider region is unbound. AWS provider credential/environment/profile defaults may choose it at runtime. Set and review the actual region before planning; the page region does not bind this deployment.','');
 }
 return lines.join('\n')+'\n';
}
