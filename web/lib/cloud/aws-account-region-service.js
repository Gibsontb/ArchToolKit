                                                
import{error,            }from'../core/findings.js';
import{blk,dat,res,output,x}from'../terraform/blueprints/migration/common.js';
import{awsServiceModule,awsServiceRegion}from'./aws-service-module.js';
/** Published commercial opt-in regions; default/GovCloud/China/sovereign partitions are separate. */
export const AWS_ACCOUNT_OPT_IN_REGIONS=['af-south-1','ap-east-1','ap-east-2','ap-south-2','ap-southeast-3','ap-southeast-4','ap-southeast-5','ap-southeast-6','ap-southeast-7','ca-west-1','eu-central-2','eu-south-1','eu-south-2','il-central-1','me-central-1','me-south-1','mx-central-1'];
export const AWS_ACCOUNT_REGION_SERVICE={
 id:'aws_service_account_region',label:'Enable or disable an opt-in Region in this account',
 description:'Explicit current-account region availability change, owner-bound Terraform and read-only status preflight. Does not create an account or move workloads.',
 emits:['aws_account_region'],
 inputs:[
  {...awsServiceRegion,label:'Opt-in AWS Region',options:awsServiceRegion.options .filter(option=>AWS_ACCOUNT_OPT_IN_REGIONS.includes(option.value))},
  {id:'account',label:'Expected current account ID',control:'text'},
  {id:'operation',label:'Region operation',control:'select',blankLabel:'Choose an operation',default:'',options:[{value:'ENABLE',label:'Enable this opt-in Region'},{value:'DISABLE',label:'Disable this opt-in Region'}],hint:'Disabling removes IAM access; it does not delete resources or stop their charges.'},
 ],
 build(values)                                    {
  const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.account-region.'+path,message,{path}));
  const text=(key       )=>{const value=values[key];if(value!==undefined&&typeof value!=='string')reject(key,'Use a text selection, not an array, object or flag.');return typeof value==='string'?value.trim():'';};
  const region=text('aws_region'),account=text('account'),operation=text('operation');
  if(!AWS_ACCOUNT_OPT_IN_REGIONS.includes(region))reject('aws_region','Choose a commercial opt-in Region. Default Regions cannot be enabled or disabled; other partitions use separate accounts.');
  if(!/^[0-9]{12}$/.test(account))reject('account','Enter the12-digit account for the approved operator profile.');
  if(!['ENABLE','DISABLE'].includes(operation))reject('operation','Choose Enable or Disable explicitly.');
  if(findings.length)return {...awsServiceModule('us-east-1',[],'',findings),files:{}};
  const guide=`# Account Region availability

Selected account: ${account}. Opt-in Region: ${region}. Operation: ${operation}.

This current-account workflow uses the commercial Account Management control plane in us-east-1 and omits AccountId in service requests. It does not create an Organizations account, configure member accounts or cross GovCloud/China/sovereign partitions.

Run PREFLIGHT.ps1 with the approved operator. It reads identity and region status only. Wait for any ENABLING/DISABLING operation to finish; it cannot be cancelled. Confirm IAM/account permissions, quotas and the authorized receiving boundary. Region availability is not a data-residency or workload authorization control.

Run terraform init, terraform validate and terraform plan -out=account-region.tfplan. Review the selected operation, expected account and target Region, then apply that saved plan. Re-run preflight and check terraform output for completion. Some services can remain unavailable after account enablement completes.

Before disabling, reconcile resources, dependencies, backups and continuing charges: disabling removes IAM access without deleting resources. Recovery is an explicitly reviewed reverse operation after the current request completes. The reviewed5.100 provider deletion is a no-op; removing Terraform state is not a disable or recovery action. prevent_destroy protects accidental untracking. Coordinate any other state owner.

https://docs.aws.amazon.com/accounts/latest/reference/manage-acct-regions.html
https://github.com/hashicorp/terraform-provider-aws/blob/v5.100.0/internal/service/account/region.go
`;
  const result=awsServiceModule('us-east-1',[
   blk('provider',{alias:'account_control',region:'us-east-1',allowed_account_ids:[account]},[],['aws']),
   dat('aws_caller_identity','current',{provider:x('aws.account_control')}),
   res('aws_account_region','selected',{provider:x('aws.account_control'),region_name:region,enabled:operation==='ENABLE'},[blk('lifecycle',{prevent_destroy:true},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Use the expected current account; member-account operations are outside this workflow.'})])]),
   output('region_name','aws_account_region.selected.region_name'),output('region_opt_status','aws_account_region.selected.opt_status'),output('expected_account',JSON.stringify(account)),
  ],guide,findings);
  return {...result,files:{...result.files,'PREFLIGHT.ps1':`$ErrorActionPreference='Stop'
function Read-Metadata([string[]]$Arguments){
 $prior=$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS;$attempts=$env:AWS_MAX_ATTEMPTS
 try{$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true';$env:AWS_MAX_ATTEMPTS='3';$raw=aws @Arguments --region us-east-1 --output json --no-cli-pager;if($LASTEXITCODE -ne 0){throw 'Read-only account status request failed.'};return ([string]::Join([Environment]::NewLine,@($raw))|ConvertFrom-Json)}finally{$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=$prior;$env:AWS_MAX_ATTEMPTS=$attempts}
}
$caller=Read-Metadata @('sts','get-caller-identity')
if($caller.Account -cne '${account}'){throw 'Unexpected operator account.'}
$status=Read-Metadata @('account','get-region-opt-status','--region-name','${region}')
if($status.RegionName -cne '${region}' -or $status.RegionOptStatus -cnotin @('ENABLED','DISABLED','ENABLING','DISABLING')){throw 'Unexpected opt-in Region metadata.'}
if($status.RegionOptStatus -in @('ENABLING','DISABLING')){throw 'An asynchronous region operation is in progress. Wait and inspect; do not submit an opposite operation.'}
Write-Host ('Current status: '+$status.RegionOptStatus+'; planned operation: ${operation}; account: ${account}; Region: ${region}. No setting changed.')
`}};
 },
}                    ;
