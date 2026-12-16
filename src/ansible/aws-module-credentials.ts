import type{Blueprint,BlueprintValues}from'../kit/blueprint.ts';
import{error,type Finding}from'../core/findings.ts';
/** Exact top-level AWS authentication arguments and primary-documented aliases; never token-name heuristics. */
export const AWS_MODULE_CREDENTIAL_ARGUMENTS=['access_key','secret_key','session_token','aws_access_key_id','aws_access_key','aws_secret_access_key','aws_secret_key','aws_session_token']as const;
export function isAwsCollectionModule(fqcn:string):boolean{return /^(?:amazon\.aws|community\.aws)\.[A-Za-z0-9_]+$/.test(fqcn);}
export function isAwsModuleCredential(fqcn:string,name:string):boolean{return isAwsCollectionModule(fqcn)&&AWS_MODULE_CREDENTIAL_ARGUMENTS.some(x=>x===name);}
export function awsCredentialReference(value:unknown):string|undefined{if(typeof value!=='string')return;return /^\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}$/.exec(value.trim())?.[1];}
const present=(v:unknown)=>v!==undefined&&v!==null&&(typeof v!=='string'||v.trim()!=='');
export function analyzeAwsModuleCredentials(fqcn:string,values:BlueprintValues,declared:ReadonlySet<string>):{findings:Finding[];refs:readonly{argument:string;variable:string}[]}{
 const findings:Finding[]=[],refs:{argument:string;variable:string}[]=[];if(!isAwsCollectionModule(fqcn))return{findings,refs};
 for(const argument of AWS_MODULE_CREDENTIAL_ARGUMENTS)if(declared.has(argument)&&present(values['r.'+argument])){
  const variable=awsCredentialReference(values['r.'+argument]);if(variable)refs.push({argument,variable});else findings.push(error('ansible.aws.credentials','AWS authentication fields require a simple Jinja variable supplied through an approved encrypted vault or credential provider. Literal credentials and complex expressions are not exported.',{path:'r.'+argument}));
 }
 if((refs.length||findings.length)&&['profile','aws_profile'].some(name=>declared.has(name)&&present(values['r.'+name])))findings.push(error('ansible.aws.credentials-profile','Choose an existing profile or explicit credential variables, not both.',{path:'r.profile'}));
 return{findings,refs};
}
export function scrubAwsModuleCredentialSettings(fqcn:string,values:BlueprintValues):BlueprintValues{
 if(!isAwsCollectionModule(fqcn))return values;const copy={...values};
 for(const name of AWS_MODULE_CREDENTIAL_ARGUMENTS){const key='r.'+name;if(present(copy[key])&&!awsCredentialReference(copy[key]))delete copy[key];}
 return copy;
}
/** Restore only reference names after the page's generic secret-field stripping. */
export function restoreAwsModuleCredentialReferences(blueprintId:string|undefined,values:BlueprintValues,stripped:BlueprintValues):BlueprintValues{
 const match=/^mod_(amazon_aws|community_aws)_([A-Za-z0-9_]+)$/.exec(blueprintId??'');if(!match)return stripped;
 const fqcn=(match[1]==='amazon_aws'?'amazon.aws.':'community.aws.')+match[2],copy={...stripped};
 for(const name of AWS_MODULE_CREDENTIAL_ARGUMENTS){const key='r.'+name;if(isAwsModuleCredential(fqcn,name)&&awsCredentialReference(values[key]))copy[key]=values[key]!;}
 return copy;
}
/** Preserve lazy module getters and compose an existing saved-copy sanitizer without editing current values. */
export function withAwsModuleCredentialSettings(base:Blueprint,fqcn:string):Blueprint{
 if(!isAwsCollectionModule(fqcn))return base;
 const copy=Object.defineProperties({},Object.getOwnPropertyDescriptors(base));
 Object.defineProperty(copy,'sanitizeSettings',{enumerable:true,value:(values:BlueprintValues)=>scrubAwsModuleCredentialSettings(fqcn,base.sanitizeSettings?.({...values})??{...values})});
 return copy as Blueprint;
}
export const AWS_MODULE_CREDENTIAL_GUIDE=`# AWS module credential references

Leave authentication arguments blank to use the approved SDK provider chain on the host where the module executes. API plays normally use localhost; changing the host pattern also changes the credential/configuration context. A named profile is mutually exclusive with explicit credential arguments. This package creates no credentials, profile, IAM permission or authorization.

For explicit variables, supply their values through an approved ansible-vault encrypted file (for this project, group_vars/all/vault.yml alongside main.yml), or an independently approved protected variable/provider mechanism. Use ansible-vault create group_vars/all/vault.yml and the approved --vault-id or --ask-vault-pass run process. Never put the values or vault password in the playbook, plaintext main.yml, command history, source control or exported settings. Secret reference names are comments only in main.yml, with no empty/default assignments that could override the vault.

The generated task has no_log: true when explicit authentication references are present. This controls Ansible task output; it does not protect Python/library debug logs, arbitrary debug tasks, shell history or a compromised execution host. Review debug_botocore_endpoint_logs, ANSIBLE_DEBUG, callback/log settings and protected receiving/retention boundaries separately. No collection execution, credential acquisition or AWS operation has been performed by this authoring tool.

References:
- https://docs.ansible.com/projects/ansible/latest/collections/amazon/aws/ec2_instance_module.html
- https://docs.ansible.com/projects/ansible/latest/collections/community/aws/ssm_parameter_module.html
- https://docs.ansible.com/projects/ansible/latest/reference_appendices/logging.html
`;
