import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {parseUniqueJson} from '../core/strict-json.ts';
import {RAW_PROFILER_PROCEDURE} from '../terraform/aws-raw-contracts.ts';
const intrinsic=(value:unknown):boolean=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1&&['Ref','Fn::GetAtt','Fn::Sub','Fn::If','Fn::ImportValue'].includes(Object.keys(value)[0]!);
export function withProfilerNativeSetup(base:Blueprint):Blueprint{return{
 ...base,get inputs(){return base.inputs;},
 build(values,resourceName):ReturnType<Blueprint['build']>{
  const findings:Finding[]=[],fail=(path:string,message:string)=>findings.push(error('aws.profiler.native',message,{path}));
  const name=String(values.ProfilingGroupName??''),platform=String(values.ComputePlatform??'');
  if(!/^[A-Za-z0-9_-]{1,255}$/.test(name))fail('ProfilingGroupName','Use 1–255 letters, digits, underscores or hyphens.');
  if(platform&&!['Default','AWSLambda'].includes(platform))fail('ComputePlatform','Choose Default or AWSLambda.');
  if(values.AgentPermissions!==undefined&&values.AgentPermissions!==''){
   try{
    const permissions=parseUniqueJson(String(values.AgentPermissions),{maxCharacters:16384,maxNodes:512});
    if(!intrinsic(permissions)){
     const principals=permissions&&typeof permissions==='object'&&!Array.isArray(permissions)?(permissions as Record<string,unknown>).Principals:undefined;
     if(!Array.isArray(principals)||principals.length<1||principals.length>50)fail('AgentPermissions','Supply 1–50 exact IAM role/user principal ARNs or reviewed CloudFormation references. An empty list grants no valid agent policy.');
     else for(const principal of principals)if(!intrinsic(principal)&&(typeof principal!=='string'||!/^arn:(?:aws|aws-us-gov|aws-cn):iam::\d{12}:(?:role|user)\/[A-Za-z0-9+=,.@_\/-]+$/.test(principal)))fail('AgentPermissions','Use exact IAM role/user ARNs without wildcards, or reviewed CloudFormation intrinsic references; cross-account access requires owner review.');
    }
   }catch{fail('AgentPermissions','Enter bounded valid JSON with unique keys for AgentPermissions.');}
  }
  if(values.AnomalyDetectionNotificationConfiguration!==undefined&&values.AnomalyDetectionNotificationConfiguration!==''){
   try{
    const channels=parseUniqueJson(String(values.AnomalyDetectionNotificationConfiguration),{maxCharacters:16384,maxNodes:512});
    if(Array.isArray(channels))for(const channel of channels){
     if(!channel||typeof channel!=='object'||Array.isArray(channel)||intrinsic(channel))continue;
     const id=(channel as Record<string,unknown>).channelId;
     if(id!==undefined&&!intrinsic(id)&&(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)))fail('AnomalyDetectionNotificationConfiguration','A supplied channelId must be the exact existing UUID or a reviewed intrinsic reference.');
    }
   }catch{fail('AnomalyDetectionNotificationConfiguration','Enter bounded valid JSON with unique keys for notification channels.');}
  }
  if(findings.length)return{files:{},findings};
  const result=base.build(values,resourceName);
  if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
  return{...result,files:{...result.files,'RESOURCE-REVIEW.md':RAW_PROFILER_PROCEDURE+'\n## Native resource boundaries\nCloudFormation does not expose the Terraform orchestration-disabled block. Do not describe this template as the disabled guided staging recipe. AgentPermissions can grant profiling ingestion; explicit cross-account principals are possible and must be reviewed. Optional anomaly SNS notification channels and Tags use the registry schema, with existing destination/IAM dependencies supplied by the owner. No agent, existing role, SNS topic, workload permissions or notification policy is provisioned by this template. Review its retained-resource change set and the service-specific effects before execution.\n'} };
 },
};}
