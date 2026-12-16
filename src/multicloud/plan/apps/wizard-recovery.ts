import type {Plan,Criticality,Rpo,Rto} from '../types.ts';

export type WizardRecoveryAnswers=Readonly<Record<string,string|readonly string[]>>;
export type WizardRecovery={readonly criticality?:Criticality;readonly rpo?:Rpo;readonly rto?:Rto};
export interface WizardRecoveryScope{readonly workloadIds:ReadonlySet<string>;readonly applicationIds:ReadonlySet<string>;readonly inheritAppConstraints?:boolean;}
const CRITICALITY_ORDER:Record<Criticality,number>={tier0:0,tier1:1,tier2:2,tier3:3};
const RPO_MINUTES:Record<Rpo,number>={'0':0,'15m':15,'1h':60,'4h':240,'24h':1440};
const RTO_MINUTES:Record<Rto,number>={'15m':15,'1h':60,'4h':240,'24h':1440,'72h':4320};

/** Explicit translations from the offered wizard buckets, never unknown-value defaults. */
export function wizardRecovery(answers:WizardRecoveryAnswers):WizardRecovery{
 const maps={criticality:{tier0:'tier0',tier1:'tier1',tier2:'tier2'},rpo:{zero:'0','15min':'15m',hour:'1h',day:'24h'},rto:{mins:'15m',hour:'1h','few-hours':'4h','day-plus':'24h'}} as const;
 const out:Record<string,string>={};
 for(const key of ['criticality','rpo','rto'] as const){
  const value=answers[key];if(value===undefined||value==='')continue;
  if(typeof value!=='string'||!Object.hasOwn(maps[key],value))throw Error('The wizard '+key+' declaration has no recognized domain mapping. No recovery default was substituted.');
  out[key]=(maps[key] as Readonly<Record<string,string>>)[value]!;
 }
 return out as WizardRecovery;
}
export function recoveryValue(old:string|undefined,requested:string|undefined,key:keyof WizardRecovery):string|undefined{
 const ranks:Readonly<Record<string,number>>=key==='criticality'?CRITICALITY_ORDER:key==='rpo'?RPO_MINUTES:RTO_MINUTES;
 if(old!==undefined&&!Object.hasOwn(ranks,old))throw Error('The current '+key+' constraint is unrecognized; reconcile it before applying the wizard.');
 if(requested===undefined)return old;
 return old === undefined || ranks[requested]! < ranks[old]! ? requested : old;
}
/** An explicit per-app edit is scoped here; stricter existing targets survive. */
export function applyWizardRecovery(plan:Plan,appIds:readonly string[],answers:WizardRecoveryAnswers,scope?:WizardRecoveryScope):Plan{
 const recovery=wizardRecovery(answers),keys=(['criticality','rpo','rto'] as const).filter(key=>recovery[key]!==undefined);
 if(!keys.length)return plan;
 const ids=new Set(appIds),names=new Set(plan.apps.filter(app=>ids.has(app.id)).map(app=>app.name));
 const byName=new Map(plan.apps.map(app=>[app.name,app]));
 const change=<T extends {readonly criticality:Criticality;readonly rpo?:Rpo;readonly rto?:Rto;readonly edited?:readonly string[]}>(row:T,app?:WizardRecovery):T=>{
  const next:Record<string,unknown>={...row};for(const key of keys)next[key]=recoveryValue(row[key],app?recoveryValue(app[key],recovery[key],key):recovery[key],key);
  next.edited=[...new Set([...(row.edited??[]),...keys])];return next as T;
 };
 return{...plan,apps:plan.apps.map(app=>ids.has(app.id)&&(!scope||scope.applicationIds.has(app.id))?change(app):app),workloads:plan.workloads.map(w=>names.has(w.app)&&(!scope||scope.workloadIds.has(w.id))?change(w,scope?.inheritAppConstraints?byName.get(w.app):undefined):w)};
}
/** Scope-review conflicts concern saved explicit edits, never unrelated applications. */
export function wizardRecoveryConflicts(plan:Plan,appId:string,answers:WizardRecoveryAnswers,scope?:WizardRecoveryScope):string[]{
 const recovery=wizardRecovery(answers),app=plan.apps.find(a=>a.id===appId),out:string[]=[];
 if(app)for(const key of ['criticality','rpo','rto'] as const){
  if((!scope||scope.applicationIds.has(app.id))&&recovery[key]!==undefined&&app.edited?.includes(key)&&recoveryValue(app[key],recovery[key],key)!==app[key])out.push('edited application '+key);
  for(const workload of plan.workloads.filter(w=>w.app===app.name&&(!scope||scope.workloadIds.has(w.id))))if(recovery[key]!==undefined&&workload.edited?.includes(key)&&recoveryValue(workload[key],scope?.inheritAppConstraints?recoveryValue(app[key],recovery[key],key):recovery[key],key)!==workload[key])out.push('edited workload '+workload.id+' '+key);
 }
 return out;
}
