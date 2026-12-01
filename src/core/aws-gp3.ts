/** Regional gp3 limits; Outposts has a separate, lower-limit product boundary. */
export const AWS_GP3_REGIONAL={minGiB:1,maxGiB:65536,minIops:3000,maxIops:80000,minMiBps:125,maxMiBps:2000,iopsPerGiB:500} as const;
export function validAwsGp3RegionalPerformance(sizeGiB:number,iops:number,throughputMiBps:number):boolean{
 const l=AWS_GP3_REGIONAL;
 return [sizeGiB,iops,throughputMiBps].every(Number.isSafeInteger)&&sizeGiB>=l.minGiB&&sizeGiB<=l.maxGiB&&iops>=l.minIops&&iops<=l.maxIops&&throughputMiBps>=l.minMiBps&&throughputMiBps<=l.maxMiBps&&iops<=Math.max(l.minIops,l.iopsPerGiB*sizeGiB)&&throughputMiBps*4<=iops;
}
