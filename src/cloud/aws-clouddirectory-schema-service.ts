import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {directorySchemaGuide,directorySchemaProgram} from './aws-clouddirectory-schema-files.ts';
export const AWS_CLOUDDIRECTORY_SCHEMA_SERVICE={
 id:'aws_service_clouddirectory_schema',label:'Snapshot one applied schema at its current revision (SDK)',
 description:'Resolve the current applied revision, read schema JSON twice, reject observed changes and export original document plus hash/context. Application schema content requires explicit approval. No object data, schema history, target transformation or writes.',emits:[],
 inputs:[{id:'service_existing_customer',label:'This account already has Cloud Directory access with stored data',control:'toggle',default:false},awsServiceRegion,{id:'account',label:'Expected source account ID',control:'text'},
  {id:'schema',label:'Applied schema major ARN',control:'text',hint:'arn:aws:clouddirectory:REGION:ACCOUNT:directory/ID/schema/NAME/MAJOR — no minor suffix. The script resolves the current revision.'},
  {id:'approved',label:'Owner approved reading and retaining this application schema JSON',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved schema content and local boundary'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.clouddirectory.schema.'+key,message,{path:key})),region=text('aws_region'),account=text('account'),schema=text('schema');
  if(text('service_existing_customer')!=='true')reject('service_existing_customer','Verify existing customer access with stored data; this does not enable a new account.');
  if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Choose qualified commercial east1/east2/west2 standard HTTPS; no FIPS/GovCloud qualification.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact source account ID.');
  const match=/^arn:aws:clouddirectory:([^:]+):(\d{12}):directory\/([A-Za-z0-9_-]+)\/schema\/([A-Za-z0-9._-]{1,32})\/([A-Za-z0-9._-]{1,10})$/.exec(schema);
  if(!match||match[1]!==region||match[2]!==account)reject('schema','Use an applied schema major ARN in this exact source account/region, without a minor suffix. Development/published schemas are different variants.');
  if(text('approved')!=='true')reject('approved','Record explicit approval to read and retain the application schema content and its local report boundary.');
  const result=awsServiceModule(region,[blk('provider',{alias:'directoryschema',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.directoryschema')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong applied schema account.'})],['verified_directoryschema_source'])],directorySchemaGuide,findings);
  result.files['SCHEMA-CONFIG.json']=JSON.stringify({region,account,schema,existingCustomer:text('service_existing_customer')==='true',approved:text('approved')==='true'},null,2)+'\n';result.files['SCHEMA-SNAPSHOT.py']=directorySchemaProgram;return result;
 },
}as const satisfies Blueprint;
