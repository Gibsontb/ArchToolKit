                                                         
/** Resolve literals already used by the generated code, not a guessed cloud identity.
 * Keep a free-form placement reference separately when the form contains an actual owner.
 */
export function servicePlacementAccount(platform       ,values                ,reference       ,blueprint        )                                                   {
 const text=(key       )=>typeof values[key]==='string'||typeof values[key]==='number'?String(values[key]).trim():'',header=reference.trim();
 if(blueprint==='stack')return {account:header,reference:header,conflict:false};
 let actual='',validReference=false;
 if(platform==='aws'){
  // This workflow explicitly binds the Terraform caller to the cluster-role owner;
  // the STANDARD administrator role may legitimately belong to another account.
  if(blueprint==='aws_service_eks')actual=/^arn:[^:]+:iam::(\d{12}):role\/.+$/.exec(text('cluster_role'))?.[1]??'';
  else if(blueprint==='aws_service_ecs')actual=/^arn:[^:]+:ecs:[^:]+:(\d{12}):cluster\/[A-Za-z0-9_-]+$/.exec(text('cluster'))?.[1]??'';
  else if(blueprint==='aws_service_ecs_application')actual=/^arn:[^:]+:iam::(\d{12}):role\/.+$/.exec(text('execution_role'))?.[1]??'';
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
 return {account:actual||header,reference:header,conflict:!!actual&&validReference&&!equal};
}
