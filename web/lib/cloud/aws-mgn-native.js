                                                                  
import {error,            } from '../core/findings.js';
import {parseUniqueJson} from '../core/strict-json.js';

export const MGN_NATIVE_TYPES=['AWS::MGN::Connector','AWS::MGN::LaunchConfigurationTemplate','AWS::MGN::NetworkMigrationDefinition']         ;
const regions=['us-east-1','us-west-2'];
const obj=(x        )                            =>!!x&&typeof x==='object'&&!Array.isArray(x);
const bucket=(x        )=>typeof x==='string'&&/^(?!\d+\.\d+\.\d+\.\d+$)[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(x)&&!x.includes('..');
const ref=(x        )=>typeof x==='string'&&x.length>0&&x.length<=256&&x===x.trim()&&!/[\x00-\x1f\x7f]/.test(x);
const literal=(x        )        =>Array.isArray(x)?x.every(literal):obj(x)?Object.entries(x).every(([key,value])=>key!=='Ref'&&key!=='Condition'&&!key.startsWith('Fn::')&&literal(value)):x===null||['string','boolean','number'].includes(typeof x);
const block=(x        ,keys                  )                            =>obj(x)&&Object.keys(x).every(key=>keys.includes(key))&&literal(x);
function cidr(x        )                                  {if(typeof x!=='string')return;const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{2})$/.exec(x);if(!m)return;const octets=m.slice(1,5).map(Number),prefix=Number(m[5]);if(octets.some((n,i)=>n>255||String(n)!==m[i+1])||prefix<16||prefix>28)return;const start=octets.reduce((a,b)=>a*256+b,0),size=2**(32-prefix);if(start%size!==0)return;return[start,start+size-1];}

