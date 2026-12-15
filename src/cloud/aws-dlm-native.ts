import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{parseUniqueJson}from'../core/strict-json.ts';import{DLM_EXPERT_GUIDE,DLM_POLICY_TYPES,dlmEffectsInput}from'../terraform/aws-dlm-expert.ts';
const intrinsic=(v:unknown)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&['Ref','Fn::GetAtt','Fn::Sub','Fn::If','Fn::ImportValue'].includes(Object.keys(v)[0]!);
export function withDlmNativeSetup(base:Blueprint):Blueprint{return{...base,
 get inputs(){const inputs=base.inputs;if(!inputs.length)return[];return[...inputs.map(i=>i.id==='State'?{...i,control:'select' as const,default:'DISABLED',options:['ENABLED','DISABLED'].map(value=>({value,label:value})),blankLabel:'Unset/default — effects review required'}:i.id==='DefaultPolicy'?{...i,control:'select' as const,options:['VOLUME','INSTANCE'].map(value=>({value,label:value})),blankLabel:'Custom policy (omit)'}:i),dlmEffectsInput];},
 build(values,resourceName):ReturnType<Blueprint['build']>{
  const findings:Finding[]=[],fail=(path:string,message:string)=>findings.push(error('aws.dlm.native',message,{path})),state=String(values.State??'');
  if(state&&!['ENABLED','DISABLED'].includes(state))fail('State','Choose ENABLED or DISABLED; ERROR is an observed state.');
  const defaultPolicy=String(values.DefaultPolicy??'');if(defaultPolicy&&!['VOLUME','INSTANCE'].includes(defaultPolicy))fail('DefaultPolicy','Choose VOLUME or INSTANCE, or omit for a custom policy.');
  const parsed:Record<string,unknown>={};
  for(const key of ['PolicyDetails','Exclusions','CrossRegionCopyTargets','Tags'])if(values[key]!==undefined&&values[key]!=='')try{parsed[key]=parseUniqueJson(String(values[key]),{maxCharacters:65536,maxNodes:8192});}catch{fail(key,'Enter bounded JSON with unique keys.');}
  const details=parsed.PolicyDetails&&typeof parsed.PolicyDetails==='object'&&!Array.isArray(parsed.PolicyDetails)?parsed.PolicyDetails as Record<string,unknown>:undefined;
  const extend=values.ExtendDeletion===true||values.ExtendDeletion==='true'||details?.ExtendDeletion===true;
  if((state!=='DISABLED'||extend)&&values.dlm_effects_reviewed!==true&&values.dlm_effects_reviewed!=='true')fail('State','Review activation, copying/sharing and permanent retention-deletion effects before ENABLED, an unset state or ExtendDeletion.');
  if(details&&!intrinsic(details))for(const key of ['CreateInterval','RetainInterval','ExtendDeletion','Exclusions','CrossRegionCopyTargets','CopyTags'])if(details[key]!==undefined&&values[key]!==undefined&&values[key]!=='')fail('PolicyDetails','Default parameters cannot be duplicated in both PolicyDetails and top-level '+key+'.');
  const walk=(v:unknown,path:string):void=>{if(!v||typeof v!=='object'||intrinsic(v))return;if(Array.isArray(v)){v.forEach((child,i)=>walk(child,path+'['+i+']'));return;}const object=v as Record<string,unknown>;
   if(object.PolicyType!==undefined&&!intrinsic(object.PolicyType)&&!DLM_POLICY_TYPES.includes(object.PolicyType as typeof DLM_POLICY_TYPES[number]))fail(path+'.PolicyType','Choose a supported snapshot, AMI or event-based policy type.');
   if(object.PolicyLanguage!==undefined&&!intrinsic(object.PolicyLanguage)&&!['STANDARD','SIMPLIFIED'].includes(String(object.PolicyLanguage)))fail(path+'.PolicyLanguage','Choose STANDARD or SIMPLIFIED.');
   if(object.IntervalUnit!==undefined&&!intrinsic(object.IntervalUnit)){const parent=path.split('.').at(-1);if(parent&&['CreateRule','FastRestoreRule','RetainRule','DeprecateRule','RetentionArchiveTier'].includes(parent)){const units=parent==='CreateRule'?['HOURS']:parent==='FastRestoreRule'?['HOURS','DAYS','WEEKS','MONTHS','YEARS']:['DAYS','WEEKS','MONTHS','YEARS'];if(!units.includes(String(object.IntervalUnit)))fail(path+'.IntervalUnit','This rule uses '+units.join(', ')+', not a generic hourly interval.');}}
   for(const[key,value]of Object.entries(object))walk(value,path+'.'+key);
  };walk(details,'PolicyDetails');
  if(findings.length)return{files:{},findings};const built=base.build(values,resourceName);if(built.findings?.some(f=>f.severity==='error'))return{...built,files:{}};
  return{...built,files:{...built.files,'RESOURCE-REVIEW.md':DLM_EXPERT_GUIDE}};
 },
};}
