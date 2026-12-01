import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{blk,dat,x}from'../terraform/blueprints/migration/common.ts';import{awsServiceModule,awsServiceRegion}from'./aws-service-module.ts';import{priceListGuide,priceListProgram}from'./aws-pricelist-files.ts';
export const AWS_PRICELIST_SERVICE={
 id:'aws_service_pricelist_ec2',label:'Read a regional EC2 Linux bundled instance quote (SDK)',description:'Published USD On-Demand list pricing for one shared Linux instance with no preinstalled paid software. CPU and RAM are included together. US-East1 pricing API, four US commercial workload regions; no purchase, deployment, reservation or TCO overwrite.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected querying account ID',control:'text'},{id:'instance',label:'EC2 instance type to price',control:'text',default:'m6i.large'},
 {id:'hours',label:'Hours for one-instance compute estimate',control:'number',default:730,min:1,max:744,hint:'A chosen usage assumption, not a calendar bill. EBS, network and other charges are separate.'},
 {id:'approved',label:'Owner approved US-East1 pricing access, workload-region query and retained quote metadata',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved metadata-only price lookup'}]}],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),region=text('aws_region'),account=text('account'),instance=text('instance'),hours=typeof values.hours==='number'||typeof values.hours==='string'&&text('hours')!==''?Number(values.hours):NaN,findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.pricelist.'+path,message,{path}));
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Select a qualified US commercial workload region. The pricing API endpoint is independently in us-east-1.');
  if(!/^\d{12}$/.test(account))reject('account','Use the exact expected querying account ID.');
  if(!/^[a-z0-9][a-z0-9-]*\.[a-z0-9][a-z0-9-]*$/.test(instance)||instance.length>64)reject('instance','Use an exact EC2 instance type, for example m6i.large. Availability is not established by a price listing.');
  if(!Number.isInteger(hours)||hours<1||hours>744)reject('hours','Use 1–744 whole usage hours for this estimate.');
  if(text('approved')!=='true')reject('approved','Record actual metadata/query-region/US-East1 access approval.');
  if(findings.length)return{files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'pricing',region:'us-east-1',use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.pricing')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong pricing-query account.'})],['verified_pricing_account'])],priceListGuide,findings);
  result.files['PRICE-CONFIG.json']=JSON.stringify({region,account,instance,hours,approved:true},null,2)+'\n';result.files['QUOTE.py']=priceListProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 }
}as const satisfies Blueprint;
