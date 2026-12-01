import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,output,res,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {quotaGuide,quotaInspection} from './aws-quota-files.ts';
import {EC2_QUOTA_PROFILES} from './aws-quota-profiles.ts';
export {EC2_QUOTA_PROFILES};

export const AWS_QUOTA_SERVICE={
  id:'aws_service_ec2_quota',label:'Manage a regional EC2 family vCPU quota target',
  description:'Select an On-Demand or Spot family quota; may submit an increase request. Current/default quota and request history inspected separately. No instance launch or capacity reservation. Four US commercial control regions, standard HTTPS; family availability requires verification.',
  emits:['aws_servicequotas_service_quota'],
  inputs:[awsServiceRegion,{id:'account',label:'Expected quota-owner account ID',control:'text'},
    {id:'profile',label:'EC2 purchasing option and instance family group',control:'select',default:'ondemand',options:Object.entries(EC2_QUOTA_PROFILES).map(([value,item])=>({value,label:item.label}))},
    {id:'desired',label:'Approved regional target (whole vCPUs)',control:'number',hint:'Use planned cloud instance vCPUs for the selected family group, including existing usage and migration overlap. This is not the RVTools allocation total.'},
    {id:'approved',label:'Owner approved quota target, Support case and Service Quotas service-linked role if needed',control:'select',default:'false',hint:'AWS may create AWSServiceRoleForServiceQuotas to open a Support case. Review existing onboarding and scoped IAM permissions before applying.',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved exact regional quota target and onboarding scope'}]},
  ],
  build(values):ReturnType<typeof awsServiceModule>{
    const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.quota.'+path,message,{path}));
    const region=text('aws_region'),account=text('account'),profile=text('profile'),desired=Number(text('desired')),selected=EC2_QUOTA_PROFILES[profile as keyof typeof EC2_QUOTA_PROFILES];
    if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Choose one of four qualified US commercial regions. No FIPS/GovCloud access is qualified by this workflow.');
    if(!/^\d{12}$/.test(account))reject('account','Enter the12-digit account whose regional quota is managed.');
    if(!selected)reject('profile','Select the exact documented On-Demand/Spot family vCPU quota. Dedicated Host counts, Capacity Blocks and global quotas are separate workflows.');
    if(!Number.isSafeInteger(desired)||desired<1||desired>1000000000)reject('desired','Enter1–1,000,000,000 whole planned regional vCPUs.');
    if(text('approved')!=='true')reject('approved','Record actual owner approval for the quota target, resulting Support request and any required Service Quotas service-linked-role onboarding.');
    const code=selected?.code??'L-1216C47A';
    const result=awsServiceModule(region,[blk('provider',{alias:'quotas',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),dat('aws_servicequotas_service_quota','current',{provider:x('aws.quotas'),service_code:'ec2',quota_code:code}),
      res('aws_servicequotas_service_quota','configured',{provider:x('aws.quotas'),service_code:'ec2',quota_code:code,value:desired},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong quota-owner account.'}),
          blk('precondition',{condition:x('data.aws_servicequotas_service_quota.current.adjustable && !data.aws_servicequotas_service_quota.current.global_quota'),error_message:'Quota must be adjustable and regional.'}),
          blk('precondition',{condition:x('can(regex('+JSON.stringify('^arn:aws:servicequotas:'+region+':('+account+')?:ec2/'+code+'$')+', data.aws_servicequotas_service_quota.current.arn))'),error_message:'Unexpected current/default quota ARN region, account or code.'}),
          blk('precondition',{condition:x(String(desired)+' >= data.aws_servicequotas_service_quota.current.value'),error_message:'The proposed target is below the actual current quota; do not request a decrease or overwrite a higher target.'}),
        ]),
      ]),output('quota_request_id','aws_servicequotas_service_quota.configured.request_id'),output('quota_request_status','aws_servicequotas_service_quota.configured.request_status'),output('terraform_quota_value_not_capacity_proof','aws_servicequotas_service_quota.configured.value'),
    ],quotaGuide,findings);
    result.files['QUOTA-CONFIG.json']=JSON.stringify({region,account,profile,service:'ec2',code,desired},null,2)+'\n';
    result.files['INSPECT.py']=quotaInspection;return result;
  },
}as const satisfies Blueprint;
