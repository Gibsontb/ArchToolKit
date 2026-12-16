import{parseUniqueJson}from'../core/strict-json.js';
import{withOpenSearchNativeExpert,OPENSEARCH_NATIVE_TYPES}from'./aws-opensearch-native-expert.js';
import{withKinesisExpert,KINESIS_EXTRA_NATIVE}from'./aws-kinesis-expert.js';
import{withFirehoseNative,FIREHOSE_NATIVE_TYPE}from'./aws-firehose-native.js';
import{withEfsExpert,EFS_NATIVE_TYPES}from'./aws-efs-expert.js';
import{withPrivateCaNativeExpert,PRIVATECA_NATIVE_TYPES}from'./aws-privateca-native-expert.js';
import{withCodeStarNative,CODESTAR_EXTRA_NATIVE_TYPES,MODERN_CODECONNECTIONS_NATIVE_TYPES}from'./aws-codestar-expert.js';
import{withSqsNative,SQS_NATIVE_TYPES}from'./aws-sqs-expert.js';
                                                                  
import{withAccessAnalyzerNative,ACCESS_ANALYZER_NATIVE_TYPES}from'./aws-access-analyzer-expert.js';
import{withAppflowNative,APPFLOW_NATIVE_TYPES}from'./aws-appflow-expert.js';
import{withCloudhsmNative,CLOUDHSM_NATIVE_TYPE}from'./aws-cloudhsm-expert.js';
import{withInfraRetentionNative}from'./aws-infra-retention-native.js';
import{withResourceGroupsNative,RESOURCEGROUPS_NATIVE_TYPES}from'./aws-resourcegroups-native.js';
import{withPipesRegionNative,PIPES_REGION_NATIVE_TYPES}from'./aws-pipes-region-switch-expert.js';
import {withProfilerNativeSetup} from './aws-profiler-native.js';
import {withMonitoringNativeSetup} from './aws-monitoring-native.js';
import {withDlmNativeSetup} from './aws-dlm-native.js';
import {withCoreExpertNative} from './aws-core-expert-native.js';
import {withDatabaseWorkflowNative} from './aws-database-workflow-native.js';
import {DATABASE_WORKFLOW_NATIVE_TYPES} from '../terraform/aws-database-workflow-contracts.js';
import {CORE_EXPERT_NATIVE_TYPES} from '../terraform/aws-core-expert-contracts.js';
import {withConnectRuleSetup} from './aws-connect-rule-native.js';
import {withChimeMessagingSetup,CHIME_MESSAGING_TYPES} from './aws-chime-messaging-native.js';
import {withAgentRegistrySetup} from './aws-agentregistry-native.js';
import {withAgentRegistryRecordSetup} from './aws-agentregistry-record-native.js';
import {withAgentRegistryPublisherSetup} from './aws-agentregistry-publisher-native.js';
import {error} from '../core/findings.js';
import {cfnTypeSchema,isKnownCfnType,loadCfnType,            } from '../editor/cloudformation-schema.js';
import {awsCloudFormation} from '../editor/profiles/aws.js';
                                           
