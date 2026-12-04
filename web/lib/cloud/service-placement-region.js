                                                         
import {AWS_REGIONS} from '../kit/regions.js';

/** Export placement follows the generated form, which can override the page seed. */
export function servicePlacementRegion(platform       ,values                ,reference       ,blueprint        ,inputKeys                   )       {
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