/** Bounded native setup, independent of recorded-source replication/test/cutover. */
export function withMgnNativeSetup(source          ,type       )          {
 if(!MGN_NATIVE_TYPES.includes(type                                   ))return source;
 return {...source,description:source.description+' Bounded commercial single-account setup. This is not a source enrollment, replication or cutover workflow.',
 get inputs(){if(source.load&&source.inputs.length===0)return [];return [
  {id:'aws_region',label:'Approved MGN setup region',control:'select',options:regions.map(value=>({value,label:value})),blankLabel:'Choose a qualified region'},
  {id:'account',label:'Approved target AWS account ID',control:'text'},
  {id:'mgn_native_authorization',label:'Setup / dependencies / handling approval reference',control:'text'},
  {id:'mgn_native_approved',label:'Account, dependencies, effects, recovery and charges reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed'}]},
  ...source.inputs,
 ]                    ;},
 build(values,name){
  const findings          =[],reject=(key       ,message       )=>findings.push(error('aws.mgn.native.'+key,message,{path:key}));
  const account=String(values.account??''),region=String(values.aws_region??''),authorization=values.mgn_native_authorization;
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact target account ID.');
  if(!regions.includes(region))reject('aws_region','This native setup is qualified only for commercial us-east-1/us-west-2. Other partitions/regions remain separate unqualified variants.');
  if(!ref(authorization))reject('mgn_native_authorization','Record a bounded non-secret dependency and handling review reference.');
  if(values.mgn_native_approved!=='true')reject('mgn_native_approved','Review the resource effects and existing dependencies before export; this does not grant authorization.');
  // Reject duplicate/nonfinite JSON before the generic registry builder parses it.
  for(const input of source.inputs.filter(i=>i.control==='textarea')){
   const raw=values[input.id];if(raw!==undefined&&raw!=='')try{parseUniqueJson(String(raw),{maxCharacters:65536,maxNodes:10000});}catch{reject(input.id,'Use bounded unique-key finite JSON for native properties.');}
  }
  if(findings.length)return{files:{},findings};
  const result=source.build(values,name);if(result.findings?.some(f=>f.severity==='error'))return{files:{},findings:result.findings};
  const template=JSON.parse(result.files['template.json'] ),p=template.Resources.Service.Properties                          ;
  if(type.endsWith('::Connector')){
   if(typeof p.Name!=='string'||!ref(p.Name)||!/^[A-Za-z0-9_-]+$/.test(p.Name))reject('Name','Supply a literal reviewed connector name using letters, digits, underscores or hyphens.');
   if(typeof p.SsmInstanceID!=='string'||!/^(?:i|mi)-[A-Za-z0-9]{17}$/.test(p.SsmInstanceID))reject('SsmInstanceID','Supply an existing EC2 or hybrid SSM managed-instance ID with the documented 17-character suffix; enrollment and IAM are separate prerequisites.');
   if(p.SsmCommandConfig!==undefined){const c=p.SsmCommandConfig;if(!block(c,['S3OutputEnabled','OutputS3BucketName','CloudWatchOutputEnabled','CloudWatchLogGroupName'])||typeof c.S3OutputEnabled!=='boolean'||typeof c.CloudWatchOutputEnabled!=='boolean')reject('SsmCommandConfig','Use literal S3OutputEnabled and CloudWatchOutputEnabled booleans and the native logging fields. Intrinsics are outside this bounded setup.');else{
    if(c.S3OutputEnabled===true&&!bucket(c.OutputS3BucketName))reject('SsmCommandConfig','S3 output requires the reviewed literal log bucket.');
    if(c.CloudWatchOutputEnabled===true&&!ref(c.CloudWatchLogGroupName))reject('SsmCommandConfig','CloudWatch output requires the reviewed log-group name.');
    if(c.S3OutputEnabled===false&&c.OutputS3BucketName!==undefined||c.CloudWatchOutputEnabled===false&&c.CloudWatchLogGroupName!==undefined)reject('SsmCommandConfig','Omit destinations for disabled logging outputs.');
   }}
  }else if(type.endsWith('::LaunchConfigurationTemplate')){
   // This resource creates account-level defaults and an EC2 launch template, not a per-source binding.
   if(p.EnableParametersEncryption!==undefined&&typeof p.EnableParametersEncryption!=='boolean')reject('EnableParametersEncryption','Use a literal boolean for parameters encryption; intrinsic expressions are outside this bounded setup.');
   if(p.EnableParametersEncryption===true&&!(typeof p.ParametersEncryptionKey==='string'&&new RegExp('^arn:aws:kms:'+region+':'+account+':key/[A-Za-z0-9-]+$').test(p.ParametersEncryptionKey)))reject('ParametersEncryptionKey','Encryption requires a literal same-account/region KMS key ARN in this bounded setup.');
   if(p.EnableParametersEncryption!==true&&p.ParametersEncryptionKey!==undefined)reject('ParametersEncryptionKey','A key requires parameters encryption to be enabled explicitly.');
   if(p.PostLaunchActions!==undefined){const c=p.PostLaunchActions;if(!block(c,['Deployment','S3LogBucket','S3OutputKeyPrefix','CloudWatchLogGroupName','SsmDocuments']))reject('PostLaunchActions','Use literal native post-launch action fields. Intrinsics are outside this bounded setup.');else{
    if(c.S3LogBucket!==undefined&&!bucket(c.S3LogBucket))reject('PostLaunchActions','Use a reviewed literal S3 log bucket.');
    if(c.SsmDocuments!==undefined&&!Array.isArray(c.SsmDocuments))reject('PostLaunchActions','SsmDocuments must be a literal array in this bounded setup.');
    if(Array.isArray(c.SsmDocuments))for(const document of c.SsmDocuments){if(!block(document,['ActionName','SsmDocumentName','TimeoutSeconds','MustSucceedForCutover','Parameters','ExternalParameters'])||typeof document.SsmDocumentName!=='string'||!(new RegExp('^arn:aws:ssm:'+region+':(?:'+account+'|):document/[A-Za-z0-9_.-]+$').test(document.SsmDocumentName)||/^[A-Za-z0-9_.-]{3,128}$/.test(document.SsmDocumentName)))reject('PostLaunchActions','Review literal same-region owned or AWS-managed SSM document names/ARNs; intrinsics and cross-account documents are outside this setup.');}
   }}
  }else{
   if(p.TargetDeployment!==undefined&&p.TargetDeployment!=='SINGLE_ACCOUNT')reject('TargetDeployment','MULTI_ACCOUNT remains visible but unqualified; use a separately reviewed multi-account network design.');
   if(!Array.isArray(p.SourceConfigurations)||p.SourceConfigurations.length<1||p.SourceConfigurations.length>100)reject('SourceConfigurations','Supply 1–100 reviewed source configurations (software export bound).');
   else for(const sourceConfig of p.SourceConfigurations){const c=obj(sourceConfig)?sourceConfig.SourceS3Configuration:undefined;if(!block(sourceConfig,['SourceEnvironment','SourceS3Configuration'])||!['NSX','VSPHERE','FORTIGATE_FIREWALL','PALO_ALTO_FIREWALL','CISCO_ACI','LOGICAL_MODEL','MODELIZE_IT'].includes(String(sourceConfig.SourceEnvironment))||!block(c,['S3Bucket','S3BucketOwner','S3Key'])||!bucket(c.S3Bucket)||c.S3BucketOwner!==account||!ref(c.S3Key))reject('SourceConfigurations','This single-account setup requires literal native source environments/buckets/keys and exact target-account bucket owner IDs. Intrinsics are unqualified.');}
   const target=p.TargetS3Configuration;if(!block(target,['S3Bucket','S3BucketOwner'])||!bucket(target.S3Bucket)||target.S3BucketOwner!==account)reject('TargetS3Configuration','Use a reviewed literal native target bucket configuration owned by the approved target account.');
   if(!block(p.TargetNetwork,['Topology','InboundCidr','OutboundCidr','InspectionCidr'])||!['ISOLATED_VPC','HUB_AND_SPOKE'].includes(String(p.TargetNetwork.Topology)))reject('TargetNetwork','Use literal native target topology/CIDR fields; intrinsic expressions are outside this bounded setup.');
   else{const used                               =[];for(const key of ['InboundCidr','OutboundCidr','InspectionCidr'])if(p.TargetNetwork[key]!==undefined){const range=cidr(p.TargetNetwork[key]);if(!range||used.some(old=>range[0]<=old[1]&&old[0]<=range[1]))reject('TargetNetwork','Use non-overlapping canonical IPv4 network CIDRs with /16–/28 prefixes for supplied target network fields.');else used.push(range);}}
   // Make the bounded choice explicit instead of relying on an API default.
   p.TargetDeployment='SINGLE_ACCOUNT';
  }
  if(findings.length)return{files:{},findings};
  template.Conditions={ApprovedBoundary:{'Fn::And':[{'Fn::Equals':[{Ref:'AWS::AccountId'},account]},{'Fn::Equals':[{Ref:'AWS::Region'},region]}]}};
  template.Resources.Service.Condition='ApprovedBoundary';
  template.Outputs={BoundaryMatches:{Value:{'Fn::If':['ApprovedBoundary','true','false']}}};
  const config={v:1,type,account,region,authorization,scope:'BOUNDED_SINGLE_ACCOUNT_NATIVE_SETUP',dependenciesVerified:false,authorizationGranted:false,deploymentPerformed:false};
  return{files:{...result.files,'template.json':JSON.stringify(template,null,2)+'\n','NATIVE-SETUP.json':JSON.stringify(config,null,2)+'\n','SERVICE-SETUP.md':guide(type)},findings:result.findings};
 }};
}

