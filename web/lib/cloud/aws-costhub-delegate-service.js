                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {costHubDelegateGuide,costHubDelegateProgram} from './aws-costhub-delegate-files.js';
export const AWS_COSTHUB_DELEGATE_SERVICE={
 id:'aws_service_costhub_delegate',label:'Register one enrolled member as Cost Optimization Hub administrator (SDK)',
 description:'Register one existing Active organization member from the actual management account. Requires existing enrollment and trusted access. Never replaces a different administrator, enables enrollment or changes preferences. SDK writes; Terraform checks identity only.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Actual management account ID',control:'text'},{id:'organization',label:'Existing organization ID',control:'text'},{id:'delegate',label:'Existing enrolled member account ID',control:'text'},
  {id:'approved',label:'Organization owner approved delegated access to recommendations and preference management',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved exact member and organization data scope'}]},
 ],
 build(values)                                    {
  const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(key       ,message       )=>findings.push(error('aws.costhub.delegate.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),organization=text('organization'),delegate=text('delegate');
  if(region!=='us-east-1')reject('aws_region','This commercial control workflow uses us-east-1 standard TLS; no GovCloud/FIPS qualification.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the actual management account ID.');
  if(!/^o-[a-z0-9]{10,32}$/.test(organization))reject('organization','Enter the exact existing organization ID.');
  if(!/^\d{12}$/.test(delegate)||delegate===account)reject('delegate','Enter a different existing enrolled member account.');
  if(text('approved')!=='true')reject('approved','Approve this member’s organization recommendation access and preference administration.');
  const result=awsServiceModule(region,[blk('provider',{alias:'costhub',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.costhub')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong controlling account.'})],['verified_delegate_owner'])],costHubDelegateGuide,findings);
  result.files['DELEGATE-CONFIG.json']=JSON.stringify({region,account,organization,delegate,approved:text('approved')==='true'},null,2)+'\n';result.files['DELEGATE.py']=costHubDelegateProgram;return result;
 },
}                            ;
