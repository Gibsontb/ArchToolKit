                                                                  
import {error,            } from '../core/findings.js';
import {parseUniqueJson} from '../core/strict-json.js';

export const REFACTOR_NATIVE_TYPES=['AWS::RefactorSpaces::Application','AWS::RefactorSpaces::Service','AWS::RefactorSpaces::Route']         ;
/** Published service regions; all three CFN types are present in cached regional provider schemas. */
export const REFACTOR_SETUP_REGIONS=['us-east-1','us-east-2','us-west-1','us-west-2','ap-south-1','ap-northeast-3','ap-northeast-2','ap-southeast-1','ap-southeast-2','ap-northeast-1','ca-central-1','eu-central-1','eu-west-1','eu-west-2','eu-west-3','eu-north-1','sa-east-1']         ;
export const REFACTOR_REGION_REFERENCE='https://docs.aws.amazon.com/general/latest/gr/migrationhub-refactor-spaces.html';
const object=(v        )                            =>!!v&&typeof v==='object'&&!Array.isArray(v);
const ref=(v        )=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=256&&!/[\x00-\x1f\x7f]/.test(v);
const vpc=(v        )=>typeof v==='string'&&/^vpc-(?:[0-9a-f]{8}|[0-9a-f]{17})$/.test(v);
const endpoint=(v        )              =>{if(typeof v!=='string'||v.length>2048||v!==v.trim())return;try{const u=new URL(v);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&u.hostname)return u;}catch{/* not a literal URL */}return;};

