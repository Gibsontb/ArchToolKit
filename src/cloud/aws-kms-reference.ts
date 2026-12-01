import{awsServicePartition}from'./aws-service-module.ts';
/** Syntax/location check only; existence, ownership, policy and key state are separate. */
export function validRegionalKmsReference(key:string,region:string):boolean{
 const id='(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|mrk-[0-9a-f]{32})',alias='alias/[A-Za-z0-9/_-]{1,250}';
 if(new RegExp('^(?:'+id+'|'+alias+')$').test(key))return true;
 const match=new RegExp('^arn:([^:]+):kms:([^:]+):[0-9]{12}:(?:key/'+id+'|'+alias+')$').exec(key);
 return !!match&&match[1]===awsServicePartition(region)&&match[2]===region;
}
