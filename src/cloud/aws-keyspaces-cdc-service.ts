import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {keyspacesCdcGuide,keyspacesCdcProgram} from './aws-keyspaces-cdc-files.ts';
export const AWS_KEYSPACES_CDC_SERVICE={
 id:'aws_service_keyspaces_cdc',label:'Enable first CDC stream on an existing single-region table (SDK)',
 description:'Capture and review existing table settings, then explicitly enable one CDC stream. Preserves table configuration; no row reads, consumer deployment, automatic retry or Terraform table adoption.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected execution account ID',control:'text'},{id:'keyspace',label:'Existing keyspace name',control:'text'},{id:'table',label:'Existing table name',control:'text'},
 {id:'view',label:'Changes captured',control:'select',default:'KEYS_ONLY',options:[{value:'KEYS_ONLY',label:'Primary keys only'},{value:'NEW_IMAGE',label:'New row image'},{value:'OLD_IMAGE',label:'Old row image'},{value:'NEW_AND_OLD_IMAGES',label:'New and old row images'}],hint:'Immutable for this stream. Keys can also contain sensitive data.'},
 {id:'approved',label:'Owner approved metadata retention, CDC content, service-linked role, costs and change window',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved first-stream change'}]}],
 build(values):ReturnType<typeof awsServiceModule>{
  const get=(key:string)=>String(values[key]??'').trim(),region=get('aws_region'),account=get('account'),keyspace=get('keyspace'),table=get('table'),view=get('view'),findings:Finding[]=[];
  const reject=(key:string,message:string)=>findings.push(error('aws.keyspaces.cdc.'+key,message,{path:key}));
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(region))reject('aws_region','Use qualified US commercial HTTPS; GovCloud/FIPS and other regions require separate qualification.');
  if(!/^\d{12}$/.test(account))reject('account','Use the exact account ID.');
  for(const [key,value]of [['keyspace',keyspace],['table',table]])if(!/^[a-zA-Z0-9][a-zA-Z0-9_]{0,47}$/.test(value!)||value!.toLowerCase().startsWith('system'))reject(key!,'Use an existing non-system 1–48 character alphanumeric/underscore name.');
  if(!['KEYS_ONLY','NEW_IMAGE','OLD_IMAGE','NEW_AND_OLD_IMAGES'].includes(view))reject('view','Choose the approved immutable stream view.');
  if(get('approved')!=='true')reject('approved','Record owner approval before generating the change procedure.');
  if(findings.length)return {files:{},findings};
  const result=awsServiceModule(region,[blk('provider',{alias:'cdc',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.cdc')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong Keyspaces execution account.'})],['verified_keyspaces_account'])],keyspacesCdcGuide,findings);
  result.files['CDC-CONFIG.json']=JSON.stringify({region,account,keyspace,table,view,approved:true},null,2)+'\n';result.files['CDC.py']=keyspacesCdcProgram;result.files['requirements.txt']='boto3>=1.44.12,<2\n';return result;
 }
}as const satisfies Blueprint;
