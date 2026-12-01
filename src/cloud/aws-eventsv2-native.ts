import type {Blueprint, BlueprintInput} from '../kit/blueprint.ts';
import {error, type Finding} from '../core/findings.ts';
export const EVENTS_V2_US_REGIONS=['us-east-1','us-east-2','us-west-2'] as const;
export const EVENTS_V2_TYPES=['EventBus','Subscriber','EventSource','ResourcePolicy'].map(name=>'AWS::EventsV2::'+name);

/** Real EventsV2 resources, separate from Classic AWS::Events rules and buses. */
export function withEventsV2Setup(source:Blueprint,type:string):Blueprint{
 const bus=type==='AWS::EventsV2::EventBus',subscriber=type==='AWS::EventsV2::Subscriber';
 return {...source,description:'Enhanced Custom Event Bus (V2), not Custom Event Bus - Classic. Initial qualified generation scope: Virginia, Ohio and Oregon. No event is published by local generation.',
  get inputs(){
   if(!source.inputs.length)return source.inputs;
   const inputs:BlueprintInput[]=source.inputs.filter(input=>type!=='AWS::EventsV2::EventSource'||input.id!=='Details').map(input=>bus&&input.id==='StorageConfiguration'?{id:'events_retention_days',label:'Event retention (days)',control:'number',default:1,min:1,max:365,hint:'Every accepted event is retained; storage charges and data handling must be approved.'}:subscriber&&input.id==='State'?{...input,default:'STOPPED',hint:'STOPPED creates a paused subscriber. RUNNING can deliver retained/new events and invoke target actions when deployed.'}:subscriber&&input.id==='StartingPosition'?{...input,default:'LATEST',hint:'LATEST skips earlier events. POINT_IN_TIME requires an explicit approved replay boundary.'}:input);
   return [...inputs,{id:'events_approved',label:'Owner approved account/region, retained event data, ingestion or target actions, access policy and charges',control:'select' as const,default:'false',options:[{value:'false',label:'Not recorded'},{value:'true',label:'Approved for this configuration'}]}];
  },
  build(values,name){
   const findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.eventsv2.'+path,message,{path}));
   const region=String(values.aws_region??'');
   if(!(EVENTS_V2_US_REGIONS as readonly string[]).includes(region))reject('aws_region','Use us-east-1, us-east-2 or us-west-2 in this initial Custom Event Bus V2 workflow. Classic endpoint presence does not establish V2 availability; California and GovCloud are not qualified here.');
   if(values.events_approved!=='true'&&values.events_approved!==true)reject('events_approved','Record approval for actual retention, ingestion/delivery effects, access and charges.');
   const configured={...values};
   if(String(values.Description??'').length>512||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(String(values.Description??'')))reject('Description','Use at most 512 characters without control characters.');
   const object=(key:string):Record<string,unknown>|undefined=>{
    try{const value=JSON.parse(String(values[key]??''));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{reject(key,'Enter a JSON object for '+key+'.');return undefined;}
   };
   if(type!=='AWS::EventsV2::ResourcePolicy'&&!/^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/.test(String(values.Name??'')))reject('Name','Use 1–256 letters/digits/period/underscore/hyphen, starting with a letter or digit.');
   if(!bus){
    const arn=String(values.EventBusArn??'');
    const parsed=/^arn:aws:events:([a-z]{2}-[a-z]+-[1-9]):[0-9]{12}:event-busv2\/[A-Za-z0-9][A-Za-z0-9._-]{0,255}\/[a-z0-9]{25}$/.exec(arn);
    if(!parsed||parsed[1]!==region)reject('EventBusArn','Use the actual returned V2 bus ARN in the selected region, including its 25-character generated identifier. A Classic bus ARN is not interchangeable. Cross-account buses require separately verified sharing/permissions.');
   }
   if(bus){
    const days=String(values.events_retention_days??'').trim(),number=Number(days);
    if(!days||!Number.isInteger(number)||number<1||number>365)reject('events_retention_days','Choose 1–365 whole days of event retention.');
    configured.StorageConfiguration=JSON.stringify({RetentionPeriodInDays:number});
   }
   if(subscriber){
    if(!['STOPPED','RUNNING'].includes(String(values.State??'')))reject('State','Choose STOPPED or RUNNING explicitly. Creating a RUNNING subscriber can invoke its target.');
    const invoke=object('InvokeConfiguration');
    if(invoke){
     const role=typeof invoke.RoleArn==='string'?/^arn:aws:iam::([0-9]{12}):role\/.+$/.exec(invoke.RoleArn):null;
     if(!role)reject('InvokeConfiguration','Use an exact delivery role ARN. Its owner, trust and permissions must be verified separately.');
     const target=typeof invoke.TargetArn==='string'?/^arn:aws:[^:]+:[^:]*:([0-9]{12}):.+$/.exec(invoke.TargetArn):null;
     const universal=typeof invoke.TargetArn==='string'&&/^arn:aws:events:::aws-sdk:[a-z0-9-]+:[A-Za-z0-9]+$/.test(invoke.TargetArn);
     if(!target&&!universal)reject('InvokeConfiguration','Use an exact supported target ARN or documented universal API target ARN.');
     if(target&&role&&target[1]!==role[1])reject('InvokeConfiguration','The target and delivery role must belong to the subscriber account; a shared bus does not permit a foreign target.');
     if(Object.keys(invoke).filter(key=>key.endsWith('Parameters')).length>1)reject('InvokeConfiguration','Use at most one target parameter block matching the actual target type.');
    }
    if(String(values.FilterConfiguration??'').trim()){
     const filter=object('FilterConfiguration');
     if(filter){const filters=filter.Filters;
      if(!Array.isArray(filters)||!filters.length||filters.length>3)reject('FilterConfiguration','Supply 1–3 filters with unique DATA, METADATA or SYSTEM_METADATA scopes, or omit the configuration to match all events.');
      else{const scopes=new Set();for(const entry of filters){if(!entry||typeof entry!=='object'||!['DATA','METADATA','SYSTEM_METADATA'].includes(entry.Scope)||scopes.has(entry.Scope)||typeof entry.Pattern!=='string'||!entry.Pattern.trim()){reject('FilterConfiguration','Filters require unique supported scopes and nonempty JSON pattern strings.');break;}scopes.add(entry.Scope);try{const pattern=JSON.parse(entry.Pattern);if(!pattern||typeof pattern!=='object'||Array.isArray(pattern))throw Error();}catch{reject('FilterConfiguration','Each filter Pattern must contain a JSON object encoded as a string.');}}}
     }
    }
    if(values.StartingPosition==='POINT_IN_TIME'){
     const point=object('PointInTimeConfiguration');
     if(point&&point.PointType==='TIMESTAMP'&&(!Number.isSafeInteger(point.StartingPoint)||Number(point.StartingPoint)<0))reject('PointInTimeConfiguration','TIMESTAMP needs a nonnegative whole Unix-seconds StartingPoint; independently check it is within current bus retention.');
     if(point&&point.PointType!=='TIMESTAMP'&&point.PointType!=='HORIZON')reject('PointInTimeConfiguration','Choose TIMESTAMP or HORIZON.');
    }else if(String(values.PointInTimeConfiguration??'').trim())reject('PointInTimeConfiguration','Point-in-time settings require POINT_IN_TIME starting position.');
   }
   if(type==='AWS::EventsV2::EventSource'){
    if(values.Details!==undefined&&values.Details!=='')reject('Details','Webhook URL and secret ARN are generated read-only outputs, not deployment inputs. Treat the returned webhook URL as a credential; do not paste it into templates or reports.');
    if(String(values.Name??'').startsWith('aws.'))reject('Name','The aws. event-source name prefix is reserved.');
    const config=object('Configuration');
    if(config&&Object.keys(config).filter(key=>['AwsServiceEventsConfiguration','PartnerEventsConfiguration','WebhookEventsConfiguration'].includes(key)).length!==1)reject('Configuration','Configure exactly one AWS-service, partner or webhook event source; qualify its ingestion permissions and authentication separately.');
    if(config?.WebhookEventsConfiguration){
     const webhook=config.WebhookEventsConfiguration as Record<string,unknown>,auth=webhook.AuthConfiguration;
     if(!auth||typeof auth!=='object'||Array.isArray(auth)||Object.keys(auth).filter(key=>['StaticTokenAuthConfiguration','BasicHttpAuthConfiguration','HmacAuthConfiguration'].includes(key)).length!==1)reject('Configuration','A webhook requires exactly one static-token, Basic HTTP or HMAC authentication configuration. Do not combine authentication types.');
    }
   }
   if(type==='AWS::EventsV2::ResourcePolicy'){
    const policy=object('PolicyDocument');
    if(policy&&(!policy.Statement||typeof policy.Statement!=='object'||Array.isArray(policy.Statement)&&!policy.Statement.length))reject('PolicyDocument','Supply an actual policy Statement object or nonempty Statement array for review.');
   }
   if(findings.length)return{files:{},findings};
   const result=source.build(configured,name);if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
   return{...result,files:{...result.files,'SERVICE-SETUP.md':guide(region,type),'PLACEMENT.json':JSON.stringify({region,resourceType:type,service:'EventBridge Custom Event Bus V2',publishingPerformed:false},null,2)+'\n'}};
  },
 };
}
function guide(region:string,type:string):string{return`# EventBridge Custom Event Bus V2 setup

Webhook source details (URL and secret ARN) are generated read-only outputs. Treat the returned webhook URL as a credential, including its appearance in stack describe and drift output. Keep webhook credentials out of source control, reports, chat, logs and unsecured exported templates. Select exactly one authentication scheme; let the service generate credentials when supported or use a separately approved secure credential-resolution procedure. Verify generated secret access, provider configuration and rotation independently. This local package does not retrieve or configure a provider's credentials.

1. Review ${type} in template.json and the selected ${region} placement. These are AWS::EventsV2 resources. AWS::Events bus/rule templates and the existing classic Lambda-rule workflow do not create this new bus/subscriber model. SDK client EventBridgeV2 and CLI eventsv2 use eventsv2 endpoints, but IAM actions and the service principal remain events: and events.amazonaws.com. No API, publish, ingestion or delivery operation runs during local generation.
2. Confirm the deploying account and required permissions before an owner-reviewed CloudFormation change set in ${region}. This initial workflow qualifies only the three documented US launch regions, not every Classic region, GovCloud or a classified boundary. Confirm actual civilian/DoD/State receiving boundary, authorization/product evidence, event content/metadata, keys, logs, retention, transfer and support access before deployment. The owner approval field records a decision; it does not grant cloud permissions or an ATO.
3. A new bus requires a unique name. Retention is explicitly 1–365 days. Omitting a customer key uses AWS-owned encryption; if selecting a customer key, independently verify region, owner, state, supported key type, grants and key policy. Creation is asynchronous: wait for DescribeEventBus ACTIVE before adding sources/subscribers or publishing. Use the actual returned event-busv2/name/generated-id ARN; never construct its identifier or substitute a Classic ARN. Key failures can leave CREATE_FAILED or UPDATE_FAILED; inspect the reason and preserve the prior usable key while recovering.
4. A subscriber needs an existing ACTIVE V2 bus, one target and an existing delivery role in the subscriber's account. Verify target/role ownership, role trust, scoped target and DLQ write permissions, iam:PassRole, target resource policy and any bus resource sharing separately. A shared cross-account bus requires separate owner and consumer authorization. The generated form defaults the subscriber to STOPPED; RUNNING can deliver events or invoke universal AWS API targets with real side effects. Readiness does not prove the target exists or is reachable. Confirm delivery at the actual target in an approved pilot.
5. Omitted filters match all events. Scope filters are combined with AND, and a scope cannot appear twice. DATA matches the payload; METADATA and SYSTEM_METADATA refer to different fields. PutEvents and PutRawEvents envelopes differ. Test actual permitted sample payloads and transformations locally/in the approved boundary, then verify real target acceptance; this generator neither evaluates JSONata nor sends samples. Universal target input and role actions need a separate exact operation/data-impact review.
6. LATEST starts at new events and skips earlier retained history. POINT_IN_TIME/HORIZON replay can redeliver data; a timestamp must be inside the actual current retention window. Qualify event-group ordering, target FIFO requirements/deduplication IDs, consumer idempotency, target batching limits, retry budgets, DLQ retention/encryption/access and monitoring. Pausing a subscriber does not stop bus retention or costs. Event sources can ingest AWS, partner or webhook events; approve each origin, authentication/secret storage, schema and automatic ingestion before creating it. Do not paste credentials or event bodies into templates/settings.
7. ResourcePolicy changes access on an existing bus. Review the exact principal/account/organization, actions, resource ARN and conditions. The generator validates schema, not effective IAM authorization or whether a policy is suitably narrow. Use supported managed secret references rather than plaintext credentials and inspect exported files before sharing them.
8. Review replacement and retention behavior before executing a change set. Subscriber name, bus, target, ordering and starting-position changes can replace the resource. A delete-before-create gap with LATEST loses the intervening events; a staged overlap or retained replay can instead produce duplicates. Plan the actual consumer checkpoint and idempotency strategy. Retain policies keep resources and continuing charges after stack deletion. Deletion/revocation of shared subscribers/sources and bus cleanup require separate owner authorization; no deletion runs here.
9. Existing Classic publishers, rules and targets are not migrated automatically. Build and test a distinct publisher/subscriber client, event-format translation, filters, IAM and replay/cutover/rollback plan. Compare delivery evidence, errors and duplicates before changing production publishers. Do not treat a template or ACTIVE bus as a completed application migration.
10. Obtain current regional V2 pricing based on data transferred and retained storage, plus target actions, KMS, logs, DLQ, replay and network charges. Classic per-event example pricing is not a V2 quote. Enter the actual dimensions in the separate TCO model; this package inserts no prices and promises no savings.

https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-cloudformation.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-names.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-create.html
https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-custom-bus-subscribers.html
https://aws.amazon.com/about-aws/whats-new/2026/09/eventbridge-relaunches-custom-event-buses/
`;}
