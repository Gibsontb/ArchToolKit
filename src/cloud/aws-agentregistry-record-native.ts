import type {Blueprint} from '../kit/blueprint.ts';import {error,type Finding} from '../core/findings.ts';
import {AGENTREGISTRY_US_REGIONS} from './aws-agentregistry-native.ts';
const descriptorTypes:Record<string,string[]>={MCP:['McpServer'],AGENT:['A2aAgentCard','Http','Agui'],SKILL:['AgentSkillsDefinition'],CUSTOM:['Custom']};
/** Exact published record schema, explicit destination and descriptor boundary checks. */
export function withAgentRegistryRecordSetup(source:Blueprint):Blueprint{return{...source,
 get inputs(){return source.inputs;},
 build(values,name){
  const findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.agentregistry-record.'+path,message,{path}));
  const region=String(values.aws_region??'');if(!(AGENTREGISTRY_US_REGIONS as readonly string[]).includes(region))reject('aws_region','Use a qualified Virginia, Ohio or Oregon registry region in this initial workflow.');
  const registry=String(values.RegistryId??''),parsed=/^(?:arn:aws:agent-registry:([^:]+):([0-9]{12}):registry\/)?[A-Za-z0-9]{12,16}$/.exec(registry);
  if(!parsed||parsed[1]&&parsed[1]!==region)reject('RegistryId','Specify the exact existing registry ID or same-region registry ARN explicitly. Shared registries require the actual owner ARN and separately verified RAM/owner permissions; no implicit destination is selected.');
  if(!/^[A-Za-z0-9][A-Za-z0-9_./-]{0,254}$/.test(String(values.Name??'')))reject('Name','Use 1–255 permitted name characters, starting with a letter or digit.');
  if(values.RecordVersion!==undefined&&values.RecordVersion!==''&&!/^[A-Za-z0-9.-]{1,255}$/.test(String(values.RecordVersion)))reject('RecordVersion','Use a 1–255 character version containing letters, digits, period or hyphen.');
  try{
   const descriptors=JSON.parse(String(values.Descriptors??''));if(!descriptors||typeof descriptors!=='object'||Array.isArray(descriptors)||Object.keys(descriptors).length!==1)throw Error();
   const key=Object.keys(descriptors)[0]!,descriptor=descriptors[key];
   if(!descriptor||typeof descriptor!=='object'||Array.isArray(descriptor))throw Error();
   const allowed=descriptorTypes[String(values.RecordType??'')];
   if(allowed&&!allowed.includes(key))reject('Descriptors','The selected descriptor does not match this record type. MCP uses McpServer; AGENT uses A2aAgentCard/Http/Agui; SKILL uses AgentSkillsDefinition; CUSTOM uses Custom. Gateway-specific descriptor compatibility still requires service qualification.');
   if(key==='Custom'&&(typeof descriptor.Data!=='string'||!descriptor.Data.trim()))reject('Descriptors','A custom record needs explicit nonempty descriptor Data.');
  }catch{reject('Descriptors','Supply a JSON object containing exactly one typed descriptor object.');}
  if(values.CustomMetadata!==undefined&&values.CustomMetadata!=='')try{
   const metadata=JSON.parse(String(values.CustomMetadata));if(!metadata||typeof metadata!=='object'||Array.isArray(metadata)||Object.values(metadata).some(value=>typeof value!=='boolean'&&(typeof value!=='string'||value.length>128)))throw Error();
  }catch{reject('CustomMetadata','Custom metadata must be a JSON object with boolean or string values of at most 128 characters. Independently validate every key against the actual destination registry schema.');}
  if(findings.length)return{files:{},findings};const result=source.build(values,name);if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
  return{...result,files:{...result.files,'PLACEMENT.json':JSON.stringify({region,resourceType:'AWS::AgentRegistry::RegistryRecord',approvalPerformed:false,invocationPerformed:false},null,2)+'\n','SERVICE-SETUP.md':guide(region)}};
 }
};}
function guide(region:string){return `# Agent Registry record setup

1. Confirm the actual deploying account and ${region}, destination registry owner/ID/ARN, READY state, record-name uniqueness, management permissions and any shared-registry RAM entitlement. This template requires an explicit destination instead of relying on an implicit registry. A syntactically matching ARN/ID does not establish existence, ownership or permission.
2. Review classification, data owner, agency authorization, State DT/product architecture and applicable civilian/DoD receiving boundary. Descriptors, tool schemas, descriptions, skill content, custom metadata, source URLs, OAuth configuration and logs are data. Review geographic cross-region service processing before submission; regional availability is not an ATO or certification for this workload.
3. Select the actual record type and exactly one compatible descriptor. CUSTOM contains Custom.Data; MCP uses McpServer; AGENT uses A2aAgentCard/Http/Agui; SKILL uses AgentSkillsDefinition. Gateway descriptor behavior and all protocol-specific content schemas require separate qualification. Validate the actual descriptor's version/content against the current protocol and service requirements. A valid outer CloudFormation shape does not prove protocol interoperability, tool safety or content trust.
4. Source.FromUrl, HTTP/AG-UI descriptors and OAuth/IAM credential providers can retrieve remote data. Review destinations, redirects, private resources, credentials, role permissions, storage/rotation, content integrity and provider consent before deploying. Generation fetches no descriptor URL, issuer, repository, skill or package. Inline data avoids a descriptor fetch only when no source is configured. Artifact and SynchronizedSource are read-only service outputs in this native schema; skill package and S3/GitHub synchronization configuration require their separate supported workflows and are not implemented here.
5. CustomMetadata keys must exist in the actual registry's custom metadata schema; values are strings up to128 characters or JSON booleans. Review schema changes and retention of existing metadata: removing the property during an update does not necessarily clear service data. Record-version strings and record-type/destination replacement require change-set and consumer compatibility review.
6. Validate template.json with approved tooling and review an actual CloudFormation change set before applying. The template retains the resource on deletion/replacement; assess old record visibility, ownership, charges and eventual disposition. Creation is asynchronous; inspect actual completion/status/errors. Local generation neither creates the record nor proves a deployed provider operation.
7. Inspect the exact revision and the registry's actual approval policy before separately submitting or approving it. APPROVE_ALL registries can publish submitted records without a curator review. Confirm search/discovery sees only the intended approved revision and test denied consumers. This template does not submit/approve a record or invoke an MCP tool, agent or skill. Discovery is not invocation authorization.
8. For migration, inventory record IDs/revisions/owners/descriptors/metadata/approval and consumers, map destination identifiers explicitly, pilot using synthetic metadata, verify counts/content/access/visibility, then perform owner-approved waves with rollback and audit monitoring. Do not assume old preview ARNs, record IDs or approvals transfer. Retain the source until acceptance and approved disposition; no automatic copy, deletion, source authorization or tool execution is provided.

Primary references:
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-agentregistry-registryrecord.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-agentregistry-registryrecord-descriptors.html
- https://docs.aws.amazon.com/agent-registry-control/latest/APIReference/API_CreateRegistryRecord.html
`;}
