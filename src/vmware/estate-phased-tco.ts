import type { TcoScenario } from './estate-tco.ts';
import type { reconcileAwsWavePricing } from './aws-wave-pricing.ts';
export type PhasedCategory='storage'|'backup'|'services-licenses'|'network'|'operations'|'test-rehearsal'|'other';
export const PHASED_CATEGORIES:readonly PhasedCategory[]=['storage','backup','services-licenses','network','operations','test-rehearsal','other'];
export interface PhasedTcoSettings {
 kind:'archtoolkit.phased-tco';version:1;startMonth:string;months:number;
 waveCompute:{wave:number;billFromMonth:string;billUntilMonth?:string}[];
 destinationLines:{id:string;category:PhasedCategory;coverageKey:string;baseMonthlyUsd:string;billFromMonth:string;billUntilMonth?:string;reference:string}[];
 sourceChanges:{id:string;bucketId:string;effectiveMonth:string;remainingBaseMonthlyUsd:string;assetIds:string[];contractIds:string[];reference:string}[];
 retainedSource:{bucketId:string;rdmIds:string[];minimumBaseMonthlyUsd?:string;reference:string;ledgerFingerprint:string}[];
 sourceCapitalDecision:'explicit-events'|'none-planned'|'unreviewed';
 destinationCapitalDecision:'priced-events'|'none-planned'|'unreviewed';
 destinationCapitalReference:string;
 migrationCostDecision:'priced-events'|'none-planned'|'unreviewed';
 migrationCostReference:string;
 cashEvents:{id:string;month:string;usd:string;reference:string;kind:'source-capital'|'destination-capital'|'migration'}[];
 coverage:({category:PhasedCategory;state:'priced';lineIds:string[]}|{category:PhasedCategory;state:'included';includedInLineId:string;reference:string}|{category:PhasedCategory;state:'not-applicable';reference:string}|{category:PhasedCategory;state:'unpriced'})[];
 destinationGrowthPercent:string;
}
export interface PhasedTcoContext {
 baseline:Omit<TcoScenario,'cloud'>;
 pricing:ReturnType<typeof reconcileAwsWavePricing>['report'];
 sourceBuckets:readonly {id:string;label:string;baseMonthlyUsd:string;reference:string}[];
 sourceSnapshotSignature:string;
 sourceAssumptions:{reviewed:boolean;reference:string};
 rdmLedgerSignature?:string;
 retainedRdmIds:readonly string[];
 rdmIssues:readonly string[];
 waves:readonly {wave:number;start?:string;end?:string}[];
 displayCurrency:{code:string;unitsPerUsd:string;reference:string};
}
export interface PhasedFinding {code:string;path:string;message:string}
export interface PhasedMonth {month:string;baselineSourceOperatingUsd:string;baselineSourceCapitalUsd:string;retainedSourceOperatingUsd:string;sourceCapitalUsd:string;destinationComputeUsd:string;destinationOtherUsd:string;destinationCapitalUsd:string;migrationUsd:string;migrationScenarioTotalUsd:string;cumulativeBaselineUsd:string;cumulativeMigrationUsd:string}
export interface PhasedTcoResult {kind:'archtoolkit.phased-tco-result';version:1;complete:boolean;findings:PhasedFinding[];months:PhasedMonth[];totals?:{baselineUsd:string;migrationUsd:string;savingsUsd:string;baselinePresentValueUsd:number;migrationPresentValueUsd:number};actualBillingVerified:false;authorizationGranted:false;limitations:string;binding:{planWaveSignature:string;inventorySignature:string;sourceSnapshotSignature:string;rdmLedgerSignature?:string};displayCurrency:PhasedTcoContext['displayCurrency']}
const money=/^(0|[1-9]\d*)(\.\d{1,18})?$/;
type Decimal={n:bigint;s:number};
function dec(v:string):Decimal{const[a,b='']=v.split('.');return{n:BigInt(a!+b),s:b.length};}
function fmt(d:Decimal):string{const neg=d.n<0n,n=neg?-d.n:d.n,t=n.toString().padStart(d.s+1,'0');return(neg?'-':'')+(d.s?(t.slice(0,-d.s)+'.'+t.slice(-d.s)).replace(/\.?0+$/,''):t);}
function add(a:string,b:string){const x=dec(a),y=dec(b),s=Math.max(x.s,y.s);return fmt({n:x.n*10n**BigInt(s-x.s)+y.n*10n**BigInt(s-y.s),s});}
function mul(a:string,b:string){const x=dec(a),y=dec(b);return fmt({n:x.n*y.n,s:x.s+y.s});}
function minus(a:string,b:string){const y=dec(b);return add(a,fmt({n:-y.n,s:y.s}));}
function sum(v:readonly string[]){return v.reduce(add,'0');}
function compare(a:string,b:string){const x=dec(a),y=dec(b),scale=Math.max(x.s,y.s),left=x.n*10n**BigInt(scale-x.s),right=y.n*10n**BigInt(scale-y.s);return left<right?-1:left>right?1:0;}
function numeric(v:number){return v.toFixed(12).replace(/\.?0+$/,'')||'0';}
/** Existing estimator uses JS numbers; normalize that boundary to 12 decimal USD. */
export function normalizePhasedSourceBuckets(rows:readonly {id:string;label:string;monthly:number;reference:string}[]):PhasedTcoContext['sourceBuckets']{return rows.map(r=>{if(!Number.isFinite(r.monthly)||r.monthly<0||r.monthly>=1e18)throw Error('Invalid source amount');return{id:r.id,label:r.label,baseMonthlyUsd:r.monthly.toFixed(12).replace(/\.?0+$/,'' )||'0',reference:r.reference};});}
function idx(v:string){if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(v))return NaN;return Number(v.slice(0,4))*12+Number(v.slice(5))-1;}
function month(i:number){return String(Math.floor(i/12)).padStart(4,'0')+'-'+String(i%12+1).padStart(2,'0');}
function calendarDate(v:string){if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;}
function grown(v:string,percent:string,year:number){let out=v;const factor=add('1',mul(percent,'0.01'));for(let i=0;i<year;i++)out=mul(out,factor);return out;}
/** Strict structural parser: unknown keys, invalid amounts and unsupported versions fail. */
export function parsePhasedTcoSettings(input:unknown):PhasedTcoSettings {
 const obj=(v:unknown,keys:string[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!keys.includes(k)))throw Error('Invalid phased TCO object or unknown field');return v as Record<string,unknown>;};
 const root=obj(input,['kind','version','startMonth','months','waveCompute','destinationLines','sourceChanges','retainedSource','sourceCapitalDecision','destinationCapitalDecision','destinationCapitalReference','migrationCostDecision','migrationCostReference','cashEvents','coverage','destinationGrowthPercent']);
 const str=(v:unknown)=>{if(typeof v!=='string'||v.length>4096)throw Error('Expected bounded string');return v;};
 const cash=(v:unknown)=>{const s=str(v);if(!money.test(s)||s.length>80)throw Error('Expected nonnegative USD decimal');return s;};
 const date=(v:unknown)=>{const s=str(v);if(!Number.isFinite(idx(s)))throw Error('Expected YYYY-MM');return s;};
 const list=(v:unknown,f:(x:unknown)=>unknown)=>{if(!Array.isArray(v)||v.length>10000)throw Error('Expected bounded array');return v.map(f);};
 const fields=(v:unknown,keys:string[],required:string[],dates:string[]=[],amounts:string[]=[])=>{const o=obj(v,keys);for(const k of required)if(o[k]===undefined)throw Error('Missing '+k);for(const k of keys)if(o[k]!==undefined){if(dates.includes(k))date(o[k]);else if(amounts.includes(k))cash(o[k]);else if(['assetIds','contractIds','rdmIds','lineIds'].includes(k))list(o[k],str);else if(k==='wave'){if(!Number.isInteger(o[k])||Number(o[k])<1)throw Error('Invalid wave');}else str(o[k]);}return o;};
 if(root.kind!=='archtoolkit.phased-tco'||root.version!==1)throw Error('Unsupported phased TCO version');date(root.startMonth);if(!Number.isInteger(root.months)||Number(root.months)<1||Number(root.months)>600)throw Error('Invalid horizon');cash(root.destinationGrowthPercent);
 list(root.waveCompute,v=>fields(v,['wave','billFromMonth','billUntilMonth'],['wave','billFromMonth'],['billFromMonth','billUntilMonth']));
 list(root.destinationLines,v=>{const o=fields(v,['id','category','coverageKey','baseMonthlyUsd','billFromMonth','billUntilMonth','reference'],['id','category','coverageKey','baseMonthlyUsd','billFromMonth','reference'],['billFromMonth','billUntilMonth'],['baseMonthlyUsd']);if(!PHASED_CATEGORIES.includes(o.category as PhasedCategory))throw Error('Invalid category');});
 list(root.sourceChanges,v=>fields(v,['id','bucketId','effectiveMonth','remainingBaseMonthlyUsd','assetIds','contractIds','reference'],['id','bucketId','effectiveMonth','remainingBaseMonthlyUsd','assetIds','contractIds','reference'],['effectiveMonth'],['remainingBaseMonthlyUsd']));
 list(root.retainedSource,v=>fields(v,['bucketId','rdmIds','minimumBaseMonthlyUsd','reference','ledgerFingerprint'],['bucketId','rdmIds','reference','ledgerFingerprint'],[],['minimumBaseMonthlyUsd']));
 list(root.cashEvents,v=>{const o=fields(v,['id','month','usd','reference','kind'],['id','month','usd','reference','kind'],['month'],['usd']);if(!['source-capital','destination-capital','migration'].includes(String(o.kind)))throw Error('Invalid cash kind');});
 list(root.coverage,v=>{const o=obj(v,['category','state','lineIds','includedInLineId','reference']);if(!PHASED_CATEGORIES.includes(o.category as PhasedCategory))throw Error('Invalid category');const state=o.state;if(state==='priced')fields(v,['category','state','lineIds'],['category','state','lineIds']);else if(state==='included')fields(v,['category','state','includedInLineId','reference'],['category','state','includedInLineId','reference']);else if(state==='not-applicable')fields(v,['category','state','reference'],['category','state','reference']);else if(state==='unpriced')fields(v,['category','state'],['category','state']);else throw Error('Invalid coverage state');});
 if(!['explicit-events','none-planned','unreviewed'].includes(String(root.sourceCapitalDecision)))throw Error('Invalid capital decision');
 for(const k of ['destinationCapitalDecision','migrationCostDecision'])if(!['priced-events','none-planned','unreviewed'].includes(String(root[k])))throw Error('Invalid one-off decision');
 str(root.destinationCapitalReference);str(root.migrationCostReference);
 return input as PhasedTcoSettings;
}
export function phasedEstateTco(input:PhasedTcoSettings,ctx:PhasedTcoContext):PhasedTcoResult {
 const s=parsePhasedTcoSettings(input),findings:PhasedFinding[]=[],bad=(code:string,path:string,message:string)=>findings.push({code,path,message}),start=idx(s.startMonth),end=start+s.months,b=ctx.baseline;
 const result:PhasedTcoResult={kind:'archtoolkit.phased-tco-result',version:1,complete:false,findings,months:[],actualBillingVerified:false,authorizationGranted:false,limitations:'Planning cash flow only. Reviewed AWS On-Demand compute; no RI/Savings Plans economics or billing verification. Explicit source reductions only. USD nominal arithmetic exact; discounted present values approximate. Month-boundary events, no daily proration.',binding:{planWaveSignature:ctx.pricing.planWaveSignature,inventorySignature:ctx.pricing.snapshotSignature,sourceSnapshotSignature:ctx.sourceSnapshotSignature,...(ctx.rdmLedgerSignature?{rdmLedgerSignature:ctx.rdmLedgerSignature}:{})},displayCurrency:ctx.displayCurrency};
 if(!ctx.pricing.complete||ctx.pricing.waves.some(w=>!money.test(w.monthlyComputeUsd)))bad('pricing','pricing','Current reviewed wave pricing incomplete');
 if(!ctx.sourceSnapshotSignature||!ctx.pricing.planWaveSignature||!ctx.pricing.snapshotSignature)bad('binding','context','Current signatures required');
 if(!ctx.sourceAssumptions.reviewed||!ctx.sourceAssumptions.reference.trim())bad('source-review','sourceAssumptions','Review current source assumptions and provenance');
 for(const issue of ctx.rdmIssues)bad('rdm-unresolved','rdm',issue);
 if(!money.test(ctx.displayCurrency.unitsPerUsd)||Number(ctx.displayCurrency.unitsPerUsd)<=0)bad('fx','currency','Explicit positive conversion required');
 if(!Number.isInteger(b.years)||b.years*12!==s.months||![b.hardwareCost,b.sourceMonthly,b.sourceGrowth,b.hardwareGrowth,b.discountRate].every(v=>Number.isFinite(v)&&v>=0&&v<1e18)||b.sourceGrowth>1000||b.hardwareGrowth>1000||b.discountRate>1000||Number(s.destinationGrowthPercent)>1000||!Number.isInteger(b.refreshMonths)||b.refreshMonths<1||!Number.isInteger(b.firstRefreshMonths)||b.firstRefreshMonths<0)bad('baseline','baseline','Invalid or inconsistent baseline; annual percentages must be at most 1000');
 if(ctx.sourceBuckets.some(x=>!money.test(x.baseMonthlyUsd)||!x.reference.trim())||new Set(ctx.sourceBuckets.map(x=>x.id)).size!==ctx.sourceBuckets.length)bad('buckets','sourceBuckets','Unique priced source buckets and provenance required');
 if(!findings.some(f=>f.code==='buckets')&&Math.abs(Number(sum(ctx.sourceBuckets.map(x=>x.baseMonthlyUsd)))-b.sourceMonthly)>1e-8)bad('baseline-sum','sourceBuckets','Buckets must conserve existing operating baseline');
 const within=(v:string,path:string)=>{if(idx(v)<start||idx(v)>=end)bad('date',path,'Event must be inside forecast horizon');};
 const ids=new Set<string>();for(const x of [...s.destinationLines,...s.sourceChanges,...s.cashEvents]){if(!x.id.trim()||ids.has(x.id))bad('duplicate','id','Unique nonempty line IDs required');ids.add(x.id);if(!x.reference.trim())bad('reference',x.id,'Explicit reference required');}
 const seenWave=new Set<number>();for(const w of s.waveCompute){within(w.billFromMonth,'wave');const dated=ctx.waves.filter(x=>x.wave===w.wave);if(dated.length!==1||!dated[0]?.start||!dated[0]?.end||!calendarDate(dated[0].start)||!calendarDate(dated[0].end)||dated[0].start>dated[0].end)bad('wave-dates','wave','Current wave requires explicit start/end dates');else if(idx(w.billFromMonth)>idx(dated[0].end.slice(0,7)))bad('billing-gap','wave','Compute billing starts after cutover; revise dates or explicitly price earlier coverage');if(w.billUntilMonth&&(idx(w.billUntilMonth)<=idx(w.billFromMonth)||idx(w.billUntilMonth)>end))bad('date','wave','Invalid exclusive stop');if(seenWave.has(w.wave)||!ctx.pricing.waves.some(p=>p.wave===w.wave&&p.assigned>0))bad('wave','wave','Unique current host-bearing wave required');seenWave.add(w.wave);}
 for(const w of ctx.pricing.waves)if(w.assigned>0&&!seenWave.has(w.wave))bad('wave-missing','wave','Every priced compute wave needs billing date');
 const keys=new Set<string>();for(const l of s.destinationLines){within(l.billFromMonth,l.id);if(l.billUntilMonth&&(idx(l.billUntilMonth)<=idx(l.billFromMonth)||idx(l.billUntilMonth)>end))bad('date',l.id,'Invalid exclusive stop');if(!l.coverageKey.trim()||keys.has(l.coverageKey))bad('duplicate-cost',l.id,'Unique cost coverage key required');keys.add(l.coverageKey);}
 for(const category of PHASED_CATEGORIES){const cov=s.coverage.filter(c=>c.category===category);if(cov.length!==1||cov[0]!.state==='unpriced'){bad('coverage',category,'Explicit priced, included or not-applicable decision required');continue;}const c=cov[0]!;if(c.state==='priced'&&(!c.lineIds.length||new Set(c.lineIds).size!==c.lineIds.length||c.lineIds.some(id=>!s.destinationLines.some(l=>l.id===id&&l.category===category))))bad('coverage',category,'Priced coverage must reference its own lines');if(c.state==='included'&&(!c.reference.trim()||!s.destinationLines.some(l=>l.id===c.includedInLineId)))bad('coverage',category,'Included coverage must point directly to priced line, never another inclusion');if(c.state==='not-applicable'&&!c.reference.trim())bad('coverage',category,'N/A needs explicit reason');}
 for(const l of s.destinationLines)if(!s.coverage.some(c=>c.state==='priced'&&c.lineIds.includes(l.id)))bad('unclaimed',l.id,'Every charge must have one priced coverage category');
 const eventKeys=new Set<string>();for(const c of s.sourceChanges){within(c.effectiveMonth,c.id);const bucket=ctx.sourceBuckets.find(x=>x.id===c.bucketId),key=c.bucketId+':'+c.effectiveMonth;if(!bucket||eventKeys.has(key)||(!c.assetIds.length&&!c.contractIds.length)||[...c.assetIds,...c.contractIds].some(v=>!v.trim()))bad('source-change',c.id,'Known bucket, unique month and explicit asset/contract reference required');eventKeys.add(key);}
 const rdm=new Set<string>(),allocated=new Set<string>();for(const a of s.retainedSource){if(!ctx.sourceBuckets.some(x=>x.id===a.bucketId)||!a.reference.trim()||!a.rdmIds.length||a.ledgerFingerprint!==ctx.rdmLedgerSignature||a.minimumBaseMonthlyUsd===undefined)bad('rdm-floor',a.bucketId,'Current explicit retained-source allocation required');for(const id of a.rdmIds){const key=a.bucketId+':'+id;if(allocated.has(key)||!ctx.retainedRdmIds.includes(id))bad('rdm-duplicate',id,'Retained LUN allocation must occur once per source cost bucket');allocated.add(key);rdm.add(id);}}
 for(const id of ctx.retainedRdmIds)if(!rdm.has(id))bad('rdm-missing',id,'Retained source cost allocation unresolved');
 if(s.sourceCapitalDecision==='unreviewed'||(s.sourceCapitalDecision==='explicit-events'&&!s.cashEvents.some(e=>e.kind==='source-capital'))||(s.sourceCapitalDecision==='none-planned'&&s.cashEvents.some(e=>e.kind==='source-capital')))bad('capital','sourceCapitalDecision','Explicit consistent source capital decision required');for(const e of s.cashEvents)within(e.month,e.id);
 for(const [decision,reference,kind,path] of [[s.destinationCapitalDecision,s.destinationCapitalReference,'destination-capital','destinationCapitalDecision'],[s.migrationCostDecision,s.migrationCostReference,'migration','migrationCostDecision']] as const){const events=s.cashEvents.filter(e=>e.kind===kind);if(decision==='unreviewed'||!reference.trim()||(decision==='none-planned'&&events.length>0)||(decision==='priced-events'&&events.length===0))bad('oneoff-review',path,'Explicit consistent priced events or referenced none-planned decision required');}
 if(findings.length)return result;
 let baseline='0',migration='0',bpv=0,mpv=0;
 for(let i=0;i<s.months;i++){const m=start+i,year=Math.floor(i/12),name=month(m),source=grown(sum(ctx.sourceBuckets.map(x=>x.baseMonthlyUsd)),numeric(b.sourceGrowth),year),refresh=i>=b.firstRefreshMonths&&(i-b.firstRefreshMonths)%b.refreshMonths===0?grown(numeric(b.hardwareCost),numeric(b.hardwareGrowth),year):'0',baseCapital=add(i===0&&b.purchaseNow?numeric(b.hardwareCost):'0',refresh);
 const remainders=ctx.sourceBuckets.map(bucket=>{const changes=s.sourceChanges.filter(c=>c.bucketId===bucket.id&&idx(c.effectiveMonth)<=m).sort((a,z)=>a.effectiveMonth.localeCompare(z.effectiveMonth));const value=changes.at(-1)?.remainingBaseMonthlyUsd??bucket.baseMonthlyUsd;const floor=sum(s.retainedSource.filter(a=>a.bucketId===bucket.id).map(a=>a.minimumBaseMonthlyUsd!));if(compare(value,floor)<0)bad('rdm-floor-crossed',bucket.id,'Source remainder below retained allocation');return value;});
 const retained=grown(sum(remainders),numeric(b.sourceGrowth),year),active=(l:{billFromMonth:string;billUntilMonth?:string})=>idx(l.billFromMonth)<=m&&(!l.billUntilMonth||idx(l.billUntilMonth)>m),compute=grown(sum(s.waveCompute.filter(active).map(w=>ctx.pricing.waves.find(p=>p.wave===w.wave)!.monthlyComputeUsd)),s.destinationGrowthPercent,year),other=grown(sum(s.destinationLines.filter(active).map(l=>l.baseMonthlyUsd)),s.destinationGrowthPercent,year),events=s.cashEvents.filter(e=>e.month===name),sc=sum(events.filter(e=>e.kind==='source-capital').map(e=>e.usd)),dc=sum(events.filter(e=>e.kind==='destination-capital').map(e=>e.usd)),one=sum(events.filter(e=>e.kind==='migration').map(e=>e.usd)),total=sum([retained,compute,other,sc,dc,one]);baseline=add(baseline,add(source,baseCapital));migration=add(migration,total);const discount=(1+b.discountRate/100)**((i+1)/12),capitalDiscount=(1+b.discountRate/100)**(i/12);bpv+=Number(source)/discount+Number(baseCapital)/capitalDiscount;mpv+=Number(sum([retained,compute,other]))/discount+Number(sum([sc,dc,one]))/capitalDiscount;result.months.push({month:name,baselineSourceOperatingUsd:source,baselineSourceCapitalUsd:baseCapital,retainedSourceOperatingUsd:retained,sourceCapitalUsd:sc,destinationComputeUsd:compute,destinationOtherUsd:other,destinationCapitalUsd:dc,migrationUsd:one,migrationScenarioTotalUsd:total,cumulativeBaselineUsd:baseline,cumulativeMigrationUsd:migration});}
 result.complete=findings.length===0;if(result.complete)result.totals={baselineUsd:baseline,migrationUsd:migration,savingsUsd:minus(baseline,migration),baselinePresentValueUsd:bpv,migrationPresentValueUsd:mpv};return result;
}
export function phasedTcoYears(result:PhasedTcoResult){const fields=['baselineSourceOperatingUsd','baselineSourceCapitalUsd','retainedSourceOperatingUsd','sourceCapitalUsd','destinationComputeUsd','destinationOtherUsd','destinationCapitalUsd','migrationUsd','migrationScenarioTotalUsd'] as const;return Array.from({length:Math.ceil(result.months.length/12)},(_,i)=>{const rows=result.months.slice(i*12,i*12+12),last=rows.at(-1)!;return{year:i+1,...Object.fromEntries(fields.map(k=>[k,sum(rows.map(r=>r[k]))])) as Record<typeof fields[number],string>,cumulativeBaselineUsd:last.cumulativeBaselineUsd,cumulativeMigrationUsd:last.cumulativeMigrationUsd};});}
/** Exact existing USD arithmetic for the scoped purchase-model extension. */
export const phasedMoney={add,mul,minus,sum,grown};
/** Recompute only destination compute, preserving all source/noncompute/capital rows and existing PV timing. */
export function recalculatePhasedCompute(base:PhasedTcoResult,ctx:PhasedTcoContext,compute:readonly{month:string;usd:string}[],limitations:string):PhasedTcoResult{if(!base.complete||!base.totals||compute.length!==base.months.length||new Set(compute.map(r=>r.month)).size!==compute.length||compute.some(r=>!money.test(r.usd)))throw Error('Complete exact month-bound compute replacement is required.');const values=new Map(compute.map(r=>[r.month,r.usd]));let migration='0',pv=0;const months=base.months.map((row,i)=>{const value=values.get(row.month);if(value===undefined)throw Error('Missing compute replacement month.');const total=add(minus(row.migrationScenarioTotalUsd,row.destinationComputeUsd),value);migration=add(migration,total);const discount=(1+ctx.baseline.discountRate/100)**((i+1)/12),capitalDiscount=(1+ctx.baseline.discountRate/100)**(i/12);pv+=Number(sum([row.retainedSourceOperatingUsd,value,row.destinationOtherUsd]))/discount+Number(sum([row.sourceCapitalUsd,row.destinationCapitalUsd,row.migrationUsd]))/capitalDiscount;return{...row,destinationComputeUsd:value,migrationScenarioTotalUsd:total,cumulativeMigrationUsd:migration};});return{...base,limitations,months,totals:{...base.totals,migrationUsd:migration,savingsUsd:minus(base.totals.baselineUsd,migration),migrationPresentValueUsd:pv}};}
export function phasedTcoJson(settings:PhasedTcoSettings,result:PhasedTcoResult,context?:PhasedTcoContext){return JSON.stringify({settings:parsePhasedTcoSettings(settings),result,years:phasedTcoYears(result),...(context?{context}: {})},null,2);}
export function phasedTcoCsv(result:PhasedTcoResult){
 const keys: (keyof PhasedMonth)[]=['month','baselineSourceOperatingUsd','baselineSourceCapitalUsd','retainedSourceOperatingUsd','sourceCapitalUsd','destinationComputeUsd','destinationOtherUsd','destinationCapitalUsd','migrationUsd','migrationScenarioTotalUsd','cumulativeBaselineUsd','cumulativeMigrationUsd'];
 const amountKeys=keys.filter(k=>k!=='month'),quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"',text=(v:string)=>(/^[=+@\t\r\n-]/.test(v.trimStart())?"'":'')+v;
 const fx=result.displayCurrency.unitsPerUsd,validFx=money.test(fx)&&Number(fx)>0,metadata=['USD',text(result.displayCurrency.code),fx,text(result.displayCurrency.reference),String(result.complete),text(result.findings.map(f=>f.code+' ['+f.path+']: '+f.message).join('; '))];
 const rows=result.months.length?result.months.map(r=>[...metadata,...keys.map(k=>r[k]),...amountKeys.map(k=>validFx?mul(r[k],fx):'')]):[[...metadata,...keys.map(()=>''),...amountKeys.map(()=>'')]];
 return[['basisCurrency','displayCurrency','unitsPerUsd','currencyReference','complete','findings',...keys,...amountKeys.map(k=>k.replace(/Usd$/,'DisplayCurrency'))].join(','),...rows.map(r=>r.map(quote).join(','))].join('\r\n');
}




