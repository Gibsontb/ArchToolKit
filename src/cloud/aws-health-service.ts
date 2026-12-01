import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {healthGuide,healthReportProgram} from './aws-health-files.ts';
export const AWS_HEALTH_SERVICE={
 id:'aws_service_health_report',label:'Export account Health event advisories for migration planning (SDK)',
 description:'Read-only paginated event summaries to JSON/CSV/Markdown. Multiple statuses/categories; no detailed event messages, affected entities, organization aggregation or changes. Existing eligible Health API support-plan access required; Terraform only checks identity.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected account ID',control:'text'},
  {id:'statuses',label:'Event statuses',control:'checklist',default:'open,upcoming',options:[{value:'open',label:'Open'},{value:'upcoming',label:'Upcoming'},{value:'closed',label:'Closed (available API history)'}]},
  {id:'categories',label:'Event categories',control:'checklist',default:'issue,scheduledChange,accountNotification',options:[{value:'issue',label:'Service issues'},{value:'scheduledChange',label:'Scheduled changes'},{value:'accountNotification',label:'Account notifications'}]},
  {id:'services',label:'Health service codes (optional, comma-separated)',control:'text',hint:'Blank reads all services. Use Health codes such as EC2 or RDS, not product display names.'},
  {id:'approved',label:'Owner approved account event metadata and verified existing Health API access',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved read-only account report'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.health.'+key,message,{path:key}));
  const list=(key:string)=>[...new Set((Array.isArray(values[key])?values[key] as string[]:text(key).split(',')).map(value=>String(value).trim()).filter(Boolean))].sort();
  const region=text('aws_region'),account=text('account'),statuses=list('statuses'),categories=list('categories'),services=list('services');
  if(!['us-east-1','us-east-2'].includes(region))reject('aws_region','Select the verified active Health control region: us-east-1 or us-east-2. These are control endpoints, not workload filters; no FIPS/GovCloud qualification.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact 12-digit account whose event summaries are authorized.');
  if(!statuses.length||statuses.some(s=>!['open','upcoming','closed'].includes(s)))reject('statuses','Select one or more documented event statuses.');
  if(!categories.length||categories.some(s=>!['issue','scheduledChange','accountNotification'].includes(s)))reject('categories','Select supported categories. Investigation appears in SDK enums but AWS currently documents it as unsupported.');
  if(services.length>10||services.some(s=>!/^\S{2,30}$/.test(s)||/[:/]/.test(s)))reject('services','Use up to ten actual Health service codes (2–30 characters, no spaces, colon or slash) separated by commas, or leave blank.');
  if(text('approved')!=='true')reject('approved','Record data-owner approval and existing eligible Health API access; this workflow does not buy or upgrade support.');
  const result=awsServiceModule(region,[blk('provider',{alias:'health',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.health')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Health event account.'})],['verified_health_account'])],healthGuide,findings);
  result.files['HEALTH-CONFIG.json']=JSON.stringify({region,account,statuses,categories,services,approved:text('approved')==='true'},null,2)+'\n';result.files['HEALTH-REPORT.py']=healthReportProgram;return result;
 },
}as const satisfies Blueprint;