import {withGameLiftStreamsSetup} from './aws-gameliftstreams-native.js';
import {withEventsV2Setup} from './aws-eventsv2-native.js';
import {withConnectCasesSetup} from './aws-connect-cases-service.js';
import{withCasesExpert,CASES_EXPERT_TYPES}from'./aws-cases-expert.js';
import{withDetectiveExpert,DETECTIVE_NATIVE_TYPES}from'./aws-detective-expert.js';
import{withWafNativeExpert,WAF_NATIVE_TYPES}from'./aws-waf-native-expert.js';
import {withIotJobSetup} from './aws-iot-job-service.js';
import {withMgnNativeSetup,MGN_NATIVE_TYPES} from './aws-mgn-native.js';
import {withRefactorSpacesSetup,REFACTOR_NATIVE_TYPES} from './aws-refactor-spaces-native.js';
const RDS_SECRET_PROPERTIES = new Set(['MasterUserPassword','TdeCredentialPassword']);
const DATABASE_SECRET_PROPERTIES                                             ={'AWS::RDS::DBInstance':RDS_SECRET_PROPERTIES,'AWS::RDS::DBCluster':new Set(['MasterUserPassword']),'AWS::DocDB::DBCluster':new Set(['MasterUserPassword']),'AWS::Redshift::Cluster':new Set(['MasterUserPassword'])};
function field(name       ,spec        ,required        )               {
 const code=typeof spec==='string'?spec:spec[0];const choices=typeof spec==='string'?undefined:spec[1];
 return {id:name,label:name+(required?' *':''),control:choices?'select':code==='b'?'select':code==='n'||code==='i'?'number':code.startsWith('a:')||code.startsWith('o:')||code==='j'?'textarea':'text',
 ...(choices?{options:choices.map(value=>({value,label:value})),blankLabel:'Choose a value'}:code==='b'?{options:[{value:'true',label:'True'},{value:'false',label:'False'}],blankLabel:'Leave unset'}:{}),
 hint:required?'Required by the CloudFormation resource schema':'Optional; blank omits this property',
 ...(code.startsWith('a:')||code.startsWith('o:')||code==='j'?{help:'Enter JSON. Nested required fields and types are validated against the resource schema.'}:{}),section:required?undefined:'Optional properties'};
}
export function awsCloudFormationBuild(type       )                    {
 if(!isKnownCfnType(type))return undefined;
 const secretProperties=DATABASE_SECRET_PROPERTIES[type]??new Set        ();
 const blueprint          ={id:'cfn:'+type,label:type,description:'Configure this AWS CloudFormation resource using its registry schema. Existing dependencies must be supplied as resource identifiers or intrinsic references.',emits:[type],load:()=>loadCfnType(type),
 get inputs(){const schema=cfnTypeSchema(type);if(!schema)return [];return Object.entries(schema.p).filter(([name])=>!schema.ro?.includes(name)).sort(([a],[b])=>Number(schema.r?.includes(b)??false)-Number(schema.r?.includes(a)??false)).map(([name,spec])=>{const input=field(name,spec,schema.r?.includes(name)??false);return secretProperties.has(name)?{...input,placeholder:'{"Ref":"ReviewedPassword"}',hint:(name==='TdeCredentialPassword'?'Legacy/deprecated TDE property; confirm current compatibility. ':'')+'Secret: JSON Ref creates a NoEcho parameter with no default, or use a supported dynamic secret reference.',help:'Supply parameter values through your approved deployment secret handling. Never paste a password.'}:input;});},
 build(values)                               {const schema=cfnTypeSchema(type);if(!schema)throw Error('Load the resource schema first');const properties                    ={};const findings=[];const secretParameters                    ={};
 for(const [name,spec] of Object.entries(schema.p)){
  if(schema.ro?.includes(name))continue;const raw=values[name];if(raw===undefined||raw==='')continue;const code=typeof spec==='string'?spec:spec[0];
  if(secretProperties.has(name)){
   const text=String(raw).trim();let ref        ;try{ref=parseUniqueJson(text);}catch{/* A dynamic reference is text, not JSON. */}
   if(ref&&typeof ref==='object'&&!Array.isArray(ref)&&Object.keys(ref).length===1&&'Ref'in ref&&typeof ref.Ref==='string'&&/^[A-Za-z][A-Za-z0-9]{0,254}$/.test(ref.Ref)&&!ref.Ref.startsWith('AWS')&&ref.Ref!=='Service'){properties[name]={Ref:ref.Ref};secretParameters[ref.Ref]={Type:'String',NoEcho:true};}
   else if(/^\{\{resolve:secretsmanager:[A-Za-z0-9/_+=.@:-]+:SecretString(?::[A-Za-z0-9_./+=@-]*){0,3}\}\}$/.test(text)||/^\{\{resolve:ssm-secure:[A-Za-z0-9_./-]+(?::[1-9][0-9]*)?\}\}$/.test(text))properties[name]=text;
   else findings.push(error('aws.cfn.secret',name+' requires a JSON Ref to a NoEcho parameter or a supported Secrets Manager/SSM secure dynamic reference. Literal secrets are not exported.',{path:name}));
   continue;
  }
  try{if(code==='b'){if(raw!=='true'&&raw!=='false'&&typeof raw!=='boolean')throw Error('Choose True or False');properties[name]=raw===true||raw==='true';}
  else if(code==='n'||code==='i'){const n=Number(raw);if(!Number.isFinite(n)||(code==='i'&&!Number.isInteger(n)))throw Error('Enter a valid '+(code==='i'?'integer':'number'));properties[name]=n;}
  else if(code.startsWith('a:')||code.startsWith('o:')||code==='j')properties[name]=parseUniqueJson(String(raw))        ;else properties[name]=String(raw);
  }catch(cause){findings.push(error('aws.cfn.input',name+': '+String(cause),{path:name}));}
 }
 if(findings.some(f=>f.code==='aws.cfn.secret'||f.code==='aws.cfn.input'))return{files:{},findings};
 const template={AWSTemplateFormatVersion:'2010-09-09',...(Object.keys(secretParameters).length?{Parameters:secretParameters}:{}),Resources:{Service:{Type:type,DeletionPolicy:'Retain',UpdateReplacePolicy:'Retain',Properties:properties}}};
 findings.push(...(awsCloudFormation.validate?.(template)??[]));
 const secretGuide                      =[...secretProperties].some(name=>properties[name]!==undefined)?{'SECRET-PARAMETERS.md':`# ${type==='AWS::RDS::DBInstance'?'RDS':'Database'} secret parameters\n\nPrefer an approved Secrets Manager or SSM secure dynamic reference when supported for this property. A reference does not authorize access or prove account, region, permissions, service compatibility or rotation readiness. Exporting this package neither reads nor rotates a secret.\n\n${Object.keys(secretParameters).length?'Required deployment parameter: '+Object.keys(secretParameters).join(', ')+'. The template declares String / NoEcho with no Default. Supply its value from your approved secret store through an approved secure deployment pipeline or controlled parameter-entry process.':'The template contains a dynamic secret reference. Ensure the secret exists in the intended account and region and the deployment/service permissions permit its documented use.'}\n\nDo not put secret values in CLI arguments, committed parameter files, defaults, templates, logs or exported packages. Protect deployment artifacts, parameter records, audit evidence and any external infrastructure state under the approved access and retention policy. NoEcho masks parameter display; it is not encryption and does not protect Metadata, Outputs, resource identifiers or arbitrary logs. Keep the secret out of those locations.\n\ncfn-lint W1011 recommends dynamic references for secret properties. A reviewed NoEcho parameter is an explicit fallback, not proof that the recommendation or your organization's secret-handling requirements have been satisfied. A secret version change alone does not establish a database password-rotation workflow. Review the change set and service-specific recovery process before deployment.\n\nReferences:\n- https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/parameters-section-structure.html\n- https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/dynamic-references.html\n`}:{};
 if(type==='AWS::RDS::DBInstance'&&properties.TdeCredentialPassword!==undefined&&secretGuide['SECRET-PARAMETERS.md'])secretGuide['SECRET-PARAMETERS.md']+='\nTdeCredentialPassword is a legacy/deprecated property in the cached registry schema. Confirm current engine, resource-provider and deployment compatibility before using it; this secret-reference guard does not establish a new TDE setup workflow. AWS Managed Services has its own stricter Secrets Manager-only ingest requirements.\n\nReferences:\n- https://docs.aws.amazon.com/AmazonRDS/latest/APIReference/API_CreateDBInstance.html\n- https://docs.aws.amazon.com/managedservices/latest/appguide/cfn-author-templates.html\n';
 return {files:{'template.json':JSON.stringify(template,null,2)+'\n',...secretGuide},findings};}
 };
 if(CASES_EXPERT_TYPES.includes(type)){const cases=withCasesExpert(blueprint,type);return type==='AWS::Cases::Domain'?withConnectCasesSetup(cases):cases;}
 if(DETECTIVE_NATIVE_TYPES.includes(type))return withDetectiveExpert(blueprint,type);
 if(OPENSEARCH_NATIVE_TYPES.includes(type))return withOpenSearchNativeExpert(blueprint,type);
 if(WAF_NATIVE_TYPES.includes(type))return withWafNativeExpert(blueprint,type);
 if(type===FIREHOSE_NATIVE_TYPE)return withFirehoseNative(blueprint);
 if(SQS_NATIVE_TYPES.includes(type))return withSqsNative(blueprint,type);
 if(RESOURCEGROUPS_NATIVE_TYPES.includes(type))return withResourceGroupsNative(blueprint,type);
 if(CODESTAR_EXTRA_NATIVE_TYPES.includes(type)||MODERN_CODECONNECTIONS_NATIVE_TYPES.includes(type))return withCodeStarNative(blueprint,type);
 if(ACCESS_ANALYZER_NATIVE_TYPES.includes(type))return withAccessAnalyzerNative(blueprint,type);
 if(PRIVATECA_NATIVE_TYPES.includes(type))return withPrivateCaNativeExpert(blueprint,type);
 if(KINESIS_EXTRA_NATIVE.includes(type))return withKinesisExpert(blueprint,type);
 if(EFS_NATIVE_TYPES.includes(type))return withEfsExpert(blueprint,type);
 if(APPFLOW_NATIVE_TYPES.includes(type))return withAppflowNative(blueprint,type);
 if(type===CLOUDHSM_NATIVE_TYPE)return withCloudhsmNative(blueprint);
 if(PIPES_REGION_NATIVE_TYPES.includes(type))return withPipesRegionNative(blueprint,type);
 if(type==='AWS::Rbin::Rule')return withInfraRetentionNative(blueprint);
 if(DATABASE_WORKFLOW_NATIVE_TYPES.includes(type))return withDatabaseWorkflowNative(blueprint,type);
 if(CORE_EXPERT_NATIVE_TYPES.includes(type))return withCoreExpertNative(blueprint,type);
 if(type==='AWS::CodeGuruProfiler::ProfilingGroup')return withProfilerNativeSetup(blueprint);
 if(type==='AWS::DLM::LifecyclePolicy')return withDlmNativeSetup(blueprint);
 if(type==='AWS::InternetMonitor::Monitor'||type==='AWS::ApplicationInsights::Application')return withMonitoringNativeSetup(blueprint,type);
 return type==='AWS::Connect::Rule'?withConnectRuleSetup(blueprint):REFACTOR_NATIVE_TYPES.includes(type                                        )?withRefactorSpacesSetup(blueprint,type):MGN_NATIVE_TYPES.includes(type                                   )?withMgnNativeSetup(blueprint,type):type==='AWS::IoT::Job'?withIotJobSetup(blueprint):type==='AWS::IoT::JobTemplate'?withIotJobSetup(blueprint,'template'):type==='AWS::Cases::Domain'?withConnectCasesSetup(blueprint):type.startsWith('AWS::GameLiftStreams::')?withGameLiftStreamsSetup(blueprint,type):type.startsWith('AWS::EventsV2::')?withEventsV2Setup(blueprint,type):CHIME_MESSAGING_TYPES.includes(type)?withChimeMessagingSetup(blueprint,type):type==='AWS::AgentRegistry::Registry'?withAgentRegistrySetup(blueprint):type==='AWS::AgentRegistry::RegistryRecord'?withAgentRegistryRecordSetup(blueprint):type==='AWS::AgentRegistry::Publisher'?withAgentRegistryPublisherSetup(blueprint):blueprint;
}
