import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {sustainabilityGuide,sustainabilityProgram} from './aws-sustainability-files.ts';
export const AWS_SUSTAINABILITY_SERVICE={
 id:'aws_service_sustainability_carbon',label:'Export monthly carbon estimates for this account (SDK, read only)',
 description:'Account-filtered monthly LBM/MBM estimates with model versions and units. JSON/CSV/Markdown export; no inferred migration savings, water data, organization-wide query or data-export resources. Terraform checks caller identity only.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected caller and usage account ID',control:'text'},
  {id:'start',label:'First usage month (YYYY-MM)',control:'text'},
  {id:'end',label:'End month, excluded (YYYY-MM)',control:'text',hint:'For all of 2025, enter 2025-01 through 2026-01. Publication lags usage; missing data is not zero.'},
  {id:'method',label:'Emissions method',control:'select',default:'both',options:[{value:'both',label:'LBM and MBM, kept separate'},{value:'lbm',label:'Location-based (LBM)'},{value:'mbm',label:'Market-based (MBM)'}]},
  {id:'group',label:'Additional grouping',control:'select',default:'service-region',options:[{value:'none',label:'Account and month'},{value:'service',label:'Account, month and service'},{value:'region',label:'Account, month and usage region'},{value:'service-region',label:'Account, month, service and usage region'}]},
  {id:'approved',label:'Owner approved billing/environmental metadata read and report boundary',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved own-account read and local reports'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.sustainability.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),start=text('start'),end=text('end'),method=text('method'),group=text('group');
  if(region!=='us-east-1')reject('aws_region','Use the qualified us-east-1 Sustainability control endpoint with standard HTTPS; this is not the usage-region filter. No FIPS/GovCloud path is qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact caller account; the usage filter is restricted to that same account.');
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(start)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(end)||start>=end||start<'1970-01')reject('start','Enter valid ordered usage months, with an exclusive end month.');
  if(!['both','lbm','mbm'].includes(method))reject('method','Select LBM, MBM or both kept separate.');
  if(!['none','service','region','service-region'].includes(group))reject('group','Choose a documented grouping.');
  if(text('approved')!=='true')reject('approved','Record owner approval for this account metadata and local report boundary.');
  const result=awsServiceModule(region,[blk('provider',{alias:'sustainability',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.sustainability')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Sustainability account.'})],['verified_sustainability_account'])],sustainabilityGuide,findings);
  result.files['SUSTAINABILITY-CONFIG.json']=JSON.stringify({region,account,start,end,method,group,approved:text('approved')==='true'},null,2)+'\n';result.files['SUSTAINABILITY-REPORT.py']=sustainabilityProgram;return result;
 },
}as const satisfies Blueprint;
