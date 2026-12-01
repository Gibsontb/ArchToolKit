import type{Blueprint}from'../kit/blueprint.ts';import{error,type Finding}from'../core/findings.ts';import{blk,dat,x}from'../terraform/blueprints/migration/common.ts';import{awsServiceModule,awsServiceRegion}from'./aws-service-module.ts';import{ebsPriceGuide,ebsPriceProgram}from'./aws-pricelist-ebs-files.ts';
export const AWS_EBS_PRICELIST_SERVICE={
 id:'aws_service_pricelist_ebs_gp3',label:'Read regional EBS gp3 storage/IOPS/throughput rates (SDK)',description:'Separate published monthly USD rates for single-AZ regional gp3 capacity and extra performance. Preserves vendor units and normalizes GiB/s to MiB/s. Pricing endpoint US-East1; no inventory upload or TCO overwrite.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected querying account ID',control:'text'},{id:'approved',label:'Owner approved pricing metadata lookup through US-East1 and retained storage quote',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved metadata-only storage quote'}]}],
 build(values):ReturnType<typeof awsServiceModule>{
  const region=String(values.aws_region??'').trim(),account=String(values.account??'').trim(),findings:Finding[]=[];
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))findings.push(error('aws.pricelist-ebs.region','Choose a qualified US commercial workload region; the pricing API independently uses us-east-1.',{path:'aws_region'}));
  if(!/^\d{12}$/.test(account))findings.push(error('aws.pricelist-ebs.account','Use the exact expected querying account ID.',{path:'account'}));
  if(values.approved!=='true')findings.push(error('aws.pricelist-ebs.approval','Record the approved query boundary and quote metadata retention.',{path:'approved'}));
  if(findings.length)return{files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'pricing',region:'us-east-1',use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.pricing')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong pricing-query account.'})],['verified_pricing_account'])],ebsPriceGuide,findings);
  result.files['PRICE-CONFIG.json']=JSON.stringify({region,account,volumeType:'gp3',approved:true},null,2)+'\n';result.files['QUOTE.py']=ebsPriceProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 }
}as const satisfies Blueprint;