function guide(type       )       {
 const specific=type.endsWith('::Connector')?'Connector: verify the exact SSM managed node (EC2 i- or hybrid mi-), connected status, MGN connector prerequisites, SSM instance role, connector sharing roles where applicable and source connectivity. Log destinations need explicit bucket/log-group permissions, encryption, receiving boundary and retention. This resource does not enroll an SSM node, install a replication agent or validate source BIOS identity.':type.endsWith('::LaunchConfigurationTemplate')?'Launch configuration template: this is account-level configuration and creates an EC2 launch template. Inventory existing account defaults and affected future source configurations before any change. Review stopped/started disposition, public/private addressing, boot mode, right-sizing, disk performance, BYOL rights, KMS access and every SSM post-launch action/document/version/parameter. Actions can execute code during future test/cutover; removing the stack cannot reverse those effects. This is not the per-source MGN source-binding file and must not replace its identity guards.':'Network migration definition: review the exact source exports in S3, export freshness/coverage, supported source format, single-account bucket ownership, access/encryption and target output handling. Review target topology/CIDRs and overlapping address space with the network owner. This only defines a migration; network analysis, generated templates, IAM/StackSets and network deployment remain independent reviewed steps. MULTI_ACCOUNT and cross-account source buckets are unqualified here, not silently enabled.';
 return '# MGN native setup: '+type+'\n\n'+specific+'\n\n1. Read NATIVE-SETUP.json and template.json. Confirm the real approved account and region using an owner-operated `aws sts get-caller-identity` and your selected AWS CLI region/profile. No credential is embedded or fetched by this export. The CloudFormation Condition only suppresses the resource in a mismatched account/region: it does not authenticate the caller, prove IAM permissions or authorize data handling.\n2. Resolve dependency/IAM, classification, residency, transfer, encryption, logging/retention and product/architecture decisions. These two commercial recipe regions are locally qualified scope, not a claim that other regions or government/classified boundaries are supported or approved.\n3. With separate owner authorization, validate the template and create/review a CloudFormation change set. Confirm its account/region, replacement/deletion effects, roles, dependencies and costs before any execution. This tool does not execute a change set, deploy, discover dependencies or run network/source/SSM commands. Retain policies preserve resources but do not guarantee recovery.\n4. After an approved deployment, inspect the exact created resource and relevant downstream configuration. Preserve prior defaults/source exports and tested recovery procedures; reconcile drift before an update. Deleting this template or a stack is not an application rollback.\n5. Keep MGN bootstrap, source-bound replication, isolated pilot, cutover, rollback and finalization as their separate guarded workflows. Native setup does not establish migration readiness, ATO, live source identity or application acceptance. Enter actual SSM, S3, logs, KMS, EC2/network/transfer and operations rates separately in TCO; no prices or savings are inferred.\n\nReferences:\n- https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_mgn.CfnConnector.html\n- https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_mgn.CfnLaunchConfigurationTemplate.html\n- https://docs.aws.amazon.com/cdk/api/v2/docs/aws-cdk-lib.aws_mgn.CfnNetworkMigrationDefinition.html\n- https://docs.aws.amazon.com/mgn/latest/APIReference/API_CreateNetworkMigrationDefinition.html\n';
}
