import{newPostgresFixture}from'./aws-new-postgres.ts';import{newApplication}from'../multicloud/plan/apps/components.ts';import{setDesignCloud}from'../multicloud/plan/apps/design.ts';import{planModel}from'../ui/multicloud/plan-model.ts';import{wavePlanFor}from'../ui/multicloud/wave-model.ts';
export async function defaultWebAppFixture(options:{publicSubnets?:boolean}={}){
 const f=await newPostgresFixture(),n=f.plan.networks!.aws!,subnets=[...n.subnets,...n.subnets.flatMap((s,i)=>(options.publicSubnets?['web','app','public']as const:['web','app']as const).map((purpose,j)=>({...s,id:purpose+'-'+s.id,name:purpose+'-'+s.name,purpose,base:'10.'+(s.network==='prod'?42:43)+'.'+(10+i*3+j)+'.0'})))];
 const base={...f.plan,networks:{aws:{...n,subnets}},name:'Synthetic default web application',apps:[],appPlans:[],workloads:[],databases:[],decision:undefined};
 const created=newApplication(base,{name:'Synthetic default web application',pattern:'web-app',load:{environments:['dev','prod'],nonprodPct:25,dataGib:100,tps:20}}),plan=setDesignCloud(created.plan,created.app.id,'aws').plan,m=planModel(plan);return{plan,decision:m.decision,design:m.design,waves:wavePlanFor(plan,m.decision)};
}
