import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {costHubGuide,costHubProgram} from './aws-costhub-files.ts';

export const AWS_COSTHUB_SERVICE={
 id:'aws_service_costhub_preferences',label:'Existing-account cost recommendation preferences (SDK)',
 description:'Explicit estimation, discount visibility and commitment preferences for an already enrolled account. SDK applies the preferences; Terraform only verifies caller identity. No enrollment, organization changes, resource resizing or purchases.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Existing enrolled account ID',control:'text'},
  {id:'billing',label:'Billing transfer context',control:'select',blankLabel:'Select verified billing context',options:[{value:'regular',label:'Regular account / not a billing-transfer bill source'},{value:'bill-source',label:'Billing-transfer bill source (before discounts only)'}]},
  {id:'mode',label:'Savings estimation basis',control:'select',blankLabel:'Select estimation basis',options:[{value:'BeforeDiscounts',label:'Public on-demand prices — before discounts'},{value:'AfterDiscounts',label:'Account discounts and existing commitments'}]},
  {id:'visibility',label:'Member account access to after-discount estimates',control:'select',blankLabel:'Select visibility',options:[{value:'None',label:'None — hide after-discount estimates from members'},{value:'All',label:'All — allow members to see after-discount estimates'}]},
  {id:'term',label:'Recommendation commitment term',control:'select',blankLabel:'Select term',options:[{value:'highest',label:'Highest overall savings (default 3 years)'},{value:'OneYear',label:'1 year'},{value:'ThreeYears',label:'3 years'}]},
  {id:'payment',label:'Recommendation payment preference',control:'select',blankLabel:'Select payment',options:[{value:'highest',label:'Highest overall savings (default all upfront)'},{value:'NoUpfront',label:'No upfront'},{value:'PartialUpfront',label:'Partial upfront'},{value:'AllUpfront',label:'All upfront'}]},
  {id:'approved',label:'Owner approved existing enrollment, billing context and all account-wide preference changes',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved exact account and preferences'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.costhub.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),billing=text('billing'),mode=text('mode'),visibility=text('visibility'),term=text('term'),payment=text('payment');
  if(region!=='us-east-1')reject('aws_region','Cost Optimization Hub uses the commercial US East (N. Virginia) control endpoint here. This is not the workload deployment region; no GovCloud/FIPS access is qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the 12-digit account with existing Active enrollment.');
  if(!['regular','bill-source'].includes(billing))reject('billing','Select owner-verified billing-transfer context.');
  if(!['BeforeDiscounts','AfterDiscounts'].includes(mode)||billing==='bill-source'&&mode==='AfterDiscounts')reject('mode','Select a supported basis. Billing-transfer bill-source accounts cannot enable AfterDiscounts.');
  if(!['None','All'].includes(visibility))reject('visibility','Select member visibility explicitly; this setting can expose discounted estimates.');
  if(!['highest','OneYear','ThreeYears'].includes(term))reject('term','Select the recommendation term.');
  if(!['highest','NoUpfront','PartialUpfront','AllUpfront'].includes(payment))reject('payment','Select the recommendation payment preference.');
  if(text('approved')!=='true')reject('approved','Record owner approval of enrollment, billing context, account-wide estimates and visibility.');
  const preferredCommitment={...(term==='highest'?{}:{term}),...(payment==='highest'?{}:{paymentOption:payment})};
  const desired={savingsEstimationMode:mode,memberAccountDiscountVisibility:visibility,preferredCommitment};
  const result=awsServiceModule(region,[blk('provider',{alias:'costhub',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.costhub')}),
   blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong preference-owner account.'})],['verified_preference_owner'])],costHubGuide,findings);
  result.files['COSTHUB-CONFIG.json']=JSON.stringify({region,account,billing,approved:text('approved')==='true',desired},null,2)+'\n';result.files['PREFERENCES.py']=costHubProgram;return result;
 },
}as const satisfies Blueprint;
