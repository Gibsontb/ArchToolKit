import type {BlueprintValues,Blueprint} from '../kit/blueprint.ts';
import {providerInputs} from '../terraform/schema-blueprints.ts';
export interface RawAwsAccountBinding {readonly status:'literal-single'|'literal-set'|'unresolved'|'unbound';readonly allowedAccounts?:readonly string[]}
/** Describe only the actual provider restriction, never a header or arbitrary ARN. */
export function rawAwsAccountBinding(values:BlueprintValues,blueprint?:string):RawAwsAccountBinding|undefined{
 if(!blueprint?.startsWith('res_aws_'))return undefined;
 const raw=values['p.allowed_account_ids'];
 if(raw===undefined||raw===null||String(raw).trim()==='')return{status:'unbound'};
 const text=String(raw).trim();let entries:unknown;
 if(text.startsWith('[')){try{entries=JSON.parse(text);}catch{return{status:'unresolved'};}}
 else entries=text.split(/[,\n]/).map(part=>part.trim()).filter(Boolean);
 if(!Array.isArray(entries)||!entries.every(entry=>typeof entry==='string'&&/^\d{12}$/.test(entry)))return{status:'unresolved'};
 const accounts=[...new Set(entries as string[])];
 return accounts.length?{status:accounts.length===1?'literal-single':'literal-set',allowedAccounts:accounts}:{status:'unbound'};
}
export function rawAwsAccountSeed(blueprint:Pick<Blueprint,'id'|'inputs'|'load'>,reference:string):BlueprintValues{
 const header=reference.trim();
 if(!blueprint.id.startsWith('res_aws_')||!/^\d{12}$/.test(header))return{};
 // The shared provider schema is available before a lazy resource schema loads.
 const inputs=blueprint.inputs.length===0&&blueprint.load?providerInputs('aws'):blueprint.inputs;
 return inputs.some(input=>input.id==='p.allowed_account_ids')?{'p.allowed_account_ids':header}:{};
}
/** Resolve literals already used by the generated code, not a guessed cloud identity.
 * Keep a free-form placement reference separately when the form contains an actual owner.
 */
export function servicePlacementAccount(platform:string,values:BlueprintValues,reference:string,blueprint?:string):{account:string;reference:string;conflict:boolean}{
 const text=(key:string)=>typeof values[key]==='string'||typeof values[key]==='number'?String(values[key]).trim():'',header=reference.trim();
 if(blueprint==='stack')return {account:header,reference:header,conflict:false};
 let actual='',validReference=false,rawConflict=false;
 if(platform==='aws'){
  const binding=rawAwsAccountBinding(values,blueprint);
  if(binding){
   if(binding.status==='literal-single')actual=binding.allowedAccounts![0]!;
   rawConflict=!!binding.allowedAccounts?.length&&/^\d{12}$/.test(header)&&!binding.allowedAccounts.includes(header);
  }
  // This workflow explicitly binds the Terraform caller to the cluster-role owner;
  // the STANDARD administrator role may legitimately belong to another account.
  else if(blueprint==='aws_service_eks')actual=/^arn:[^:]+:iam::(\d{12}):role\/.+$/.exec(text('cluster_role'))?.[1]??'';
  else if(blueprint==='aws_service_ecs')actual=/^arn:[^:]+:ecs:[^:]+:(\d{12}):cluster\/[A-Za-z0-9_-]+$/.exec(text('cluster'))?.[1]??'';
  else if(blueprint==='aws_service_ecs_application')actual=/^arn:[^:]+:iam::(\d{12}):role\/.+$/.exec(text('execution_role'))?.[1]??'';
  else if(blueprint==='aws_service_bedrock_inference'||blueprint==='aws_service_bedrock_existing_role_client')actual=/^arn:[^:]+:iam::(\d{12}):role\/.+$/.exec(text('role'))?.[1]??'';
  else if(blueprint==='cfn:AWS::Cases::Domain'&&text('cases_setup')==='NEW_DOMAIN_EXISTING_INSTANCE')actual=/^\d{12}$/.test(text('cases_account'))?text('cases_account'):'';
  else if(blueprint==='cfn:AWS::IoT::Job'&&['SNAPSHOT_THINGS','SNAPSHOT_STATIC_GROUP','CONTINUOUS_STATIC_GROUP'].includes(text('iot_job_setup')))actual=/^\d{12}$/.test(text('iot_job_account'))?text('iot_job_account'):'';
  else if(blueprint==='cfn:AWS::IoT::JobTemplate'&&text('iot_job_setup')==='INLINE_TEMPLATE')actual=/^\d{12}$/.test(text('iot_job_account'))?text('iot_job_account'):'';
  else if(blueprint==='aws_service_apprunner'){
   // This bounded recipe checks all these references against the Terraform caller.
   actual=(text('repository')==='ECR'?/^(\d{12})\.dkr\.ecr\./.exec(text('image'))?.[1]:'')||/^arn:aws:iam::(\d{12}):role\/.+$/.exec(text('role'))?.[1]||/^arn:aws:apprunner:[^:]+:(\d{12}):vpcconnector\/.+$/.exec(text('connector'))?.[1]||'';
  }
  else if(/^\d{12}$/.test(text('account')))actual=text('account');
  validReference=/^\d{12}$/.test(header);
 }else if(platform==='azure'){
  const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  if(uuid.test(text('p.subscription_id')))actual=text('p.subscription_id');
  validReference=uuid.test(header);
 }else if(platform==='google'){
  const project=/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
  if(project.test(text('p.project')))actual=text('p.project');
  validReference=project.test(header);
 }
 const equal=platform==='azure'?actual.toLowerCase()===header.toLowerCase():actual===header;
 return {account:actual||header,reference:header,conflict:rawConflict||(!!actual&&validReference&&!equal)};
}
