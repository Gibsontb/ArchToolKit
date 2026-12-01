import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {medicalGuide,medicalProgram} from './aws-comprehendmedical-files.ts';
export const MEDICAL_OPERATIONS={entities:'DetectEntitiesV2',phi:'DetectPHI',icd10cm:'InferICD10CM',rxnorm:'InferRxNorm',snomedct:'InferSNOMEDCT'}as const;
export const AWS_COMPREHENDMEDICAL_SERVICE={
 id:'aws_service_comprehendmedical_sync',label:'Configure a synchronous English clinical-text analysis client (SDK)',
 description:'Five operation choices, approved local input file, explicit billable execution and retained model/results. No clinical text collected here. Synthetic test versus approved health-data handling; no diagnostic, de-identification, code accuracy or authorization guarantee. No resources or asynchronous jobs created.',emits:[],
 inputs:[awsServiceRegion,{id:'account',label:'Expected execution account ID',control:'text'},
  {id:'operation',label:'Analysis operation',control:'select',default:'entities',options:[{value:'entities',label:'Medical entities · DetectEntitiesV2'},{value:'phi',label:'PHI entities · DetectPHI'},{value:'icd10cm',label:'ICD-10-CM concept candidates'},{value:'rxnorm',label:'RxNorm concept candidates'},{value:'snomedct',label:'SNOMED CT concept candidates'}]},
  {id:'data',label:'Declared input category',control:'select',default:'synthetic',options:[{value:'synthetic',label:'Synthetic test text only'},{value:'health',label:'Approved health data'}]},
  {id:'health_approved',label:'Applicable health-data agreements and receiving boundary approved',control:'select',default:'false',showWhen:{input:'data',equals:['health']},options:[{value:'false',label:'Health-data approval not recorded'},{value:'true',label:'Agreements, controls and boundary reviewed'}]},
  {id:'approved',label:'Owner approved text/result handling, API access and billable procedure',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved selected operation and local output'}]},
 ],
 build(values):ReturnType<typeof awsServiceModule>{
  const text=(key:string)=>String(values[key]??'').trim(),findings:Finding[]=[],reject=(key:string,message:string)=>findings.push(error('aws.comprehendmedical.'+key,message,{path:key})),region=text('aws_region'),account=text('account'),operation=text('operation'),data=text('data');
  if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Choose a qualified US commercial standard HTTPS region: east1, east2 or west2. No FIPS/GovCloud lane is qualified.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact execution account ID.');
  if(!Object.hasOwn(MEDICAL_OPERATIONS,operation))reject('operation','Select one of the five qualified synchronous operations.');
  if(!['synthetic','health'].includes(data))reject('data','Declare synthetic test text or approved health data. This selection does not inspect the input file.');
  if(data==='health'&&text('health_approved')!=='true')reject('health_approved','Record applicable agreements, privacy/security controls and receiving-boundary approval before configuring health-data execution.');
  if(text('approved')!=='true')reject('approved','Record owner approval for the selected operation, input/results and billable execution.');
  const result=awsServiceModule(region,[blk('provider',{alias:'comprehendmedical',region,use_fips_endpoint:false,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{provider:x('aws.comprehendmedical')}),blk('output',{value:x('data.aws_caller_identity.current.account_id')},[blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong clinical-text execution account.'})],['verified_comprehendmedical_account'])],medicalGuide,findings);
  result.files['MEDICAL-CONFIG.json']=JSON.stringify({region,account,operation,data,approved:text('approved')==='true',healthApproved:data==='health'&&text('health_approved')==='true'},null,2)+'\n';result.files['ANALYZE.py']=medicalProgram;
  const action=MEDICAL_OPERATIONS[operation as keyof typeof MEDICAL_OPERATIONS];result.files['EXISTING-ROLE-PERMISSIONS.json']=JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Action:['comprehendmedical:'+(action??'INVALID_OPERATION')],Resource:'*'}]},null,2)+'\n';return result;
 },
}as const satisfies Blueprint;
