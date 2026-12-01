                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {cloudDirectoryGuide,cloudDirectoryProgram} from './aws-clouddirectory-files.js';
export const AWS_CLOUDDIRECTORY_SERVICE={
 id:'aws_service_clouddirectory_inventory',label:'Inventory existing Cloud Directory sources for migration (SDK)',
 description:'Regional directory identity/state/creation metadata, optional approved names. No objects, schemas, LDAP/AD migration, directory creation/deletion or completed backup claim. Existing customer only; Terraform verifies identity.',emits:[],
 inputs:[{id:'service_existing_customer',label:'This account already has Cloud Directory access with stored data',control:'toggle',default:false},awsServiceRegion,{id:'account',label:'Expected source account ID',control:'text'},
  {id:'states',label:'Directory states',control:'checklist',default:'ENABLED,DISABLED',options:[{value:'ENABLED',label:'Enabled'},{value:'DISABLED',label:'Disabled'},{value:'DELETED',label:'Deleted metadata'}]},
  {id:'content',label:'Saved report content',control:'select',default:'identity',hint:'The API returns names transiently in either mode.',options:[{value:'identity',label:'Identity, state and creation time'},{value:'names',label:'Include approved directory names'}]},
  {id:'approved',label:'Owner approved directory metadata read, including transient names',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved source metadata read'}]},
  {id:'names_approved',label:'Owner approved retaining directory names in reports',control:'select',default:'false',showWhen:{input:'content',equals:['names']},options:[{value:'false',label:'Name retention not approved'},{value:'true',label:'Approved names and local report boundary'}]},
 ],
 build(values)                                    {
  const text=(key       )=>String(values[key]??'').trim(),findings          =[],reject=(key       ,message       )=>findings.push(error('aws.clouddirectory.'+key,message,{path:key}));
  const region=text('aws_region'),account=text('account'),content=text('content'),states=[...new Set((Array.isArray(values.states)?values.states.map(String):text('states').split(',')).map(v=>v.trim()).filter(Boolean))].sort();
  if(text('service_existing_customer')!=='true')reject('service_existing_customer','Verify existing Cloud Directory access with stored data. Closed to new customers; this workflow does not enable access.');
  if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Choose a qualified US commercial Cloud Directory region: east1, east2 or west2. No FIPS/GovCloud qualification is inferred.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact source account ID.');
  if(!states.length||states.some(state=>!['ENABLED','DISABLED','DELETED'].includes(state)))reject('states','Select one or more documented directory states.');
  if(!['identity','names'].includes(content))reject('content','Choose identity-only or approved names.');
  if(text('approved')!=='true')reject('approved','Record approval for source directory metadata including transient names returned by the API.');
  if(content==='names'&&text('names_approved')!=='true')reject('names_approved','Record approval before retaining directory names.');
  const result=awsServiceModule(region,[blk('provider',{alias:'clouddirectory',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.clouddirectory')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Cloud Directory source account.'})],['verified_clouddirectory_source'])],cloudDirectoryGuide,findings);
  result.files['DIRECTORY-CONFIG.json']=JSON.stringify({region,account,states,content,existingCustomer:text('service_existing_customer')==='true',approved:text('approved')==='true',namesApproved:content==='names'&&text('names_approved')==='true'},null,2)+'\n';result.files['DIRECTORIES.py']=cloudDirectoryProgram;return result;
 },
}                            ;
