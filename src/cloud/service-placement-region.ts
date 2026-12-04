import type {BlueprintValues} from '../kit/blueprint.ts';
import {AWS_REGIONS} from '../kit/regions.ts';

/** Export placement follows the generated form, which can override the page seed. */
export function servicePlacementRegion(platform:string,values:BlueprintValues,reference:string,blueprint?:string,inputKeys?:readonly string[]):string{
 if(platform!=='aws'||blueprint==='stack')return reference.trim();
 if(blueprint==='cfn:AWS::Cases::Domain'&&values.cases_setup!=='NEW_DOMAIN_EXISTING_INSTANCE')return reference.trim();
 if(blueprint==='cfn:AWS::IoT::Job'&&values.iot_job_setup!=='SNAPSHOT_THINGS')return reference.trim();
 for(const key of ['aws_region','p.region','r.region','region']){
  if(inputKeys&&!inputKeys.includes(key))continue;
  const value=values[key];
  if(typeof value==='string'&&AWS_REGIONS.includes(value.trim()))return value.trim();
 }
 return reference.trim();
}
