import{parseAwsEbsRateObservation,                       }from'./aws-price-observation.js';
import{AWS_GP3_REGIONAL as limits,validAwsGp3RegionalPerformance}from'../core/aws-gp3.js';
export const GP3_LAYOUT_SCOPE='REVIEWED_REGIONAL_EBS_GP3_FULL_MONTH_VOLUME_LAYOUT';
                            
                                                                                                                                                     
                                                                                                                                                    
                                                                                                                                                                                        
 
                                
function object(value        )    {if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Volume layout entries must be objects.');return value       ;}
function integer(value        ,min       ,max       ,label       )       {if(typeof value!=='number'||!Number.isSafeInteger(value)||value<min||value>max)throw Error('Invalid '+label+'.');return value;}
function sum(parts                                         )       {
 const rows=parts.map(({quantity,rate})=>{const[whole,fraction='']=rate.split('.');return{value:BigInt(whole +fraction)*BigInt(quantity),scale:fraction.length};}),scale=Math.max(...rows.map(row=>row.scale));
 const total=rows.reduce((value,row)=>value+row.value*10n**BigInt(scale-row.scale),0n).toString().padStart(scale+1,'0');return scale?total.slice(0,-scale)+'.'+total.slice(-scale):total;
}
/** Regional gp3 full-month design quantities. No workload/storage topology inference. */
export function calculateAwsGp3Layout(value        )          {
 const input=object(value);
 if(Object.keys(input).some(key=>!['scope','currency','layoutReviewed','rateReport','groups'].includes(key)))throw Error('Only reviewed full-month regional gp3 layout settings are supported.');
 if(input.scope!==GP3_LAYOUT_SCOPE||input.currency!=='USD'||input.layoutReviewed!==true)throw Error('Review the explicit USD full-month target-volume layout first.');
 if(!Array.isArray(input.groups)||!input.groups.length||input.groups.length>1000)throw Error('Use1–1000 reviewed volume groups.');
 const observation=parseAwsEbsRateObservation(input.rateReport),rates=observation.rates,ids=new Set        ();let volumeCount=0,capacityGiB=0,billableExtraIops=0,billableExtraMiBps=0;
 const groups=input.groups.map(value=>{
  const row=object(value);if(Object.keys(row).some(key=>!['id','volumes','sizeGiB','iops','throughputMiBps'].includes(key)))throw Error('Only full-month gp3 volume settings are supported; proration and other types are separate.');
  if(typeof row.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(row.id)||ids.has(row.id))throw Error('Use unique bounded target-volume group IDs.');ids.add(row.id);
  const volumes=integer(row.volumes,1,1000000,'volume count'),sizeGiB=integer(row.sizeGiB,limits.minGiB,limits.maxGiB,'gp3 GiB size'),iops=integer(row.iops,limits.minIops,limits.maxIops,'gp3 provisioned IOPS'),throughputMiBps=integer(row.throughputMiBps,limits.minMiBps,limits.maxMiBps,'gp3 MiB/s');
  if(!validAwsGp3RegionalPerformance(sizeGiB,iops,throughputMiBps))throw Error('Provisioned gp3 performance exceeds its size/IOPS ratio.');
  const capacity=volumes*sizeGiB,extraIops=volumes*(iops-3000),extraMiBps=volumes*(throughputMiBps-125);volumeCount+=volumes;capacityGiB+=capacity;billableExtraIops+=extraIops;billableExtraMiBps+=extraMiBps;
  return {id:row.id,volumes,sizeGiB,iops,throughputMiBps,monthlyStorageUsd:sum([{quantity:capacity,rate:rates.capacityGiBMonth},{quantity:extraIops,rate:rates.extraIopsMonth},{quantity:extraMiBps,rate:rates.extraMiBpsMonth}])};
 });
 const capacity=[{quantity:capacityGiB,rate:rates.capacityGiBMonth}],performance=[{quantity:billableExtraIops,rate:rates.extraIopsMonth},{quantity:billableExtraMiBps,rate:rates.extraMiBpsMonth}];
 return{region:observation.region,volumeCount,capacityGiB,billableExtraIops,billableExtraMiBps,capacityMonthlyUsd:sum(capacity),performanceMonthlyUsd:sum(performance),monthlyStorageUsd:sum([...capacity,...performance]),observation,groups};
}