/** Literal, existing-owner-account setup only. Recorded review is not live ownership verification. */
export function withRefactorSpacesSetup(source          ,type       )          {
 if(!REFACTOR_NATIVE_TYPES.includes(type                                        ))return source;
 return{...source,description:source.description+' Existing-customer, single-owner-account Refactor Spaces setup. Routes export inactive; activation and migration acceptance remain separate.',
 get inputs(){if(source.load&&source.inputs.length===0)return[];return[
  {id:'aws_region',label:'Refactor Spaces setup region',control:'select',options:REFACTOR_SETUP_REGIONS.map(value=>({value,label:value})),blankLabel:'Choose a supported commercial region'},
  {id:'account',label:'Target AWS account ID',control:'text'},
  {id:'refactor_environment_owner',label:'Existing environment owner account ID',control:'text',hint:'This bounded workflow requires the target account to own the environment and its application/services. Cross-account and unsupported-region variants remain unqualified.'},
  {id:'refactor_dependencies_review',label:'Parent IDs, VPC, access, handling and recovery review reference',control:'text'},
  {id:'refactor_setup_reviewed',label:'Existing dependencies, changes and charges reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed'}]},
  ...source.inputs,
 ]                   ;},
 build(values,name){
  const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.refactor.native.'+path,message,{path}));
  const account=values.account,region=values.aws_region;
  if(typeof account!=='string'||!/^\d{12}$/.test(account))reject('account','Supply the exact environment owner / target account ID.');
  if(typeof region!=='string'||!REFACTOR_SETUP_REGIONS.includes(region                                         ))reject('aws_region','Choose one of the published commercial Refactor Spaces regions. Other regions and partitions are outside this setup workflow. '+REFACTOR_REGION_REFERENCE);
  if(values.refactor_environment_owner!==account)reject('refactor_environment_owner','The environment must be owned by the target account for this bounded workflow.');
  if(!ref(values.refactor_dependencies_review))reject('refactor_dependencies_review','Record the reviewed current parent IDs, VPC ownership/connectivity, IAM, data handling, recovery and cost reference.');
  if(values.refactor_setup_reviewed!=='true')reject('refactor_setup_reviewed','Review dependency ownership and setup effects before export. This declaration is not live verification or deployment approval.');
  for(const input of source.inputs.filter(i=>i.control==='textarea')){const raw=values[input.id];if(raw!==undefined&&raw!=='')try{parseUniqueJson(String(raw),{maxCharacters:65536,maxNodes:10000});}catch{reject(input.id,'Use bounded, unique-key finite JSON.');}}
  if(findings.length)return{files:{},findings};
  const built=source.build(values,name);if(built.findings?.some(f=>f.severity==='error'))return{files:{},findings:built.findings};
  const template=JSON.parse(built.files['template.json'] ),p=template.Resources.Service.Properties                          ;
  if(typeof p.EnvironmentIdentifier!=='string'||!/^env-[A-Za-z0-9]{10}$/.test(p.EnvironmentIdentifier))reject('EnvironmentIdentifier','Use the exact existing literal environment ID.');
  if(type!=='AWS::RefactorSpaces::Application'&&(typeof p.ApplicationIdentifier!=='string'||!/^app-[A-Za-z0-9]{10}$/.test(p.ApplicationIdentifier)))reject('ApplicationIdentifier','Use the exact existing application ID in the selected environment.');
  if(p.Name!==undefined&&(typeof p.Name!=='string'||p.Name.length<3||p.Name.length>63||!/^[A-Za-z0-9][A-Za-z0-9_ -]+$/.test(p.Name)||(type==='AWS::RefactorSpaces::Application'?/^app-/:/^svc-/).test(p.Name)))reject('Name','Use a literal 3..63-character name; app- is reserved for applications and svc- for services.');
  if(type==='AWS::RefactorSpaces::Application'){
   if(!vpc(p.VpcId))reject('VpcId','Supply the existing proxy VPC ID owned by this account in the selected region.');
   const proxy=p.ApiGatewayProxy;if(!object(proxy)||!['REGIONAL','PRIVATE'].includes(String(proxy.EndpointType))||typeof proxy.StageName!=='string'||!/^[-A-Za-z0-9_]{1,128}$/.test(proxy.StageName))reject('ApiGatewayProxy','Explicitly choose REGIONAL or PRIVATE and a valid stage name. No public endpoint default is selected for you.');
  }else if(type==='AWS::RefactorSpaces::Service'){
   if(p.EndpointType==='URL'){
    const url=object(p.UrlEndpoint)?endpoint(p.UrlEndpoint.Url):undefined;
    if(!url||p.LambdaEndpoint!==undefined||!vpc(p.VpcId))reject('UrlEndpoint','URL setup requires an explicit HTTPS endpoint, same-account service VPC and no Lambda endpoint; HTTP and no-VPC/public variants remain unqualified.');
    if(object(p.UrlEndpoint)&&p.UrlEndpoint.HealthUrl!==undefined){const health=endpoint(p.UrlEndpoint.HealthUrl);if(!health||health.hostname!==url?.hostname)reject('UrlEndpoint','The bounded health URL must use HTTPS and the same endpoint host. DNS, private reachability and certificates require owner validation.');}
   }else if(p.EndpointType==='LAMBDA'){
    if(!object(p.LambdaEndpoint)||typeof p.LambdaEndpoint.Arn!=='string'||!new RegExp('^arn:aws:lambda:'+region+':'+account+':function:[A-Za-z0-9-_]{1,64}(?::[A-Za-z0-9-_]+)?$').test(p.LambdaEndpoint.Arn)||p.UrlEndpoint!==undefined||p.VpcId!==undefined)reject('LambdaEndpoint','Supply one literal Lambda ARN in this account/region and omit URL/VPC properties. Function readiness and invoke policy changes require review.');
   }
  }else{
   if(typeof p.ServiceIdentifier!=='string'||!/^svc-[A-Za-z0-9]{10}$/.test(p.ServiceIdentifier))reject('ServiceIdentifier','Use the existing service ID in this application/environment.');
   const route=p.RouteType==='DEFAULT'?p.DefaultRoute:p.UriPathRoute;
   if(!object(route)||route.ActivationState!=='INACTIVE'||p.RouteType==='DEFAULT'&&p.UriPathRoute!==undefined||p.RouteType==='URI_PATH'&&p.DefaultRoute!==undefined)reject('RouteType','Choose only the matching route object with explicit INACTIVE activation. Active traffic changes require a separate reviewed change.');
   if(p.RouteType==='URI_PATH'&&object(route)){
    if(typeof route.SourcePath!=='string'||route.SourcePath.length>2048||! /^(\/([A-Za-z0-9._:-]+|\{[A-Za-z0-9._:-]+\}))+$/.test(route.SourcePath)||!Array.isArray(route.Methods)||!route.Methods.length||new Set(route.Methods).size!==route.Methods.length||route.Methods.some(m=>!['DELETE','GET','HEAD','OPTIONS','PATCH','POST','PUT'].includes(String(m)))||typeof route.AppendSourcePath!=='boolean'||typeof route.IncludeChildPaths!=='boolean')reject('UriPathRoute','Specify the exact path, nonempty unique HTTP methods, and explicit append/include-child booleans; broad implicit matching is not qualified.');
   }
  }
  if(findings.length)return{files:{},findings};
  template.Conditions={ApprovedBoundary:{'Fn::And':[{'Fn::Equals':[{Ref:'AWS::AccountId'},account]},{'Fn::Equals':[{Ref:'AWS::Region'},region]}]}};
  template.Resources.Service.Condition='ApprovedBoundary';
  template.Outputs={BoundaryMatches:{Value:{'Fn::If':['ApprovedBoundary','true','false']}}};
  return{...built,files:{...built.files,'template.json':JSON.stringify(template,null,2)+'\n','REFACTOR-DEPENDENCIES.json':JSON.stringify({resource:type,account,region,environment:p.EnvironmentIdentifier,application:p.ApplicationIdentifier??null,service:p.ServiceIdentifier??null,vpc:p.VpcId??null,environmentOwner:values.refactor_environment_owner,reviewReference:values.refactor_dependencies_review,status:'DECLARED_DEPENDENCY_REVIEW_ONLY',liveOwnershipVerified:false,networkVerified:false,deploymentExecuted:false},null,2)+'\n','SERVICE-SETUP.md':refactorGuide(type,String(region))}};
 }};
}

