import{resolveNewEfsProfile,NEW_EFS_PROFILE_ID}from'../../cloud/aws-new-efs-profile.ts';
import{resolveNewKafkaProfile,NEW_KAFKA_PROFILE_ID}from'../../cloud/aws-new-kafka-profile.ts';import{awsNewKafkaEffectiveSettings}from'../../cloud/aws-kafka-profile-defaults.ts';
import{VDI_PERSONAL_ID,resolveVdiPersonalProfile}from'../../cloud/aws-new-vdi-personal-profile.ts';
import type { Blueprint, BlueprintInput, BlueprintValues } from '../../kit/blueprint.ts';
import type { PatternComponent, Plan, Platform } from '../../multicloud/plan/types.ts';
import { defaultTierPattern } from '../../multicloud/plan/patterns/index.ts';
import { regenerateSynthetic, templateFor } from '../../multicloud/plan/apps/components.ts';
import { findTerraformBlueprint } from '../../terraform/blueprints/index.ts';
import { withPlanBlueprints } from '../../multicloud/plan/generate/terraform.ts';
import { awsMqEffectiveSettings } from '../../cloud/aws-mq-engine-defaults.ts';
import { FILE_SHARE_PROFILE_ID, resolveDefaultFileShareProfile } from '../../cloud/aws-new-file-share-profile.ts';
import { DEFAULT_MESSAGING_PROFILE_ID, resolveDefaultMessagingProfile } from '../../cloud/aws-new-messaging-profile.ts';
import { BATCH_IDS, resolveBatchProfile } from '../../cloud/aws-new-batch-profile.ts';
import { EVENT_IDS, resolveEventProfile } from '../../cloud/aws-new-event-driven-profile.ts';
import { API_PROFILE_ID, resolveDefaultApiProfile } from '../../cloud/aws-new-api-profile.ts';
import { WEB_APP_ARTIFACT_ID, WEB_APP_ARTIFACT_PROFILE, WEB_APP_CACHE_ID, WEB_APP_CACHE_PROFILE, resolveNewWebAppBlueprint, resolveNewWebCacheBlueprint } from '../../cloud/aws-new-webapp-profile.ts';
import { STATIC_PROFILE_ID, resolveNewStaticSite } from '../../cloud/aws-new-static-site-profile.ts';
import { MANAGED_COMPONENT_IDS, resolveManagedComponentBlueprint } from '../../cloud/aws-new-managed-component-profile.ts';
import { componentsOn, updateComponent } from './app-model.ts';

const PREFIX:Record<Platform,string>={aws:'aws',azure:'azure',google:'google',oci:'oci',vmware:'vsphere'};
const DERIVED=new Set(['app','component','criticality','owner','cost_centre','network','landing_zone_source','scope','aws_region','region','account','environment','env','blueprint','tag_standard',WEB_APP_ARTIFACT_PROFILE,WEB_APP_CACHE_PROFILE]);
export const patternSettingIsEditable=(id:string):boolean=>!DERIVED.has(id)&&!id.startsWith('atk_')&&!/^[rp]\./.test(id);
export const credentialSetting=(id:string):boolean=>/(?:password|secret|token|credential|private_key)/i.test(id)&&!/(?:_arn|_id|_var|_ref|_reference)$/i.test(id);

