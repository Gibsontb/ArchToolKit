                                                                  
import {error,            } from '../core/findings.js';
export const AGENTREGISTRY_US_REGIONS=['us-east-1','us-east-2','us-west-2']         ;
/** Qualified initial registry creation lane; record approval/invocation remains separate. */
export function withAgentRegistrySetup(source          )          {
 return {...source,
  get inputs(){return source.inputs.map((input)               =>input.id==='AuthorizerType'?{...input,default:'AWS_IAM'}:input.id==='ApprovalConfiguration'?{id:'registry_approval',label:'Submitted record approval',control:'select',default:'MANUAL',options:[{value:'MANUAL',label:'Manual curator review'},{value:'APPROVE_ALL',label:'Automatically approve every submission'}],hint:'Automatic approval publishes submitted records to discovery without a curator review.'}:input);},
  build(values,name){
   const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.agentregistry.'+path,message,{path}));
   const region=String(values.aws_region??'');
   if(!(AGENTREGISTRY_US_REGIONS                     ).includes(region))reject('aws_region','This initial workflow qualifies Virginia, Ohio and Oregon only. Other documented commercial regions require separate qualification; AgentCore availability alone does not establish Agent Registry support or workload authorization.');
   if(!/^[A-Za-z0-9][A-Za-z0-9_./-]{0,63}$/.test(String(values.Name??'')))reject('Name','Use 1–64 letters, digits, underscore, period, slash or hyphen, starting with a letter or digit.');
   if(!['MANUAL','APPROVE_ALL'].includes(String(values.registry_approval??'')))reject('registry_approval','Choose manual review or explicit automatic approval.');
   const auth=String(values.AuthorizerType??'');
   if(!['AWS_IAM','CUSTOM_JWT'].includes(auth))reject('AuthorizerType','Choose AWS IAM or custom JWT explicitly.');
   if(auth==='AWS_IAM'&&String(values.DiscoveryConfiguration??'').trim())reject('DiscoveryConfiguration','IAM discovery does not use custom-JWT authorizer configuration; remove the conflicting settings.');
   if(auth==='CUSTOM_JWT'){
    try{
     const config=JSON.parse(String(values.DiscoveryConfiguration??'')),jwt=config?.AuthorizerConfiguration?.CustomJWTAuthorizer;
     if(!jwt||!['AllowedAudience','AllowedClients','AllowedScopes','CustomClaims'].some(key=>Array.isArray(jwt[key])&&jwt[key].length))throw Error();
     const url=new URL(String(jwt.DiscoveryUrl??''));if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error();
    }catch{reject('DiscoveryConfiguration','Custom JWT requires an HTTPS discovery URL and at least one nonempty audience, client, scope or custom-claim restriction. Independently qualify the issuer, token validation and intended access.');}
   }
   const enabled=values.AutoDetectionEnabled!==undefined&&values.AutoDetectionEnabled!=='',scope=values.AutoDetectionScope!==undefined&&values.AutoDetectionScope!=='';
   if(enabled||scope){if(!enabled||!scope||!['true','false'].includes(String(values.AutoDetectionEnabled))||values.AutoDetectionScope!=='ORGANIZATION')reject('AutoDetectionEnabled','Specify both an explicit true/false auto-detection setting and ORGANIZATION scope. Removing the properties does not turn off existing detection; true does not prove ACTIVE organization status.');}
   if(values.EncryptionConfiguration!==undefined&&values.EncryptionConfiguration!=='')try{
    const config=JSON.parse(String(values.EncryptionConfiguration)),key=/^arn:aws:kms:([^:]+):([0-9]{12}):key\/[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.exec(String(config?.KmsKeyArn??''));
    if(!key||key[1]!==region)throw Error();
   }catch{reject('EncryptionConfiguration','Specify a customer-managed key ARN with a UUID key ID in the registry region. Aliases and multi-Region keys are not supported here. Independently verify the same actual account, symmetric encryption key, enabled state, key policy, grants and service role. Encryption configuration changes replace the registry.');}
   if(values.CustomMetadataSchemaConfiguration!==undefined&&values.CustomMetadataSchemaConfiguration!=='')try{
    const config=JSON.parse(String(values.CustomMetadataSchemaConfiguration));if(!config||typeof config!=='object'||Array.isArray(config))throw Error();
    const parseSchema=(raw        )=>{if(typeof raw!=='string')throw Error();const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();};
    if(config.DefaultSchema!==undefined)parseSchema(config.DefaultSchema);
    if(config.RecordTypeSchemaOverrides!==undefined){const overrides=config.RecordTypeSchemaOverrides;if(!Array.isArray(overrides)||overrides.length>5||new Set(overrides.map(record=>record?.RecordType)).size!==overrides.length)throw Error();for(const override of overrides)parseSchema(override?.Schema);}
   }catch{reject('CustomMetadataSchemaConfiguration','Supply JSON-object schema text for the default and each per-type override, with at most five unique record-type overrides. Verify supported property types and additive-only evolution against the actual current registry schema separately.');}
   if(findings.length)return{files:{},findings};
   const result=source.build({...values,ApprovalConfiguration:JSON.stringify({AutoApprovalRules:values.registry_approval==='APPROVE_ALL'?['APPROVE_ALL']:[]})},name);
   if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
   return{...result,files:{...result.files,'PLACEMENT.json':JSON.stringify({region,resourceType:'AWS::AgentRegistry::Registry',recordSubmissionPerformed:false},null,2)+'\n','SERVICE-SETUP.md':guide(region)}};
  },
 };
}
function guide(region       ){return `# AWS Agent Registry setup

1. Review template.json, actual account and ${region}. Generation creates no registry, identity, record, discovery request or invocation. Confirm owner, classification, approved civilian/DoD/State boundary, agency product/architecture decisions, data residency, metadata, descriptions, schemas, secrets, logs and current offering authorization. Registry/AgentCore region presence is not a workload ATO. Review geographic cross-region inference and service processing terms before placing regulated descriptors or skill packages in a registry.
2. Inventory any preview registry before creating a replacement. The current agent-registry namespace replaced the preview bedrock-agentcore registry namespace; preview support ended October30,2026. Follow the documented migration guide for endpoints, SDK/CLI, IAM, registry/record IDs, approval states and application integration. Setup reuse does not move old records or make old ARNs interchangeable. AgentCore Runtime/Gateway are separate resources.
3. Review IAM/service-linked-role and workload-identity prerequisites and actual charges. Validate the template with approved tooling, then review an actual CloudFormation change set before applying. Both registry and record forms use retained resources; assess replacement, ownership, ongoing cost and eventual disposition separately. This local template does not validate effective permission, resource existence, quotas or live deployment.
4. AWS_IAM is the initial discovery authorization choice; scope control-plane and data-plane permissions separately. CUSTOM_JWT requires the approved HTTPS issuer discovery URL and audience/client/scope/custom-claim restrictions; multiple configured restrictions are all checked. Qualify issuer keys, token expiry, rotation, audience and tenant isolation with positive and negative tests. Authorization type and discovery URL changes have lifecycle restrictions; review replacement and migration rather than assuming an in-place switch.
5. Manual review is the initial record-approval choice. APPROVE_ALL makes every submitted record automatically discoverable; review that policy explicitly. Registry creation creates no record and approves nothing. After READY, curate separately approved MCP/agent/skill/custom descriptors, submit them and independently approve the intended revision. Approval is not authorization to invoke a tool or trust its content.
6. URLs in descriptors can cause metadata retrieval; skill packages, GitHub/OAuth sources, secrets and remote schemas require their own approved access and data handling. Organization auto-detection, trusted access, delegated administration and RAM sharing expand discovery boundaries. They are not configured by the initial form values. If you supply auto-detection or other advanced fields, separately review the actual account/organization prerequisites, every member account, owner and consumer before applying. Advanced schema availability does not establish completed feature qualification. Customer-managed encryption and custom metadata schemas likewise need separate key access, replacement, data classification and schema compatibility review.
   - Organization detection needs enabled and scope together. All-features organization membership, management-account trusted access/service-linked role, delegated administrator and propagation, and the one-active-registry-per-region limit require actual verification. If using a CMK, verify the administrator-account service-linked role before its key policy refers to that principal. True only requests detection; inspect actual AutoDetectionStatus. Explicit false is required to disable; omitting settings is a no-op. Disable before deletion. Detected Runtime/Gateway records can be added, revised or removed as member resources/accounts change; approval, provenance, deprecation and manual record edits need their own tests. This template does not enable Organizations trusted access, register an administrator or prove those prerequisites.
   - Omitted encryption uses an AWS owned key. A supplied customer key must be symmetric, in the actual registry account/region, enabled and permitted, without multi-Region key support. The ARN check does not prove those live properties. Adding/removing/changing encryption replaces the registry; retained original records are not automatically copied into its replacement. Review actual change sets, key retention and consumers before applying.
   - Metadata schemas support service-defined string/enum/URI and boolean properties. Validate schema semantics and each destination record key. Changes must be additive: do not remove fields or enum values or change types. Parsing JSON does not establish valid schema evolution against an existing registry.
7. Test actual create/readiness, least-privilege management, record revision/approval visibility, discovery/search and allowed/denied consumers using synthetic descriptors. MCP or agent invocation can perform application actions; never equate registry discovery with permission to run them. This package implements no discovery client, record transfer or invocation.
8. Pilot migration with approved metadata, verify record counts/revisions/ownership/approval and access, update consumers in a controlled wave, document rollback, and retain the source until acceptance and disposition approval. Verify actual billing and audit coverage; do not assume registration deploys the underlying agent or avoids its charges.

Primary references:
- https://docs.aws.amazon.com/agent-registry-control/latest/APIReference/Welcome.html
- https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/registry-get-started.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-agentregistry-registry-approvalconfiguration.html
- https://aws.amazon.com/about-aws/whats-new/2026/10/aws-agent-registry-four-regions/
- https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/registry-organizations.html
`;}