export function refactorGuide(type       ,region       )       {return`# Refactor Spaces ${type.split('::').at(-1)} setup

Scope: existing customers only, literal existing parent IDs, one environment owner/target account and commercial ${region}. This export records a dependency review, not live ownership, network reachability, eligibility or authorization. Environment creation, cross-account sharing, unsupported regions/partitions, active-route rollout and HTTP/public-no-VPC service variants remain separate unqualified work.

1. With the intended credentials, inspect STS caller identity. Read the environment using AWS CLI migration-hub-refactor-spaces get-environment --environment-identifier <env-id> --region ${region}. Confirm its owner account, state, network fabric, shared-resource permissions and source/destination data boundaries against REFACTOR-DEPENDENCIES.json. For Service/Route also inspect get-application --environment-identifier <env-id> --application-identifier <app-id>; for Route inspect get-service with all three parent identifiers. An identifier's syntax does not prove its parent relationship. Stop on a mismatch or inaccessible dependency.
2. Inspect proxy/service VPC ownership, routes, DNS, security groups and application dependencies. A NONE network fabric requires owner-provided connectivity; TRANSIT_GATEWAY requires reviewed attachments/routing and associated charges. API Gateway REGIONAL exposes a regional endpoint; PRIVATE requires approved interface endpoints and access policies. Neither is approval for the workload's classification. Do not pass secrets in URLs, tags or review references.
3. Application creates an API Gateway proxy, VPC link and NLB. URL services need reviewed publicly resolvable DNS, HTTPS certificate and target/health reachability; actual private/public resolution must be checked before changes. Lambda service/route setup can affect invocation policies and function state. Confirm permissions and recovery before proceeding.
4. Validate the template and create an owner-reviewed CloudFormation change set. ApprovedBoundary suppresses resource creation outside the recorded account/region; BoundaryMatches reports true/false. Suppression is not an IAM denial or caller/ownership verification, and a successful empty stack is not a deployment. Inspect the resolved condition, changes, replacements and retained resources before any execution. The package does not run the change set. Most route properties require replacement; only activation state is mutable. Retain policies do not make replacement safe or remove retained resources for you.
5. Routes export INACTIVE. The first route must be DEFAULT; no URI route can be active without an active default. Preserve the existing route snapshot. Use a separate approved rollout for activation, health checks, exact paths/methods, dependencies and app-owner acceptance. On failure stop promotion, return to the last approved route configuration and validate rollback. Do not remove/deactivate a default beneath active child routes. No zero-downtime or complete migration is established by this template.
6. Estimate API Gateway, NLB, VPC endpoints, data processing/transfer, Transit Gateway where applicable, Lambda, logging and dual-run costs from actual selected resources/quotes. Review monitoring, evidence retention, source retirement and recovery separately.

References:
- https://docs.aws.amazon.com/general/latest/gr/migrationhub-refactor-spaces.html
- https://docs.aws.amazon.com/migrationhub-refactor-spaces/latest/userguide/creating-resources-with-cloudformation.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-refactorspaces-application.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-refactorspaces-service.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-refactorspaces-route.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-refactorspaces-route-uripathrouteinput.html
`;}
