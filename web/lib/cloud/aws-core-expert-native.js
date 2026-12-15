                                                               import{error}from'../core/findings.js';import{coreExpertProcedure}from'../terraform/aws-core-expert-contracts.js';
export function withCoreExpertNative(base          ,type       )          {return{...base,get inputs(){const original=base.inputs;if(!original.length||!['AWS::Scheduler::Schedule','AWS::NetworkMonitor::Monitor','AWS::ARCZonalShift::ZonalAutoshiftConfiguration'].includes(type))return original;return[...original,{id:'expert_effects_reviewed',label:'Exact active resource effects reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed operational effects'}],hint:'Intent only; no permission, receiving-boundary or ATO approval is inferred.'}                  ];},build(values,name){
 const need=type==='AWS::Scheduler::Schedule'&&values.State!=='DISABLED'||type==='AWS::NetworkMonitor::Monitor'&&values.Probes!==undefined&&values.Probes!==''||type==='AWS::ARCZonalShift::ZonalAutoshiftConfiguration';
 if(need&&values.expert_effects_reviewed!=='true'&&values.expert_effects_reviewed!==true)return{files:{},findings:[error('aws.expert.native-effects','Review exact target invocation, active probe or autoshift/practice effects before export.',{path:'expert_effects_reviewed'})]};
 const built=base.build(values,name);if(built.findings?.some(f=>f.severity==='error'))return{...built,files:{}};
 return{...built,files:{...built.files,'RESOURCE-REVIEW.md':coreExpertProcedure(type)??''}};
}};}

