                                                import{error,            }from'../core/findings.js';import{blk,dat,x}from'../terraform/blueprints/migration/common.js';import{awsServiceModule,awsServiceRegion}from'./aws-service-module.js';import{legacyMlGuide,legacyMlProgram}from'./aws-legacy-ml-files.js';
export const AWS_LEGACY_ML_SERVICE={
 id:'aws_service_legacy_ml_inventory',label:'Inventory existing legacy Amazon ML model metadata (SDK)',description:'Existing users only. Paginated DescribeMLModels metadata, each model ID once; omits names, training locations, parameters and endpoint URLs from saved reports. No training, prediction, artifact read or deployment; SageMaker migration is separate.',emits:[],
 inputs:[awsServiceRegion,{id:'service_existing_customer',label:'This account already has legacy Amazon ML access',control:'toggle',default:false},{id:'account',label:'Expected existing source account ID',control:'text'},{id:'approved',label:'Owner approved transient model metadata read and minimized report retention',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved account/region metadata and retention'}]}],
 build(values)                                    {
  const region=String(values.aws_region??'').trim(),account=String(values.account??'').trim(),findings          =[];
  if(!['us-east-1','eu-west-1'].includes(region))findings.push(error('aws.legacy-ml.region','Select the documented Virginia or Ireland legacy Amazon ML source endpoint.',{path:'aws_region'}));
  if(!/^\d{12}$/.test(account))findings.push(error('aws.legacy-ml.account','Enter the exact12-digit existing source account.',{path:'account'}));
  if(values.service_existing_customer!==true&&values.service_existing_customer!=='true')findings.push(error('aws.legacy-ml.eligibility','Verify this account already has legacy Amazon ML access; SageMaker access is different.',{path:'service_existing_customer'}));
  if(values.approved!=='true')findings.push(error('aws.legacy-ml.approval','Record metadata read/retention approval.',{path:'approved'}));
  if(findings.length)return{files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'legacyml',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.legacyml')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong legacy model account.'})],['verified_legacy_ml_account'])],legacyMlGuide,findings);
  result.files['ML-CONFIG.json']=JSON.stringify({region,account,existingCustomer:true,approved:true},null,2)+'\n';result.files['INVENTORY.py']=legacyMlProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 },
}                            ;
