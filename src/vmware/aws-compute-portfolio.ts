import{computeRateIdentity,parseAwsComputeRateInput,type ComputeRateObservation}from'./aws-compute-rate-input.ts';
export const EC2_PORTFOLIO_SCOPE='REVIEWED_REGIONAL_EC2_LINUX_ONDEMAND_INSTANCE_GROUP_MAPPING';
export const EC2_MIXED_OS_PORTFOLIO_SCOPE='REVIEWED_REGIONAL_EC2_LINUX_WINDOWS_LI_ONDEMAND_INSTANCE_GROUP_MAPPING';
export function isEc2PortfolioScope(value:unknown):boolean{return value===EC2_PORTFOLIO_SCOPE||value===EC2_MIXED_OS_PORTFOLIO_SCOPE;}
export interface Ec2ComputePortfolio {
 readonly region:string;
 readonly monthlyComputeUsd:string;
 readonly instanceCount:number;
 readonly platformTotals:readonly {readonly platform:'LINUX'|'WINDOWS_LI';readonly instances:number;readonly monthlyComputeUsd:string}[];
 readonly groups:readonly {readonly id:string;readonly instances:number;readonly hours:string;readonly monthlyComputeUsd:string;readonly observation:ComputeRateObservation}[];
}
type Obj=Record<string,unknown>;
function object(value:unknown):Obj{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Portfolio entries must be objects.');return value as Obj;}
function id(value:unknown):string{if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(value))throw Error('Use distinct bounded group and observation IDs.');return value;}
function decimal(value:string):{coefficient:bigint;scale:number}{const[whole,fraction='']=value.split('.');return{coefficient:BigInt(whole!+fraction),scale:fraction.length};}
function literal(value:bigint,scale:number):string{
 const digits=value.toString().padStart(scale+1,'0');return scale?digits.slice(0,-scale)+'.'+digits.slice(-scale):digits;
}
/** Explicit reviewed target groups, not an RVTools-to-instance sizing algorithm. */
export function calculateAwsComputePortfolio(value:unknown):Ec2ComputePortfolio{
 const input=object(value);
 if(!isEc2PortfolioScope(input.scope)||input.mappingReviewed!==true||input.currency!=='USD')throw Error('Review the explicit target group mapping and USD scope before calculating.');
 const mixed=input.scope===EC2_MIXED_OS_PORTFOLIO_SCOPE;
 if(!Array.isArray(input.observations)||!input.observations.length||input.observations.length>256||!Array.isArray(input.groups)||!input.groups.length||input.groups.length>1000)throw Error('Use1–256 observations and1–1000 explicitly reviewed groups.');
 const observations=new Map<string,ComputeRateObservation>(),types=new Set<string>(),skus=new Set<string>();let region='';
 for(const value of input.observations){const row=object(value),key=id(row.id);if(observations.has(key))throw Error('Duplicate observation ID.');const quote=parseAwsComputeRateInput(row.report);if(!mixed&&quote.operatingSystem!=='Linux')throw Error('The legacy portfolio scope is Linux-only; use the reviewed mixed-OS scope for Windows license-included groups.');if(region&&region!==quote.region)throw Error('This portfolio must use one workload region; price other regions separately.');const typeKey=quote.operatingSystem+':'+quote.instanceType;if(types.has(typeKey)||skus.has(computeRateIdentity(quote)))throw Error('Select one unambiguous observation per operating system, instance type and SKU.');types.add(typeKey);skus.add(computeRateIdentity(quote));region=quote.region;observations.set(key,quote);}
 const ids=new Set<string>(),used=new Set<string>();let scale=0,instanceCount=0;
 const amounts=input.groups.map(value=>{
  const row=object(value),key=id(row.id),observationId=id(row.observationId);if(ids.has(key))throw Error('Duplicate target group ID; counts cannot be added twice.');ids.add(key);
  const observation=observations.get(observationId);if(!observation)throw Error('Target group references an unknown observation.');used.add(observationId);
  if(mixed){if(row.platform!=='LINUX'&&row.platform!=='WINDOWS_LI')throw Error('Every mixed-OS group requires a reviewed LINUX or WINDOWS_LI platform; unknown operating systems cannot be priced.');if(row.platform!==(observation.operatingSystem==='Windows'?'WINDOWS_LI':'LINUX'))throw Error('The reviewed group platform does not match its rate observation.');}
  if(typeof row.instances!=='number'||!Number.isSafeInteger(row.instances)||row.instances<1||row.instances>1000000)throw Error('Enter an explicit whole instance count from1to1000000 per group; do not substitute vCPUs.');
  if(typeof row.hours!=='string'||row.hours.length>24||!/^\d+(?:\.\d+)?$/.test(row.hours))throw Error('Billable group hours must be a nonnegative decimal string.');
  const hours=decimal(row.hours);if(hours.coefficient>744n*10n**BigInt(hours.scale))throw Error('Group hours cannot exceed744per month.');
  const rate=decimal(observation.usdPerInstanceHour),amount=rate.coefficient*BigInt(row.instances)*hours.coefficient,amountScale=rate.scale+hours.scale;scale=Math.max(scale,amountScale);instanceCount+=row.instances;
  return {id:key,instances:row.instances,hours:row.hours,monthlyComputeUsd:literal(amount,amountScale),observation,amount,amountScale};
 });
 if(used.size!==observations.size)throw Error('Remove unused observations so the rate portfolio matches its target groups.');
 const total=amounts.reduce((sum,row)=>sum+row.amount*10n**BigInt(scale-row.amountScale),0n);
 const platformTotals=(['LINUX','WINDOWS_LI'] as const).flatMap(platform=>{const rows=amounts.filter(row=>(row.observation.operatingSystem==='Windows'?'WINDOWS_LI':'LINUX')===platform);return rows.length?[{platform,instances:rows.reduce((sum,row)=>sum+row.instances,0),monthlyComputeUsd:literal(rows.reduce((sum,row)=>sum+row.amount*10n**BigInt(scale-row.amountScale),0n),scale)}]:[];});
 return {region,monthlyComputeUsd:literal(total,scale),instanceCount,platformTotals,groups:amounts.map(({amount,amountScale,...row})=>row)};
}
