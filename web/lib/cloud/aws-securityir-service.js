                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {securityirGuide,securityirProgram} from './aws-securityir-files.js';
export const AWS_SECURITYIR_SERVICE={
 id:'aws_service_securityir_memberships',label:'Export accessible membership summaries (SDK, read only)',
 description:'Paginated membership IDs, owner accounts, home regions and status only. No membership purchase/cancellation, case investigation, contacts, attachments, role changes or incident-response readiness certification. Terraform checks caller identity only.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected calling account ID',control:'text'},
  {id:'approved',label:'Owner approved accessible membership metadata and local report boundary',control:'select',default:'false',hint:'Accessible memberships can have a different managing account/home region. The report preserves that identity; it does not claim the calling account owns or is covered by them.',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved accessible membership summaries'}]},
 ],
 build(values)                                    {
  const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(key       ,message       )=>findings.push(error('aws.securityir.'+key,message,{path:key})),region=text('aws_region'),account=text('account');
  if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Choose a qualified US commercial Security Incident Response endpoint: east1, east2 or west2. No FIPS/GovCloud path is qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact 12-digit calling account.');
  if(text('approved')!=='true')reject('approved','Record owner approval covering all membership summaries this principal can access and their report boundary.');
  const result=awsServiceModule(region,[blk('provider',{alias:'securityir',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.securityir')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Security Incident Response calling account.'})],['verified_securityir_caller'])],securityirGuide,findings);
  result.files['SECURITYIR-CONFIG.json']=JSON.stringify({region,account,approved:text('approved')==='true'},null,2)+'\n';result.files['MEMBERSHIPS.py']=securityirProgram;return result;
 },
}                            ;
