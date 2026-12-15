import type {Blueprint,BlueprintInput} from '../kit/blueprint.ts';
import {withChimeMessagingSetup,CHIME_MESSAGING_TYPES} from './aws-chime-messaging-native.ts';
import {withAgentRegistrySetup} from './aws-agentregistry-native.ts';
import {withAgentRegistryRecordSetup} from './aws-agentregistry-record-native.ts';
import {withAgentRegistryPublisherSetup} from './aws-agentregistry-publisher-native.ts';
import {error} from '../core/findings.ts';
import {cfnTypeSchema,isKnownCfnType,loadCfnType,type CfnSpec} from '../editor/cloudformation-schema.ts';
import {awsCloudFormation} from '../editor/profiles/aws.ts';
import type {Json} from '../editor/doc.ts';
import {withGameLiftStreamsSetup} from './aws-gameliftstreams-native.ts';
import {withEventsV2Setup} from './aws-eventsv2-native.ts';
import {withConnectCasesSetup} from './aws-connect-cases-service.ts';
import {withIotJobSetup} from './aws-iot-job-service.ts';
import {withMgnNativeSetup,MGN_NATIVE_TYPES} from './aws-mgn-native.ts';
import {withRefactorSpacesSetup,REFACTOR_NATIVE_TYPES} from './aws-refactor-spaces-native.ts';
function field(name:string,spec:CfnSpec,required:boolean):BlueprintInput{
 const code=typeof spec==='string'?spec:spec[0];const choices=typeof spec==='string'?undefined:spec[1];
 return {id:name,label:name+(required?' *':''),control:choices?'select':code==='b'?'select':code==='n'||code==='i'?'number':code.startsWith('a:')||code.startsWith('o:')||code==='j'?'textarea':'text',
 ...(choices?{options:choices.map(value=>({value,label:value})),blankLabel:'Choose a value'}:code==='b'?{options:[{value:'true',label:'True'},{value:'false',label:'False'}],blankLabel:'Leave unset'}:{}),
 hint:required?'Required by the CloudFormation resource schema':'Optional; blank omits this property',
 ...(code.startsWith('a:')||code.startsWith('o:')||code==='j'?{help:'Enter JSON. Nested required fields and types are validated against the resource schema.'}:{}),section:required?undefined:'Optional properties'};
}
export function awsCloudFormationBuild(type:string):Blueprint|undefined{
 if(!isKnownCfnType(type))return undefined;
 const blueprint:Blueprint={id:'cfn:'+type,label:type,description:'Configure this AWS CloudFormation resource using its registry schema. Existing dependencies must be supplied as resource identifiers or intrinsic references.',emits:[type],load:()=>loadCfnType(type),
 get inputs(){const schema=cfnTypeSchema(type);if(!schema)return [];return Object.entries(schema.p).filter(([name])=>!schema.ro?.includes(name)).sort(([a],[b])=>Number(schema.r?.includes(b)??false)-Number(schema.r?.includes(a)??false)).map(([name,spec])=>field(name,spec,schema.r?.includes(name)??false));},
 build(values){const schema=cfnTypeSchema(type);if(!schema)throw Error('Load the resource schema first');const properties:Record<string,Json>={};const findings=[];
 for(const [name,spec] of Object.entries(schema.p)){
  if(schema.ro?.includes(name))continue;const raw=values[name];if(raw===undefined||raw==='')continue;const code=typeof spec==='string'?spec:spec[0];
  try{if(code==='b'){if(raw!=='true'&&raw!=='false'&&typeof raw!=='boolean')throw Error('Choose True or False');properties[name]=raw===true||raw==='true';}
  else if(code==='n'||code==='i'){const n=Number(raw);if(!Number.isFinite(n)||(code==='i'&&!Number.isInteger(n)))throw Error('Enter a valid '+(code==='i'?'integer':'number'));properties[name]=n;}
  else if(code.startsWith('a:')||code.startsWith('o:')||code==='j')properties[name]=JSON.parse(String(raw));else properties[name]=String(raw);
  }catch(cause){findings.push(error('aws.cfn.input',name+': '+String(cause),{path:name}));}
 }
 const template={AWSTemplateFormatVersion:'2010-09-09',Resources:{Service:{Type:type,DeletionPolicy:'Retain',UpdateReplacePolicy:'Retain',Properties:properties}}};
 findings.push(...(awsCloudFormation.validate?.(template)??[]));
 return {files:{'template.json':JSON.stringify(template,null,2)+'\n'},findings};}
 };
 return REFACTOR_NATIVE_TYPES.includes(type as typeof REFACTOR_NATIVE_TYPES[number])?withRefactorSpacesSetup(blueprint,type):MGN_NATIVE_TYPES.includes(type as typeof MGN_NATIVE_TYPES[number])?withMgnNativeSetup(blueprint,type):type==='AWS::IoT::Job'?withIotJobSetup(blueprint):type==='AWS::IoT::JobTemplate'?withIotJobSetup(blueprint,'template'):type==='AWS::Cases::Domain'?withConnectCasesSetup(blueprint):type.startsWith('AWS::GameLiftStreams::')?withGameLiftStreamsSetup(blueprint,type):type.startsWith('AWS::EventsV2::')?withEventsV2Setup(blueprint,type):CHIME_MESSAGING_TYPES.includes(type)?withChimeMessagingSetup(blueprint,type):type==='AWS::AgentRegistry::Registry'?withAgentRegistrySetup(blueprint):type==='AWS::AgentRegistry::RegistryRecord'?withAgentRegistryRecordSetup(blueprint):type==='AWS::AgentRegistry::Publisher'?withAgentRegistryPublisherSetup(blueprint):blueprint;
}
