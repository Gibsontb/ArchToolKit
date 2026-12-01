import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {costHubEnrollmentGuide,costHubEnrollmentProgram} from './aws-costhub-enrollment-files.ts';
export const AWS_COSTHUB_ENROLLMENT_SERVICE={
 id:'aws_service_costhub_enrollment',label:'Enroll an account or organization in Cost Optimization Hub (SDK)',
 description:'Explicit account-only or management-account organization opt-in. AWS may create service-linked roles and enable trusted access. SDK performs owner-confirmed enrollment; Terraform verifies identity only. No Compute Optimizer opt-in, preferences, purchases or workload changes.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Controlling account ID',control:'text'},
  {id:'scope',label:'Account role and data collection scope',control:'select',blankLabel:'Choose enrollment scope',options:[{value:'standalone',label:'Standalone account — this account only'},{value:'member',label:'Organization member — this account only'},{value:'management-account',label:'Management account — this account only'},{value:'organization',label:'Management account — this account and all member accounts'}]},
  {id:'organization',label:'Expected existing organization ID',control:'text',showWhen:{input:'scope',equals:['member','management-account','organization']}},
  {id:'role',label:'Controlling-account service-linked role',control:'select',blankLabel:'Choose role handling',options:[{value:'existing',label:'Require the existing Cost Optimization Hub service-linked role'},{value:'service-managed',label:'Allow AWS to create its service-linked role if missing'}]},
  {id:'approved',label:'Owner approved recommendation collection in us-east-1 and AWS-managed role/policy changes',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved account, collection and IAM scope'}]},
  {id:'organization_approved',label:'Organization owner approved all member collection, service-linked roles and trusted access',control:'select',default:'false',showWhen:{input:'scope',equals:['organization']},options:[{value:'false',label:'Organization approval not recorded'},{value:'true',label:'Approved entire organization scope'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.costhub.enrollment.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),scope=text('scope'),role=text('role'),organization=scope==='standalone'?null:text('organization');
  if(region!=='us-east-1')reject('aws_region','This commercial control and collection workflow uses us-east-1 standard TLS. GovCloud/FIPS is not qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the 12-digit controlling account.');
  if(!['standalone','member','management-account','organization'].includes(scope))reject('scope','Select actual account role and collection scope.');
  if(scope!=='standalone'&&!/^o-[a-z0-9]{10,32}$/.test(organization??''))reject('organization','Enter the exact existing organization ID.');
  if(!['existing','service-managed'].includes(role))reject('role','Choose existing role or explicitly permit AWS service-managed creation.');
  if(text('approved')!=='true')reject('approved','Record actual data-owner approval of recommendation collection, standard TLS control access and AWS-managed IAM changes.');
  if(scope==='organization'&&text('organization_approved')!=='true')reject('organization_approved','Record management-account approval of all member collection, service-linked roles and trusted access.');
  const result=awsServiceModule(region,[blk('provider',{alias:'costhub',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.costhub')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong enrollment owner account.'})],['verified_enrollment_owner'])],costHubEnrollmentGuide,findings);
  result.files['ENROLLMENT-CONFIG.json']=JSON.stringify({region,account,scope,role,organization,approved:text('approved')==='true',organizationApproved:scope==='organization'&&text('organization_approved')==='true'},null,2)+'\n';result.files['ENROLL.py']=costHubEnrollmentProgram;return result;
 },
}as const satisfies Blueprint;