/** The pattern's platform-specific authoring form, not an unrelated raw resource. */
export function patternEditorBlueprint(plan:Plan,appId:string,platform:Platform,c:PatternComponent):Blueprint|undefined{
 const app=plan.apps.find(a=>a.id===appId);if(!app)return;
 const template=templateFor(app.pattern,c.tier,c.workloadType),tier=c.tierPattern??(template?defaultTierPattern(template,platform):undefined);
 const id=c.settings.blueprint?.trim()||(tier?`${PREFIX[platform]}_app_${tier.replace(/[^a-z0-9]+/gi,'_').toLowerCase()}`:'');
 if(!id.startsWith(PREFIX[platform]+'_'))return;
 let bp=withPlanBlueprints()(id);
 // New FSx requires runtime owner variables; the legacy form's example AD is
 // not an effective default of the supported creation profile.
 if(platform==='aws'&&tier==='vdi-service'&&app.pattern==='vdi'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new')bp=resolveVdiPersonalProfile(VDI_PERSONAL_ID,findTerraformBlueprint);
 if(platform==='aws'&&tier==='file-service'&&app.pattern==='file-share'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new')bp=c.settings.service==='efs'?resolveNewEfsProfile(NEW_EFS_PROFILE_ID,findTerraformBlueprint):resolveDefaultFileShareProfile(FILE_SHARE_PROFILE_ID,findTerraformBlueprint);
 if(platform==='aws'&&tier==='managed-kafka'&&['messaging','microservices'].includes(app.pattern??'')&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new')bp=resolveNewKafkaProfile(NEW_KAFKA_PROFILE_ID,findTerraformBlueprint);
 if(platform==='aws'&&tier==='managed-messaging'&&app.pattern==='messaging'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new')bp=resolveDefaultMessagingProfile(DEFAULT_MESSAGING_PROFILE_ID,findTerraformBlueprint);
 if(platform==='aws'&&app.pattern==='event-driven'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new'){
  const profile=tier==='serverless'?EVENT_IDS.serverless:tier==='managed-messaging'?EVENT_IDS.messaging:tier==='object-storage'?EVENT_IDS.storage:undefined;
  if(profile)bp=resolveEventProfile(profile,findTerraformBlueprint);
 }
 if(platform==='aws'&&app.pattern==='batch-pipeline'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new'){
  if(tier==='batch')bp=resolveBatchProfile(BATCH_IDS.job);
  if(tier==='object-storage')bp=resolveBatchProfile(BATCH_IDS.storage);
  if(tier==='workflow')bp={id:'aws_new_batch_workflow_settings',label:'Bound Batch workflow',description:'The pipeline uses a Standard workflow bound to its actual Batch queue and job definition.',inputs:[{id:'type',label:'Workflow type',control:'select',options:[{value:'STANDARD',label:'Standard: wait for the bound Batch job'}],hint:'Express and custom workflow definitions need a separately qualified contract.'}],emits:[],build:()=>({files:{}})};
 }
 if(platform==='aws'&&app.route==='new'&&plan.appPlans?.find(a=>a.app===appId)?.origin==='new'){
  if(app.pattern==='api'&&tier==='serverless')bp=resolveDefaultApiProfile(API_PROFILE_ID,findTerraformBlueprint);
  if(app.pattern==='api'&&tier==='api-gateway')bp={id:'aws_new_default_api_gateway_contract',label:'Paired regional REST API contract',description:'The gateway is generated by the paired Lambda/REGIONAL REST profile with this exact gateway component identity. Route, method, explicit AWS_IAM authorization, approved caller roles and existing regional logging role are required no-default Terraform inputs, supplied and reviewed at deployment time. This form cannot invent authorization, a sample payload, HTTP API, custom domain or a separate competing gateway.',inputs:[],emits:[],build:()=>({files:{}})};
  if(app.pattern==='web-app'&&tier==='paas-web')bp=resolveNewWebAppBlueprint(WEB_APP_ARTIFACT_ID,findTerraformBlueprint);
  if(app.pattern==='web-app'&&tier==='managed-cache')bp=resolveNewWebCacheBlueprint(WEB_APP_CACHE_ID,findTerraformBlueprint);
  if(app.pattern==='static-site'&&tier==='static-site')bp=resolveNewStaticSite(STATIC_PROFILE_ID,findTerraformBlueprint);
  if(app.pattern==='microservices'&&(tier==='containers'||tier==='managed-messaging'))bp=resolveManagedComponentBlueprint(MANAGED_COMPONENT_IDS[tier==='containers'?'aws_app_containers':'aws_app_managed_messaging']!,findTerraformBlueprint);
 }
 if(!bp)return;
 const hidden=new Set<string>();if(bp.id===EVENT_IDS.messaging)hidden.add('event_binding_mode');
 if(bp.id===API_PROFILE_ID){for(const key of ['runtime','package','artifact','handler'])hidden.add(key);bp={...bp,description:'Qualified owner-existing S3 ZIP Lambda (Python3.12 arm64, app.handler) paired with its exact REGIONAL REST gateway. Only memory, timeout and reserved concurrency are editable here. The eight owner artifact/route/IAM/log-role inputs remain required no-default Terraform variables; no sample or authorization is inferred.'};}
 if(bp.id===EVENT_IDS.serverless){hidden.add('package');hidden.add('artifact');bp={...bp,description:'Qualified Event Lambda with required owner-existing S3 bucket/key/object-version Terraform variables. No example archive or image package is selected here; supported runtime/handler and execution sizing remain explicit service declarations. Event binding/processing readiness is separate.'};}
 if(bp.id===WEB_APP_ARTIFACT_ID){hidden.add('runtime');hidden.add('exposure');bp={...bp,description:'Qualified owner-existing S3 application bundle on the fixed .NET8/AL2023 Beanstalk platform. Capacity, health path and instance class are service declarations; exposure/TLS/WAF remain in Application design. Owner artifact, certificate/FQDN and deployment prerequisites remain required.'};}
 if(bp.id===WEB_APP_CACHE_ID){hidden.add('engine');hidden.add('shards');bp={...bp,description:'Qualified single-shard Valkey8.0 cache with the generated private encrypted profile. Only its supported cache class is editable here; no Redis substitution or unreviewed topology is inferred.'};}
 if(bp.id===STATIC_PROFILE_ID)for(const key of ['fqdns','dns_zone','certificate'])hidden.add(key);
 const rabbitOnly=bp.id===EVENT_IDS.messaging||bp.id===MANAGED_COMPONENT_IDS.aws_app_managed_messaging;
 if(rabbitOnly)bp={...bp,description:'This qualified parent composition retains a private RabbitMQ broker. Version and broker class declarations remain owner-reviewed service inputs; ActiveMQ belongs to the separate standalone Messaging profile. No queue/user/client or message-processing readiness is inferred.'};
 const inputs:BlueprintInput[]=bp.inputs.filter(i=>patternSettingIsEditable(i.id)&&!hidden.has(i.id)).map(input=>{
  const{default:_default,...rest}=input;void _default;
  return{...rest,...(rabbitOnly&&input.id==='engine'?{options:[{value:'RabbitMQ',label:'RabbitMQ: qualified parent composition'}]}:{}),...(input.control==='select'||input.control==='combo'?{blankLabel:'Use generated deployment default'}:{}),hint:[rabbitOnly&&input.id==='engine'?'RabbitMQ only in this parent composition; standalone Messaging has its own ActiveMQ profile.':input.hint,'Undeclared values are resolved by the deployment profile; opening this form records no defaults.'].filter(Boolean).join(' ')};
 });
 return{...bp,inputs};
}

export function declaredPatternSettings(settings:Readonly<Record<string,string>>,changes:ReadonlyMap<string,string|undefined>):Record<string,string>{
 const result={...settings};for(const[k,v]of changes){if(v===undefined||v==='')delete result[k];else result[k]=v;}return result;
}
export function patternEditorValues(c:PatternComponent,bp:Blueprint,platform:Platform,changes:ReadonlyMap<string,string|undefined>):BlueprintValues{
 const values=declaredPatternSettings(c.settings,changes);
 return platform==='aws'&&bp.id===NEW_KAFKA_PROFILE_ID?awsNewKafkaEffectiveSettings(values):platform==='aws'&&bp.id===DEFAULT_MESSAGING_PROFILE_ID?awsMqEffectiveSettings(values):values;
}

/** Merge only touched public service fields into the latest exact owner row. */
export function savePatternSettings(plan:Plan,appId:string,platform:Platform,componentId:string,expectedBlueprint:string,changes:ReadonlyMap<string,string|undefined>):Plan{
 if(changes.size===0)return plan;
 if(plan.apps.filter(a=>a.id===appId).length!==1||(plan.appPlans??[]).filter(a=>a.app===appId).length!==1)throw Error('Component ownership is missing or ambiguous; reopen the component.');
 const matches=componentsOn(plan,appId,platform).components.filter(c=>c.id===componentId);
 const c=matches[0];if(matches.length!==1||!c||c.kind!=='pattern')throw Error('Component ownership changed; reopen the component.');
 const bp=patternEditorBlueprint(plan,appId,platform,c);if(!bp||bp.id!==expectedBlueprint)throw Error('The component pattern changed; reopen its current form.');
 const allowed=new Set(bp.inputs.map(i=>i.id));
 for(const[k,v]of changes){
  if(!patternSettingIsEditable(k)||!allowed.has(k)&&!(v===undefined&&Object.hasOwn(c.settings,k)))throw Error('This setting is derived elsewhere and cannot be changed in this component form.');
  if(v&&credentialSetting(k)&&!/^(?:var|local|data|module)\.[A-Za-z_][\w.\[\]"-]*$/.test(v))throw Error('Use an existing protected Terraform reference for credential settings; literal credentials cannot be saved here.');
 }
 const settings=declaredPatternSettings(c.settings,changes);
 if(JSON.stringify(settings)===JSON.stringify(c.settings))return plan;
 const next=updateComponent(plan,appId,platform,componentId,{settings});
 return next.appPlans?.find(a=>a.app===appId)?.origin==='new'?regenerateSynthetic(next,appId,platform).plan:next;
}
