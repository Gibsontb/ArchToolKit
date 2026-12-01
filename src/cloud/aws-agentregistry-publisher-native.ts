import type {Blueprint,BlueprintInput} from '../kit/blueprint.ts';import {error,type Finding} from '../core/findings.ts';
/** Public discovery identity, distinct from a private registry or approving a record. */
export function withAgentRegistryPublisherSetup(source:Blueprint):Blueprint{return{...source,
 get inputs(){if(!source.inputs.length)return source.inputs;return[...source.inputs.map((input):BlueprintInput=>input.id==='Value'?{id:'publisher_domain',label:'Publisher domain',control:'text',hint:'Owned lowercase DNS domain, such as example.com. This creates a public identity after verification.'}:input),{id:'publisher_public_identity_approved',label:'Organization approved creating this public Publisher identity',control:'select' as const,default:'false',options:[{value:'false',label:'Not recorded'},{value:'true',label:'Approved for this domain'}]}];},
 build(values,name){
  const findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.agentregistry-publisher.'+path,message,{path}));
  const region=String(values.aws_region??''),domain=String(values.publisher_domain??'');
  if(region!=='us-east-1')reject('aws_region','This initial Publisher workflow is qualified only for the documented us-east-1 control endpoint. This is not a determination that other registry regions support or prohibit public Publishers.');
  if(domain.length>253||!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain))reject('publisher_domain','Use an owned lowercase DNS domain with at least two labels and at most 253 characters, without URL, path, wildcard or credentials. Ownership must be verified separately.');
  if(values.publisher_public_identity_approved!=='true'&&values.publisher_public_identity_approved!==true)reject('publisher_public_identity_approved','Record organization approval for this public domain identity. This does not approve any record publication.');
  if(findings.length)return{files:{},findings};const result=source.build({...values,Value:JSON.stringify({Domain:domain})},name);if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
  return{...result,files:{...result.files,'PLACEMENT.json':JSON.stringify({region,resourceType:'AWS::AgentRegistry::Publisher',publicIdentityIntent:true,dnsChangesPerformed:false,recordAssociationPerformed:false},null,2)+'\n','SERVICE-SETUP.md':guide(domain)}};
 }
};}
function guide(domain:string){return `# Agent Registry public Publisher setup

1. Confirm the account, domain owner, organization-approved public identity ${domain}, and us-east-1 control endpoint. A Publisher is intended for public discovery across organizations; it is separate from a private registry and from the person who submits records. Apply the actual civilian/DoD/State classification, public-release, architecture/product and authorization decisions before any later record disclosure. DNS ownership does not establish an ATO, tool safety or record release approval.
2. Review template.json and a real CloudFormation change set before deployment. The retained Publisher remains owned/costed after stack deletion or replacement; domain changes replace the resource. Generation makes no AWS or DNS changes, verifies no ownership, and publishes no record.
3. Arrange an authorized DNS administrator before applying. CloudFormation waits in CREATE_IN_PROGRESS for ACTIVE and may time out after36 hours. Stack outputs are unavailable during creation. Find the actual Publisher through ListPublishers and retrieve its challenge through GetPublisher using the documented API permissions; do not fabricate the challenge from the domain.

Read-only lookup after an approved stack starts:

~~~sh
aws agent-registry-control list-publishers --region us-east-1 --query "items[?value.domain=='${domain}'].publisherArn | [0]" --output text
~~~

Use the exact returned ARN with GetPublisher to retrieve status and domainChallenge.recordName/recordValue. An authorized administrator then adds that returned TXT challenge at the DNS provider; preserve unrelated TXT values. This package supplies no DNS-update command. Monitor verification; ValidatePublisher can request an immediate re-check only through a separately reviewed operation. A transient failure is not permission to repeatedly create a Publisher.
4. Verify actual ACTIVE and stack completion, inspect failure reasons, and retain DNS ownership evidence under approved policy. DNS verification proves control of the identifier; it does not grant the service access to your domain, DNS zone or agent. Monitor verification continuity and investigate FAILED/SUSPENDED states rather than treating creation as permanent authorization.
5. Record association is a separate public-release workflow. It needs an approved record, ACTIVE Publisher, explicit owner authorization and separate association/curator decisions. This template does not associate, submit, approve, search for or invoke any record/tool. Hosting, routing, authentication and service charges remain separate.
6. For replacement or migration, inventory domains, Publisher/record association IDs and consumers, plan verification and rollback, and review public identifiers and retained resources. Do not delete DNS evidence, disassociate records or remove an old Publisher without its approved disposition plan.

Primary references:
- https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/registry-publishers.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-agentregistry-publisher.html
- https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-agentregistry-publisher-identifier.html
`;}
