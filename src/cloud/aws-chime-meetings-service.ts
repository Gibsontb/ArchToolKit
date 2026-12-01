import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{blk,dat,x}from'../terraform/blueprints/migration/common.ts';import{awsServiceModule,awsServiceRegion}from'./aws-service-module.ts';import{chimeMeetingGuide,chimeMeetingProgram}from'./aws-chime-meetings-files.ts';
export const AWS_CHIME_MEETINGS_SERVICE={
 id:'aws_service_chime_meeting_inspect',label:'Inspect one existing Chime SDK meeting (SDK)',description:'Read-only dedicated-namespace GetMeeting metadata with exact owner/control/media region checks. Omits external IDs, media URLs and attendee/token data from saved reports. No meeting creation, joining, calls or migration execution.',emits:[],
 inputs:[{...awsServiceRegion,label:'Meeting control region'},
  {id:'account',label:'Expected meeting owner and querying account ID',control:'text'},
  {id:'meeting',label:'Existing dedicated-namespace meeting ARN',control:'text',hint:'Use the application owner’s actual regional arn:aws:chime:REGION:ACCOUNT:meeting/UUID. No ListMeetings operation exists in this namespace.'},
  {id:'media_region',label:'Expected media processing region',control:'select',blankLabel:'Select the approved media region',options:awsServiceRegion.options!.filter(option=>['us-east-1','us-east-2','us-west-1','us-west-2'].includes(option.value))},
  {id:'approved',label:'Owner approved transient meeting metadata read and minimized report retention',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved account, meeting and control/media boundaries'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),region=text('aws_region'),account=text('account'),meeting=text('meeting'),mediaRegion=text('media_region'),findings:Finding[]=[];
  const reject=(key:string,message:string)=>findings.push(error('aws.chime-meetings.'+key,message,{path:key}));
  if(!['us-east-1','us-west-2'].includes(region))reject('aws_region','Choose the initially qualified Virginia or Oregon dedicated Meetings control endpoint; media region is a separate selection.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact expected 12-digit meeting owner/query account.');
  if(!/^arn:aws:chime:(?:us-east-1|us-west-2):\d{12}:meeting\/[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$/.test(meeting)||!meeting.startsWith('arn:aws:chime:'+region+':'+account+':meeting/'))reject('meeting','Use the exact selected account/control-region dedicated namespace meeting ARN; legacy namespace ARNs are not translated.');
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(mediaRegion))reject('media_region','Select the independently approved expected media region.');
  if(values.approved!=='true')reject('approved','Record owner approval for transient metadata read and minimized report retention in both control/media boundaries.');
  if(findings.length)return{files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'meetings',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.meetings')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong meeting query account.'})],['verified_meeting_account'])],chimeMeetingGuide,findings);
  result.files['MEETING-CONFIG.json']=JSON.stringify({region,account,meetingArn:meeting,mediaRegion,approved:true},null,2)+'\n';result.files['INSPECT.py']=chimeMeetingProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 },
}as const satisfies Blueprint;
