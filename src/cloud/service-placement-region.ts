import type {BlueprintValues} from '../kit/blueprint.ts';
import {AWS_REGIONS} from '../kit/regions.ts';
export interface RawAwsRegionBinding{readonly status:'literal'|'unresolved'|'unbound';readonly source:'provider'|'resource';readonly region?:string}
/** A raw resource override wins over its provider; the page header is only a seed. */
export function rawAwsRegionBinding(values:BlueprintValues,blueprint?:string,inputKeys?:readonly string[]):RawAwsRegionBinding|undefined{
 if(!blueprint?.startsWith('res_aws_'))return;
 const declared=(key:string)=>!inputKeys||inputKeys.includes(key);
 const resource=declared('r.region')?values['r.region']:undefined;
 const source=resource!==undefined&&resource!==null&&String(resource).trim()!==''?'resource':'provider';
 const raw=source==='resource'?resource:declared('p.region')?values['p.region']:undefined;
 if(raw===undefined||raw===null||String(raw).trim()==='')return{status:'unbound',source};
 const region=typeof raw==='string'?raw.trim():'';
 return AWS_REGIONS.includes(region)?{status:'literal',source,region}:{status:'unresolved',source};
}

/** Export placement follows the generated form, which can override the page seed. */
export function servicePlacementRegion(platform:string,values:BlueprintValues,reference:string,blueprint?:string,inputKeys?:readonly string[]):string{
 if(platform!=='aws'||blueprint==='stack')return reference.trim();
 const raw=rawAwsRegionBinding(values,blueprint,inputKeys);
 if(raw)return raw.status==='literal'?raw.region!:raw.status==='unbound'?'UNBOUND':'UNRESOLVED';
 if(blueprint==='cfn:AWS::Cases::Domain'&&values.cases_setup!=='NEW_DOMAIN_EXISTING_INSTANCE')return reference.trim();
 if(blueprint==='cfn:AWS::IoT::Job'&&!['SNAPSHOT_THINGS','SNAPSHOT_STATIC_GROUP','CONTINUOUS_STATIC_GROUP'].includes(String(values.iot_job_setup)))return reference.trim();
 if(blueprint==='cfn:AWS::IoT::JobTemplate'&&values.iot_job_setup!=='INLINE_TEMPLATE')return reference.trim();
 for(const key of ['aws_region','p.region','r.region','region']){
  if(inputKeys&&!inputKeys.includes(key))continue;
  const value=values[key];
  if(typeof value==='string'&&AWS_REGIONS.includes(value.trim()))return value.trim();
 }
 return reference.trim();
}
