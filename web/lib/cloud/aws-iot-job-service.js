                                                                  
import {error,            } from '../core/findings.js';
import {iotJobFiles} from './aws-iot-job-files.js';
import {iotJobTemplateFiles} from './aws-iot-job-template-files.js';
import {iotGroupJobFiles} from './aws-iot-group-job-files.js';
import {iotContinuousGroupJobFiles} from './aws-iot-continuous-group-job-files.js';
import {parseUniqueJson} from '../core/strict-json.js';
export const IOT_JOB_REGIONS=['us-east-1','us-west-2']         ;
export function withIotJobSetup(source          ,kind                 ='job')          {
 const templateMode=kind==='template',mode=templateMode?'INLINE_TEMPLATE':'SNAPSHOT_THINGS';
 const when={input:'iot_job_setup',equals:templateMode?[mode]:[mode,'SNAPSHOT_STATIC_GROUP','CONTINUOUS_STATIC_GROUP']};
 const select=(id       ,label       ,options         ,value        )               =>({id,label,control:'select',showWhen:when,options:options.map(value=>({value,label:value})),...(value?{default:value}:{blankLabel:'Choose a value'})});
 const number=(id       ,label       ,min       ,max       )               =>({id,label,control:'number',showWhen:when,min,max});
 return {...source,description:source.description+(templateMode?' Optional reusable inline job template with reviewed rollout, abort, retry and timeout controls. No device targets or job execution are created by this template.':' Guided explicit-thing snapshots and static-group snapshot/continuous jobs. Continuous mode requires future-membership acknowledgment. Applying the exported template can initiate device operations; generation and preflight do not execute devices.'),
 get inputs(){if(source.load&&source.inputs.length===0)return [];return [
 {id:'iot_job_setup',label:templateMode?'Job template setup':'Job setup',control:'select',default:'RAW',options:[{value:'RAW',label:templateMode?'Single JobTemplate resource':'Single Job resource'},{value:mode,label:templateMode?'Guided reusable inline template':'Guided snapshot for explicit existing things'},...(!templateMode?[{value:'SNAPSHOT_STATIC_GROUP',label:'Guided snapshot for one existing static thing group'},{value:'CONTINUOUS_STATIC_GROUP',label:'Guided continuous job for one existing static thing group'}]:[])]},
 ...source.inputs.map(input=>({...input,showWhen:{input:'iot_job_setup',equals:['RAW']}})),
 select('aws_region','Approved job region',[...IOT_JOB_REGIONS]),
 {id:'iot_job_account',label:'Approved AWS account ID',control:'text',showWhen:when},
 {id:'iot_job_id',label:templateMode?'New job template ID':'New job ID',control:'text',showWhen:when},
 ...(templateMode?[{id:'iot_job_description',label:'Template description (1–2028 characters)',control:'text',showWhen:when}                  ]:[
 {id:'iot_job_targets',label:'Existing thing ARNs (JSON array, 1–100)',control:'textarea',showWhen:{input:'iot_job_setup',equals:['SNAPSHOT_THINGS']}}                  ,
 ...[{id:'iot_job_group',label:'Existing static thing-group ARN',control:'text'},{id:'iot_job_group_id',label:'Owner-reviewed immutable thing-group ID',control:'text'},{id:'iot_job_group_version',label:'Owner-reviewed thing-group version',control:'number',min:1,max:Number.MAX_SAFE_INTEGER}].map(input=>({...input,showWhen:{input:'iot_job_setup',equals:['SNAPSHOT_STATIC_GROUP','CONTINUOUS_STATIC_GROUP']}}                  ))]),
 ...(!templateMode?[{id:'iot_job_future_membership',label:'Future group members may execute this job without another per-device review; duration, population and cost are not capped by preflight',control:'select',default:'false',options:[{value:'false',label:'Not acknowledged'},{value:'true',label:'Acknowledged and included in owner review'}],showWhen:{input:'iot_job_setup',equals:['CONTINUOUS_STATIC_GROUP']}}                  ]:[]),
 {id:'iot_job_document',label:'Owner-reviewed inline job document (JSON object)',control:'textarea',showWhen:when,hint:'No command content is interpreted or executed here. Keep secrets and classified data out of the export.'},
 number('iot_job_rate','Maximum notifications per minute',1,1000),
 select('iot_job_abort_failure','Abort failure type',['FAILED','REJECTED','TIMED_OUT','ALL']),
 number('iot_job_abort_percent','Abort threshold percentage (up to 2 decimals)',0.01,100),
 number('iot_job_abort_min','Minimum notified things before abort',1,100),
 select('iot_job_retry_failure','Retry failure type',['FAILED','TIMED_OUT','ALL']),
 number('iot_job_retries','Retries per failed execution',0,10),
 number('iot_job_timeout','In-progress timeout (minutes)',1,10080),
 {id:'iot_job_authorization',label:'Owner / document / recovery approval reference',control:'text',showWhen:when},
 select('iot_job_approved',templateMode?'Reusable document/artifact permissions, future-job controls, recovery, boundary and charges reviewed':'Targets, document/artifact permissions, recovery, classification boundary and charges reviewed',['false','true'],'false'),
 ]                    ;},
 build(values,name){
  if(values.iot_job_setup===undefined||values.iot_job_setup===''||values.iot_job_setup==='RAW')return source.build(values,name);
  const continuousMode=!templateMode&&values.iot_job_setup==='CONTINUOUS_STATIC_GROUP';
  const groupMode=!templateMode&&(values.iot_job_setup==='SNAPSHOT_STATIC_GROUP'||continuousMode);
  const findings          =[],reject=(key       ,message       )=>findings.push(error('aws.iotjob.'+key,message,{path:key}));
  const text=(key       )=>String(values[key]??''),account=text('iot_job_account'),region=text('aws_region'),jobId=text('iot_job_id'),document=text('iot_job_document'),authorization=text('iot_job_authorization');
  if(values.iot_job_setup!==mode&&!groupMode)reject('iot_job_setup','Choose RAW or the offered guided setup.');
  if(!IOT_JOB_REGIONS.includes(region                                  ))reject('aws_region','Choose a qualified commercial recipe region.');
  if(!/^\d{12}$/.test(account))reject('iot_job_account','Enter the exact 12-digit target account.');
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(jobId))reject('iot_job_id','Use a new job ID of 1–64 letters, numbers, hyphens or underscores.');
  let targets         =[];
  if(!templateMode&&!groupMode)try{const parsed        =JSON.parse(text('iot_job_targets'));if(!Array.isArray(parsed)||parsed.length<1||parsed.length>100||parsed.some(x=>typeof x!=='string'||!new RegExp('^arn:aws:iot:'+region+':'+account+':thing/[a-zA-Z0-9:_-]{1,128}$').test(x))||new Set(parsed).size!==parsed.length)throw Error();targets=parsed;}catch{reject('iot_job_targets','Supply 1–100 unique literal thing ARNs in this exact account and region; groups and intrinsic references are outside this recipe.');}
  const groupArn=text('iot_job_group'),groupId=text('iot_job_group_id'),groupVersion=Number(values.iot_job_group_version);
  if(groupMode){
   if(!new RegExp('^arn:aws:iot:'+region+':'+account+':thinggroup/[a-zA-Z0-9:_-]{1,128}$').test(groupArn))reject('iot_job_group','Use one literal static thing-group ARN in the exact account/region.');
   if(!/^[a-zA-Z0-9-]{1,128}$/.test(groupId))reject('iot_job_group_id','Record the exact immutable existing group ID from the owner-reviewed metadata.');
   if(values.iot_job_group_version===undefined||values.iot_job_group_version===''||typeof values.iot_job_group_version==='boolean'||!Number.isSafeInteger(groupVersion)||groupVersion<1)reject('iot_job_group_version','Record a positive safe integer group version.');
   targets=[groupArn];
  }
  const description=text('iot_job_description');
  if(templateMode&&(!description||description.length>2028||description!==description.trim()||/\p{C}/u.test(description)))reject('iot_job_description','Use a nonempty trimmed description up to 2028 characters without Unicode control/format characters.');
  try{const d        =parseUniqueJson(document);if(!d||Array.isArray(d)||typeof d!=='object'||new TextEncoder().encode(document).length>32768||/\$\{/.test(document))throw Error();}catch{reject('iot_job_document','Supply a unique-key, finite JSON object of at most 32768 UTF-8 bytes without substitution placeholders. Review device-specific semantics separately.');}
  const integer=(key       ,min       ,max       )=>{const raw=values[key],n=Number(raw);if(raw===undefined||raw===''||typeof raw==='boolean'||!Number.isInteger(n)||n<min||n>max)reject(key,`Enter an integer from ${min} to ${max}.`);return n;};
  const rate=integer('iot_job_rate',1,1000),minimum=integer('iot_job_abort_min',1,100),retries=integer('iot_job_retries',0,10),timeout=integer('iot_job_timeout',1,10080),percent=Number(values.iot_job_abort_percent);
  if(!templateMode&&!groupMode&&minimum>targets.length)reject('iot_job_abort_min','Abort minimum must not exceed the explicit target count.');
  if(values.iot_job_abort_percent===undefined||values.iot_job_abort_percent===''||typeof values.iot_job_abort_percent==='boolean'||!Number.isFinite(percent)||percent<=0||percent>100||Math.abs(percent*100-Math.round(percent*100))>1e-8)reject('iot_job_abort_percent','Use a positive percentage up to 100 with at most two decimal places.');
  const failure=text('iot_job_abort_failure'),retry=text('iot_job_retry_failure');
  if(!['FAILED','REJECTED','TIMED_OUT','ALL'].includes(failure))reject('iot_job_abort_failure','Select an abort failure type.');
  if(!['FAILED','TIMED_OUT','ALL'].includes(retry))reject('iot_job_retry_failure','Select a retry failure type.');
  if(!authorization||authorization.length>256||authorization!==authorization.trim()||/[\u0000-\u001f\u007f-\u009f]/.test(authorization))reject('iot_job_authorization','Record a bounded owner approval reference without control characters.');
  if(continuousMode&&values.iot_job_future_membership!=='true')reject('iot_job_future_membership','Explicitly acknowledge future membership execution and uncapped future population, concurrency, duration and cost in the owner review.');
  if(values.iot_job_approved!=='true')reject('iot_job_approved','Owner review must be recorded before export. This is not an authorization grant.');
  if(findings.length)return {files:{},findings};
  const request={jobId,targets,document,targetSelection:continuousMode?'CONTINUOUS':'SNAPSHOT',jobExecutionsRolloutConfig:{maximumPerMinute:rate},abortConfig:{criteriaList:[{failureType:failure,action:'CANCEL',thresholdPercentage:percent,minNumberOfExecutedThings:minimum}]},jobExecutionsRetryConfig:{criteriaList:[{failureType:retry,numberOfRetries:retries}]},timeoutConfig:{inProgressTimeoutInMinutes:timeout}};
  const properties={JobId:jobId,Targets:targets,Document:document,TargetSelection:continuousMode?'CONTINUOUS':'SNAPSHOT',JobExecutionsRolloutConfig:{MaximumPerMinute:rate},AbortConfig:{CriteriaList:[{FailureType:failure,Action:'CANCEL',ThresholdPercentage:percent,MinNumberOfExecutedThings:minimum}]},JobExecutionsRetryConfig:{CriteriaList:[{FailureType:retry,NumberOfRetries:retries}]},TimeoutConfig:{InProgressTimeoutInMinutes:timeout}};
  const templateRequest={jobTemplateId:jobId,description,document,jobExecutionsRolloutConfig:request.jobExecutionsRolloutConfig,abortConfig:request.abortConfig,jobExecutionsRetryConfig:request.jobExecutionsRetryConfig,timeoutConfig:request.timeoutConfig};
  const selectedProperties=templateMode?{JobTemplateId:jobId,Description:description,Document:document,JobExecutionsRolloutConfig:properties.JobExecutionsRolloutConfig,AbortConfig:properties.AbortConfig,JobExecutionsRetryConfig:{RetryCriteriaList:properties.JobExecutionsRetryConfig.CriteriaList},TimeoutConfig:properties.TimeoutConfig}:properties;
  const result=source.build(Object.fromEntries(Object.entries(selectedProperties).map(([key,value])=>[key,typeof value==='object'?JSON.stringify(value):value])),name);
  if(result.findings?.some(f=>f.severity==='error'))return {files:{},findings:result.findings};
  const template=JSON.parse(result.files['template.json'] );template.Conditions={ApprovedBoundary:{'Fn::And':[{'Fn::Equals':[{Ref:'AWS::AccountId'},account]},{'Fn::Equals':[{Ref:'AWS::Region'},region]}]}};template.Resources.Service.Condition='ApprovedBoundary';template.Outputs={BoundaryMatches:{Value:{'Fn::If':['ApprovedBoundary','true','false']}},[templateMode?'JobTemplateArn':'JobArn']:{Value:{'Fn::GetAtt':['Service','Arn']},Condition:'ApprovedBoundary'}};
  return {files:{'template.json':JSON.stringify(template,null,2)+'\n',...(templateMode?iotJobTemplateFiles({account,region,authorization,request:templateRequest}):continuousMode?iotContinuousGroupJobFiles({account,region,authorization,request,group:{id:groupId,version:groupVersion},futureMembershipAcknowledged:true}):groupMode?iotGroupJobFiles({account,region,authorization,request,group:{id:groupId,version:groupVersion}}):iotJobFiles({account,region,authorization,request}))},findings:result.findings};
 }};
}
