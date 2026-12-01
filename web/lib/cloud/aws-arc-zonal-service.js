                                                   import {error,            } from '../core/findings.js';
import {blk,dat,x} from '../terraform/blueprints/migration/common.js';import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {arcZonalGuide,arcZonalProgram} from './aws-arc-zonal-files.js';
export const ARC_ZONAL_DURATIONS=['1m','5m','15m','30m','1h','2h','4h','8h','12h','24h','48h','72h']        ;
export const AWS_ARC_ZONAL_SERVICE={
 id:'aws_service_arc_zonal_shift',label:'Temporarily shift an existing ALB/NLB away from one AZ (SDK)',
 description:'Capture existing eligibility/topology, then explicitly confirm one temporary zonal shift. No load-balancer attribute changes, autoshift enablement, cancel/extend or automatic execution. Expiry permits traffic to return.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected execution account ID',control:'text'},{id:'resource',label:'Existing ALB or NLB ARN',control:'text'},{id:'away',label:'Availability Zone ID to shift away from',control:'text',hint:'Use the actual AZ ID from ARC/EC2, such as use1-az1, rather than an account-specific zone letter.'},
 {id:'duration',label:'Shift duration before routing eligibility returns',control:'select',default:'15m',options:ARC_ZONAL_DURATIONS.map(value=>({value,label:value})),hint:'Expiry is automatic routing eligibility restoration, not a verified safe rollback. Approve capacity and restoration before starting.'},
 {id:'change',label:'Approved nonsecret change reference',control:'text',hint:'1–64 letters/digits/underscores/hyphens. No customer data, secrets or incident narrative.'},
 {id:'approved',label:'Owner approved metadata retention, target capacity/topology, temporary routing and expiry/restoration',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved manual zonal-shift procedure'}]}],
 build(values)                                    {
  const get=(key       )=>String(values[key]??'').trim(),region=get('aws_region'),account=get('account'),resource=get('resource'),away=get('away'),duration=get('duration'),change=get('change'),findings          =[];
  const reject=(key       ,message       )=>findings.push(error('aws.arc.zonal.'+key,message,{path:key}));
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Use a qualified US commercial HTTPS region. No GovCloud/FIPS lane is qualified here.');
  if(!/^\d{12}$/.test(account))reject('account','Use the exact execution account ID.');
  if(!new RegExp('^arn:aws:elasticloadbalancing:'+region+':'+account+':loadbalancer/(app|net)/[A-Za-z0-9-]{1,32}/[0-9a-f]{16}$').test(resource))reject('resource','Use the exact existing same-account/region Application or Network Load Balancer ARN.');
  if(away.length>20||!/^[a-z0-9]+-az[0-9]+$/.test(away))reject('away','Use a regular AZ ID, not a zone letter, Local Zone or Outpost. Runtime discovery verifies membership.');
  if(!(ARC_ZONAL_DURATIONS                     ).includes(duration))reject('duration','Choose the approved temporary duration.');
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(change))reject('change','Use a nonsecret 1–64 character change reference.');
  if(get('approved')!=='true')reject('approved','Record owner approval for metadata, topology/capacity, routing, costs and restoration.');
  if(findings.length)return {files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'zonal',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.zonal')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong zonal-shift execution account.'})],['verified_zonal_account'])],arcZonalGuide,findings);
  result.files['ZONAL-CONFIG.json']=JSON.stringify({region,account,resource,away,duration,change,approved:true},null,2)+'\n';result.files['ZONAL.py']=arcZonalProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 }
}                            ;
