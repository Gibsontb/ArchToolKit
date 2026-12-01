import type {Blueprint} from '../kit/blueprint.ts';import {error,type Finding} from '../core/findings.ts';import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {gameLiftQueueGuide,gameLiftQueueProgram} from './aws-gamelift-queue-files.ts';
export const GAMELIFT_QUEUE_REGIONS=['us-east-1','us-east-2','us-west-1','us-west-2']as const;
export const AWS_GAMELIFT_QUEUE_SERVICE={
 id:'aws_service_gamelift_queue',label:'Create a location-restricted GameLift Servers placement queue (SDK)',description:'New queue for 1–5 existing owned ACTIVE managed EC2 fleets, with explicit allowed home regions, latency cap and an existing encrypted SNS topic. No fleets, builds, player records, placements, subscriptions or Streams resources are created. Terraform checks identity; run the reviewed SDK program separately.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected shared resource owner account ID',control:'text'},{id:'name',label:'New queue name',control:'text'},
 {id:'fleets',label:'Existing managed EC2 fleet ARNs, in preference order',control:'text',hint:'1–5 unique same-account fleet ARNs, comma separated. Qualified home regions are the four US commercial regions.'},
 {id:'timeout',label:'Placement timeout',control:'select',default:'300',options:[60,120,300,600].map(value=>({value:String(value),label:value+' seconds'}))},
 {id:'latency',label:'Maximum reported latency per player',control:'select',default:'100',options:[50,100,150,200].map(value=>({value:String(value),label:value+' ms until timeout'})),hint:'Only enforced for placement requests that actually supply player latency data. This does not measure or guarantee latency.'},
 {id:'priority',label:'First placement priority',control:'select',default:'LATENCY',options:[{value:'LATENCY',label:'Reported player latency first'},{value:'COST',label:'Hosting cost first'}]},
 {id:'topic',label:'Existing same-region standard SNS topic ARN',control:'text'},{id:'key',label:'Existing SNS single-region customer managed KMS key ARN',control:'text'},
 {id:'approved',label:'Owner approved fleet locations, metadata, player/event handling, SNS recipients, permissions and costs',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved new placement queue setup'}]}],
 build(values):ReturnType<typeof awsServiceModule>{
  const get=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.gamelift.queue.'+key,message,{path:key}));
  const region=get('aws_region'),account=get('account'),name=get('name'),fleets=get('fleets').split(',').map(value=>value.trim()),timeout=get('timeout'),latency=get('latency'),priority=get('priority'),topic=get('topic'),key=get('key');
  if(!(GAMELIFT_QUEUE_REGIONS as readonly string[]).includes(region))reject('aws_region','Choose a qualified US commercial queue region. GovCloud/FIPS and other offerings are not qualified here.');
  if(!/^\d{12}$/.test(account))reject('account','Use the exact shared 12-digit owner account.');
  if(!/^[A-Za-z0-9-]{1,128}$/.test(name))reject('name','Use a new 1–128 character alphanumeric/hyphen queue name without sensitive information.');
  const pattern=new RegExp('^arn:aws:gamelift:(us-east-[12]|us-west-[12]):'+account+':fleet/fleet-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');
  if(fleets.length<1||fleets.length>5||new Set(fleets).size!==fleets.length||fleets.some(arn=>!pattern.test(arn)))reject('fleets','Use 1–5 unique exact owned managed fleet ARNs in qualified regions; aliases, Anywhere, containers and cross-account fleets require separate workflows.');
  if(!['60','120','300','600'].includes(timeout))reject('timeout','Choose the supported placement timeout.');
  if(!['50','100','150','200'].includes(latency))reject('latency','Choose the supported reported-player latency cap.');
  if(!['LATENCY','COST'].includes(priority))reject('priority','Choose latency or cost first.');
  if(!new RegExp('^arn:aws:sns:'+region+':'+account+':[A-Za-z0-9_-]{1,256}$').test(topic))reject('topic','Use an existing owned same-queue-region standard SNS topic, not a FIFO topic.');
  if(!new RegExp('^arn:aws:kms:'+region+':'+account+':key/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$').test(key))reject('key','Use the exact owned same-queue-region single-region customer managed symmetric KMS key ARN configured on SNS.');
  if(get('approved')!=='true')reject('approved','Record actual owner handling, recipient, permission, boundary and cost approval.');
  if(findings.length)return {files:{},findings};
  const c={region,account,name,fleets,timeout:Number(timeout),latency:Number(latency),priority,topic,key,approved:true};
  const result=awsServiceModule(region,[blk('provider',{alias:'placement',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.placement')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong GameLift placement account.'})],['verified_queue_owner'])],gameLiftQueueGuide,findings);
  result.files['QUEUE-CONFIG.json']=JSON.stringify(c,null,2)+'\n';result.files['QUEUE.py']=gameLiftQueueProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 }
}as const satisfies Blueprint;
