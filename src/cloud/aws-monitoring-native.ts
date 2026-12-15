import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{parseUniqueJson}from'../core/strict-json.ts';
import{APPINSIGHTS_EXPERT_GUIDE,INTERNETMONITOR_EXPERT_GUIDE,internetResourceMix}from'../terraform/aws-monitoring-raw-contracts.ts';
export function withMonitoringNativeSetup(base:Blueprint,type:string):Blueprint{
 const internet=type==='AWS::InternetMonitor::Monitor';
 return{...base,get inputs(){return base.inputs.map(i=>internet&&i.id==='Status'?{...i,options:['ACTIVE','INACTIVE'].map(value=>({value,label:value})),blankLabel:'Service default',help:'PENDING and ERROR are observed states, not configurable desired status.'}:i);},
 build(values,resourceName):ReturnType<Blueprint['build']>{
  const findings:Finding[]=[],fail=(path:string,message:string)=>findings.push(error('aws.monitoring.native',message,{path}));
  const text=(key:string)=>String(values[key]??'');
  const json=(key:string):unknown=>{if(values[key]===undefined||values[key]==='')return undefined;try{return parseUniqueJson(text(key),{maxCharacters:65536,maxNodes:8192});}catch{fail(key,'Enter bounded valid JSON with unique keys.');}};
  if(internet){
   const status=text('Status'),name=text('MonitorName');if(status&&!['ACTIVE','INACTIVE'].includes(status))fail('Status','Choose ACTIVE or INACTIVE; PENDING and ERROR are observed states.');
   if(!/^[A-Za-z0-9_.-]{1,255}$/.test(name))fail('MonitorName','Use 1–255 letters, digits, dot, underscore or hyphen.');
   const resources=json('Resources'),add=json('ResourcesToAdd'),remove=json('ResourcesToRemove');
   json('HealthEventsConfig');json('InternetMeasurementsLogDelivery');
   if(Array.isArray(resources)&&resources.length&&(Array.isArray(add)&&add.length||Array.isArray(remove)&&remove.length))fail('Resources','A full Resources set cannot be combined with ResourcesToAdd or ResourcesToRemove.');
   for(const[key,v]of [['Resources',resources],['ResourcesToAdd',add],['ResourcesToRemove',remove]]as const)if(Array.isArray(v)){const reason=internetResourceMix(v);if(reason)fail(key,reason);}
   for(const[key,min,max]of [['MaxCityNetworksToMonitor',1,500000],['TrafficPercentageToMonitor',1,100]]as const){const raw=text(key);if(raw&&( !Number.isInteger(Number(raw))||Number(raw)<min||Number(raw)>max))fail(key,'Enter a whole value from '+min+' through '+max+'.');}
   const account=text('LinkedAccountId');if(account&&!/^\d{12}$/.test(account))fail('LinkedAccountId','Enter the exact12-digit account with an existing approved sharing relationship.');
  }else{
   const grouping=text('GroupingType');if(grouping&&grouping!=='ACCOUNT_BASED')fail('GroupingType','Choose ACCOUNT_BASED or omit to use the specified resource group.');
   for(const key of ['CustomComponents','LogPatternSets','ComponentMonitoringSettings'])json(key);
  }
  if(findings.length)return{files:{},findings};
  const built=base.build(values,resourceName);if(built.findings?.some(f=>f.severity==='error'))return{...built,files:{}};
  return{...built,files:{...built.files,'RESOURCE-REVIEW.md':internet?INTERNETMONITOR_EXPERT_GUIDE:APPINSIGHTS_EXPERT_GUIDE}};
 }};
}
