import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {a2iGuide,a2iProgram} from './aws-a2i-files.ts';
export const AWS_A2I_SERVICE={
 id:'aws_service_a2i_private_loop',label:'Run a reviewed custom task with an existing private workteam (SDK)',
 description:'Existing A2I customer only. Captured flow/team baseline, Cognito private workers, explicit KMS output key and one confirmed runtime start. No payload collected here, public/vendor workers, workforce invitation or automatic task execution. Terraform checks identity only.',emits:[],
 inputs:[{id:'service_existing_customer',label:'This account already has access to the A2I feature',control:'toggle',default:false},awsServiceRegion,{id:'account',label:'Expected execution account ID',control:'text'},
  {id:'flow',label:'Existing custom flow definition ARN',control:'text'},
  {id:'workteam',label:'Approved private workteam ARN',control:'text',hint:'Same account and region, workteam/private-crowd/NAME. Public and vendor workforces are excluded.'},
  {id:'kms',label:'Expected output KMS key ARN',control:'text',hint:'Use the exact key ARN recorded by the existing flow; aliases and unqualified encryption are excluded.'},
  {id:'loop',label:'New human-loop name',control:'text'},
  {id:'approved',label:'Owner approved metadata retention, private recipients, input/output and billable task procedure',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved private custom task boundary'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.a2i.'+key,message,{path:key})),region=text('aws_region'),account=text('account'),flow=text('flow'),workteam=text('workteam'),kms=text('kms'),loop=text('loop');
  if(text('service_existing_customer')!=='true')reject('service_existing_customer','Verify existing access to the specific A2I feature; this does not enable new-customer access.');
  if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Use qualified US commercial east1/east2/west2 HTTPS; no FIPS/GovCloud lane is qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact execution account ID.');
  const prefix='arn:aws:sagemaker:'+region+':'+account+':';
  if(!flow.startsWith(prefix+'flow-definition/')||!/^\S+$/.test(flow)||!/^([a-z0-9])(-*[a-z0-9]){0,62}$/.test(flow.slice((prefix+'flow-definition/').length)))reject('flow','Use an existing same-account/region custom flow definition ARN.');
  if(!workteam.startsWith(prefix+'workteam/private-crowd/')||!/[A-Za-z0-9]$/.test(workteam)||!/^[A-Za-z0-9](-*[A-Za-z0-9]){0,62}$/.test(workteam.slice((prefix+'workteam/private-crowd/').length)))reject('workteam','Use the exact approved same-account/region private-crowd workteam ARN.');
  const keyPrefix='arn:aws:kms:'+region+':'+account+':key/';if(!kms.startsWith(keyPrefix)||!/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|mrk-[0-9a-f]{32})$/.test(kms.slice(keyPrefix.length)))reject('kms','Use the exact same-account/region KMS key ARN, not an alias or bare key ID.');
  if(loop.length>63||!/^[a-z0-9](-*[a-z0-9])*$/.test(loop))reject('loop','Use a new 1–63 character lowercase alphanumeric/hyphen task name.');
  if(text('approved')!=='true')reject('approved','Record owner approval for retained flow/team metadata, actual recipients, payload/output boundary and billable runtime procedure.');
  if(findings.length)return {files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'a2i',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.a2i')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong A2I execution account.'})],['verified_a2i_account'])],a2iGuide,findings);
  result.files['A2I-CONFIG.json']=JSON.stringify({region,account,flow,workteam,kms,loop,existingCustomer:text('service_existing_customer')==='true',approved:text('approved')==='true'},null,2)+'\n';result.files['HUMAN-LOOP.py']=a2iProgram;return result;
 },
}as const satisfies Blueprint;
