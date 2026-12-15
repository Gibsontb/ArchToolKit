/** Exact bounded MGN controller endpoint contract; endpoint choice is not authorization/FIPS certification. */
export const GOV_MGN_REGIONS=['us-gov-east-1','us-gov-west-1'] as const;
export function isGovMgnRegion(region:string):boolean{return(GOV_MGN_REGIONS as readonly string[]).includes(region);}
export function mgnPartition(region:string):'aws'|'aws-us-gov'{if(isGovMgnRegion(region))return'aws-us-gov';if(region==='us-east-1'||region==='us-west-2')return'aws';throw Error('Unsupported explicit qualified MGN region.');}
export function mgnControlEndpoint(service:'mgn'|'ec2'|'sts',region:string):string{const partition=mgnPartition(region);return'https://'+(partition==='aws-us-gov'&&service==='mgn'?'mgn-fips':service)+'.'+region+'.amazonaws.com';}
export function mgnSourceArn(region:string,account:string,id:string):string{if(!/^\d{12}$/.test(account)||!/^s-[A-Za-z0-9]{17}$/.test(id))throw Error('Invalid exact MGN source identity.');return`arn:${mgnPartition(region)}:mgn:${region}:${account}:source-server/${id}`;}
