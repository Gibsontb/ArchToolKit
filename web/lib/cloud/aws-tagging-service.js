                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {taggingGuide,taggingReportProgram} from './aws-tagging-files.js';
export const AWS_TAGGING_SERVICE={
 id:'aws_service_tagging_report',label:'Export regional tagged-resource coverage (SDK, read only)',
 description:'Deduplicated GetResources metadata to JSON/CSV/Markdown. Save keys only or explicitly approved tag values. Tagged/previously tagged resources only; no complete-estate, sizing or pricing inference. No tagging, compliance-report jobs or resource changes.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected resource-query account ID',control:'text'},
  {id:'types',label:'Resource types (optional, comma-separated)',control:'text',hint:'Examples: ec2:instance, ec2:volume, s3:bucket. Blank requests all types covered by this regional API.'},
  {id:'keys',label:'Required tag keys (optional, comma-separated)',control:'text',hint:'Case-sensitive. Multiple keys use AND; values are unrestricted. Blank includes previously tagged resources with empty tags.'},
  {id:'content',label:'Saved report content',control:'select',default:'keys',hint:'The API returns values during the read. Keys-only mode omits them from saved reports.',options:[{value:'keys',label:'Resource identity and tag keys only'},{value:'values',label:'Resource identity, tag keys and approved values'}]},
  {id:'approved',label:'Owner approved resource/tag metadata read, including transient values',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved read-only metadata report'}]},
  {id:'values_approved',label:'Owner approved retaining tag values in local reports',control:'select',default:'false',showWhen:{input:'content',equals:['values']},options:[{value:'false',label:'Value retention not approved'},{value:'true',label:'Approved values and report boundary'}]},
 ],
 build(values)                                    {
  const text=(key       )=>String(values[key]??'').trim(),list=(key       )=>[...new Set(text(key).split(',').map(v=>v.trim()).filter(Boolean))].sort(),findings          =[],reject=(key       ,message       )=>findings.push(error('aws.tagging.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),types=list('types'),keys=list('keys'),content=text('content');
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Choose one of the four qualified US commercial regions using standard HTTPS. No FIPS/GovCloud qualification is inferred.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact 12-digit account for this regional resource query.');
  if(types.length>100||types.some(v=>v.length>256||!/^[-a-z0-9]+(?::[-a-zA-Z0-9_]+)?$/.test(v)))reject('types','Use up to100 real service[:resourceType] filters, separated by commas.');
  if(keys.length>50||keys.some(v=>Array.from(v).length>128||/[\r\n]/.test(v)))reject('keys','Use up to50 exact nonempty tag keys, each at most128 characters.');
  if(!['keys','values'].includes(content))reject('content','Choose keys-only or explicitly approved tag-value retention.');
  if(text('approved')!=='true')reject('approved','Record owner approval for account/region resource metadata, including transient tag values returned by the API.');
  if(content==='values'&&text('values_approved')!=='true')reject('values_approved','Approve retaining actual tag values before exporting this report workflow.');
  const result=awsServiceModule(region,[blk('provider',{alias:'tagging',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.tagging')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong tagging-query account.'})],['verified_tagging_account'])],taggingGuide,findings);
  result.files['TAGGING-CONFIG.json']=JSON.stringify({region,account,types,keys,content,approved:text('approved')==='true',valuesApproved:content==='values'&&text('values_approved')==='true'},null,2)+'\n';result.files['TAGGING-REPORT.py']=taggingReportProgram;return result;
 },
}                            ;
