import type {Blueprint} from '../kit/blueprint.ts';
import {error} from '../core/findings.ts';
export const CHIME_MESSAGING_REGIONS=['us-east-1','eu-central-1'] as const;
export const CHIME_MESSAGING_TYPES=['AppInstance','AppInstanceUser','Channel','ChannelFlow'].map(name=>'AWS::Chime::'+name);
/** Identity/messaging control and data regions differ from Meetings/media availability. */
export function withChimeMessagingSetup(source:Blueprint,type:string):Blueprint{
 return {...source,
  get inputs(){return source.inputs.map(input=>type==='AWS::Chime::Channel'&&input.id==='Privacy'?{...input,default:'PRIVATE'}:input);},
  build(values,name){
   const region=String(values.aws_region??''),findings=[];
   if(!(CHIME_MESSAGING_REGIONS as readonly string[]).includes(region))findings.push(error('aws.chime.messaging-region','Messaging identity and channels require us-east-1 or eu-central-1. Meetings/media endpoint availability does not establish messaging availability.',{path:'aws_region'}));
   if(type!=='AWS::Chime::AppInstance'){
    const app=String(values.AppInstanceArn??''),match=/^arn:aws:chime:([^:]+):([0-9]{12}):app-instance\/([^/\s]+)$/.exec(app);
    if(!match||match[1]!==region)findings.push(error('aws.chime.app-instance','Use the actual existing AppInstance ARN in the selected messaging region.',{path:'AppInstanceArn'}));
    if(type==='AWS::Chime::ChannelFlow'){
     try{
      const processors=JSON.parse(String(values.Processors??''));if(!Array.isArray(processors)||!processors.length)throw Error();
      for(const processor of processors){const lambda=processor?.Configuration?.Lambda,arn=/^arn:aws:lambda:([^:]+):([0-9]{12}):function:[A-Za-z0-9_-]+(?::[A-Za-z0-9_$-]+)?$/.exec(String(lambda?.ResourceArn??''));
       if(!match||!arn||arn[1]!==region||arn[2]!==match[2]||lambda.InvocationType!=='ASYNC')findings.push(error('aws.chime.processor','Each channel processor must use an ASYNC Lambda ARN in the exact AppInstance account and control region. Verify its resource policy and scoped callback permissions separately.',{path:'Processors'}));
      }
     }catch{findings.push(error('aws.chime.processors','Enter a nonempty JSON array of channel processors.',{path:'Processors'}));}
    }
    if(type==='AWS::Chime::Channel'){
    const checkIdentity=(value:unknown,path:string)=>{const arn=String(value??''),prefix=app+'/user/';if(!match||!arn.startsWith(prefix)||!/^[^/\s]+$/.test(arn.slice(prefix.length)))findings.push(error('aws.chime.identity','Use an AppInstanceUser ARN belonging to this exact AppInstance; existence, membership and caller permissions still require verification.',{path}));};
    checkIdentity(values.ChimeBearer,'ChimeBearer');
    for(const key of ['MemberArns','ModeratorArns'])if(values[key]!==undefined&&values[key]!==''){
     try{const list=JSON.parse(String(values[key]));if(!Array.isArray(list))throw Error();for(const value of list)checkIdentity(value,key);}catch{findings.push(error('aws.chime.identities','Enter a JSON array of AppInstanceUser ARNs.',{path:key}));}
    }
    if(!['PUBLIC','PRIVATE'].includes(String(values.Privacy??'')))findings.push(error('aws.chime.privacy','Choose PUBLIC or PRIVATE channel visibility explicitly.',{path:'Privacy'}));
    }
   }
   if(findings.length)return{files:{},findings};
   const result=source.build(values,name);if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
   return{...result,files:{...result.files,'SERVICE-SETUP.md':chimeMessagingGuide(region,type),'PLACEMENT.json':JSON.stringify({region,resourceType:type,service:'Amazon Chime SDK messaging',runtimeCallsPerformed:false},null,2)+'\n'}};
  },
 };
}
function chimeMessagingGuide(region:string,type:string):string{return `# Amazon Chime SDK messaging setup

Selected native resource: ${type}. Control and message-data region: ${region}.
No stack, identity, membership, message, WebSocket session or migration is executed by generation.

1. Confirm the approved AWS account, ${region} data boundary, data owner, classification, residency, retention, legal hold, privacy and actual service/region authorization. A regional endpoint or FIPS label does not establish FedRAMP, DoD impact-level, State DT/APL or workload ATO approval. Include metadata, user identifiers, logs, exports, backups and channel-flow destinations in that boundary.
2. Inventory existing AppInstances and their creation namespace before creating another one. Dedicated identity/messaging APIs differ from the legacy Chime namespace: changing the SDK namespace does not move identities, channels or records. Reuse the approved instance for an existing application. This workflow covers messaging in Virginia and Frankfurt; Meetings/media/GovCloud region lists cannot be substituted.
3. Review template.json and its retained-resource behavior. Validate the actual stack with the approved CloudFormation tooling and review a change set in the chosen account/region. Resolve names, service quotas, permissions, replacement effects and existing-resource ownership before applying it. Local schema generation does not establish successful provider deployment. Retain prevents stack deletion from erasing data; retained resources still require ownership, cost and eventual disposition management.
4. For a new AppInstance, use the actual returned ARN to create approved AppInstanceUsers and narrowly scoped administrative identities through the dedicated Identity APIs. Match application users to stable approved identifiers. Qualify the identity provider and server-issued scoped credentials; never distribute administrative AWS credentials to clients. This template does not create the identity provider, application registration or client credential broker.
5. Before creating a channel, verify the actual ChimeBearer user exists in the same AppInstance and has the required creation privileges. Verify every initial member/moderator identity and intended membership. PRIVATE is the initial visibility choice; explicitly review any PUBLIC channel. A matching ARN proves only syntax/scope, not existence, caller authority or entitlement. Member/moderator/privacy and other create-only property changes can cause replacement; review effects on channel ARN, history and clients before applying changes.
6. Set and verify AppInstance message-retention policy through the supported service/API separately; the AppInstance CloudFormation schema here does not contain retention settings. Channel expiration is not a substitute for message retention or legal hold. Review message content, metadata, redaction/deletion, exports, storage and delivery costs. A ChannelFlow processor Lambda must be in the same account and control region as the AppInstance. Review the messaging.chime.amazonaws.com invocation resource policy scoped by SourceAccount/SourceArn, the function role's chime:ChannelFlowCallback permission, asynchronous processing, fallback behavior, callback timeout, logs and any outbound data. Flow creation does not associate the flow with a channel or implement the processor function; use the actual supported association API and independently test callbacks. Kinesis messaging streams likewise require the control region and separately approved permissions/data handling. AppInstanceUser creation is distinct from administrator grants, application registration and issuing scoped client credentials; explicit AppInstance/user IDs and expiration settings require ownership and lifecycle review.
7. Integrate the dedicated messaging SDK, authenticated connection endpoint, scoped bearer, membership checks and delivery callbacks. Test connect/reconnect, revoked access, pagination, throttling, ordering, duplicate delivery, offline history, redaction/deletion and error handling with synthetic data. A channel template does not implement this client, prove isolation or send a test message.
8. For migration, inventory users/channels/memberships/history and map stable identifiers explicitly. Design authorized extraction/import only where the actual APIs support it; do not assume timestamps, message IDs, attachments, encrypted content or history can be preserved. Pilot with synthetic data, verify counts/integrity/visibility/retention and application acceptance, then schedule controlled cutover, rollback and monitoring. Retain the source under approved policy until acceptance and disposition approval. No automatic copy, deletion, number migration or retired Chime application restoration is provided here.

Primary references:
- https://docs.aws.amazon.com/chime-sdk/latest/dg/sdk-available-regions.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/identity-namespace-migration.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/create-app-instance.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/messaging-architecture.html
- https://docs.aws.amazon.com/chime-sdk/latest/dg/processor-setup.html
`;}
