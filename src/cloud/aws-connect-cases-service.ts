import type {Blueprint,BlueprintInput} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {loadCfnType} from '../editor/cloudformation-schema.ts';
import {awsCloudFormation} from '../editor/profiles/aws.ts';
import {connectCasesFiles} from './aws-connect-cases-files.ts';

export const CONNECT_CASES_REGIONS=['us-east-1','us-west-2','af-south-1','ap-northeast-2','ap-southeast-1','ap-southeast-2','ap-northeast-1','ca-central-1','eu-central-1','eu-west-2'] as const;
/** Optional recipe on the actual Domain form. Raw resource generation remains available. */
export function withConnectCasesSetup(source:Blueprint):Blueprint{
 const when={input:'cases_setup',equals:['NEW_DOMAIN_EXISTING_INSTANCE']};
 return {...source,
  description:source.description+' Optional guided setup creates a new Cases domain, association to an existing Connect instance and an initial active template. Customer Profiles, agent permissions and approved deployment remain prerequisites.',
  load:async()=>{await source.load?.();await Promise.all(['AWS::Connect::IntegrationAssociation','AWS::Cases::Template'].map(loadCfnType));},
  get inputs(){if(source.load&&source.inputs.length===0)return [];const fields:BlueprintInput[]=[
   {id:'cases_setup',label:'Cases setup',control:'select',default:'RAW',options:[{value:'RAW',label:'Single Domain resource'},{value:'NEW_DOMAIN_EXISTING_INSTANCE',label:'New domain for an existing Connect instance'}]},
   ...source.inputs,
   {id:'aws_region',label:'Approved Cases region',control:'select',showWhen:when,blankLabel:'Choose a Cases region',options:CONNECT_CASES_REGIONS.map(value=>({value,label:value})),hint:'Must match the existing Connect instance and approved deployment boundary.'},
   {id:'cases_account',label:'Approved AWS account ID',control:'text',showWhen:when},
   {id:'cases_instance',label:'Existing Connect instance ARN',control:'text',showWhen:when},
   {id:'cases_template',label:'Initial active case template name',control:'text',showWhen:when,hint:'Uses system fields; no case records or custom layout are created.'},
   {id:'cases_authorization',label:'Owner / authorization decision reference',control:'text',showWhen:when,hint:'Use a reference only; keep classified content and personal data out of this package.'},
   {id:'cases_prerequisites',label:'Customer Profiles enabled; service-role and agent permissions verified; data boundary and costs approved',control:'select',default:'false',showWhen:when,options:[{value:'false',label:'Not recorded'},{value:'true',label:'Verified and approved for this instance'}]},
  ];return fields;},
  build(values,name){
   if(values.cases_setup===undefined||values.cases_setup===''||values.cases_setup==='RAW')return source.build(values,name);
   const findings:Finding[]=[],reject=(path:string,message:string)=>findings.push(error('aws.connectcases.'+path,message,{path}));
   if(values.cases_setup!=='NEW_DOMAIN_EXISTING_INSTANCE')reject('cases_setup','Choose the single-resource form or the guided new-domain setup.');
   const region=String(values.aws_region??''),account=String(values.cases_account??''),instance=String(values.cases_instance??''),templateName=String(values.cases_template??''),authorization=String(values.cases_authorization??'');
   if(!(CONNECT_CASES_REGIONS as readonly string[]).includes(region))reject('aws_region','Select a documented Cases region. This recipe does not qualify GovCloud, China, FIPS endpoints or every Connect region.');
   if(!/^[0-9]{12}$/.test(account))reject('cases_account','Enter the exact 12-digit deploying and instance account.');
   const match=/^arn:aws:connect:([^:]+):([0-9]{12}):instance\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(instance);
   if(!match||match[1]!==region||match[2]!==account)reject('cases_instance','Use the existing commercial Connect instance ARN in this exact approved account and selected region.');
   const text=(value:string,max:number)=>value.length>0&&value.length<=max&&value===value.trim()&&!/[\u0000-\u001f\u007f-\u009f]/.test(value);
   if(!text(String(values.Name??''),100))reject('Name','Enter a new unique domain name, 1–100 characters, without surrounding whitespace or control characters.');
   if(!text(templateName,100))reject('cases_template','Enter an initial template name, 1–100 characters, without surrounding whitespace or control characters.');
   if(!text(authorization,200))reject('cases_authorization','Record a non-sensitive owner and authorization decision reference (1–200 characters).');
   if(values.cases_prerequisites!==true&&values.cases_prerequisites!=='true')reject('cases_prerequisites','Verify existing Customer Profiles, service-role and agent access, approved data handling and charges before generating the guided setup.');
   if(findings.length)return{files:{},findings};
   const result=source.build(values,name);if(result.findings?.some(f=>f.severity==='error'))return{...result,files:{}};
   const document=JSON.parse(result.files['template.json']!);
   document.Conditions={ApprovedBoundary:{'Fn::And':[
    {'Fn::Equals':[{Ref:'AWS::AccountId'},account]},
    {'Fn::Equals':[{Ref:'AWS::Region'},region]},
    {'Fn::Equals':[{Ref:'AWS::Partition'},'aws']},
   ]}};
   document.Resources.Service.Condition='ApprovedBoundary';
   const resource=(Type:string,Properties:Record<string,unknown>)=>({Type,Condition:'ApprovedBoundary',DeletionPolicy:'Retain',UpdateReplacePolicy:'Retain',Properties});
   document.Resources.CasesAssociation=resource('AWS::Connect::IntegrationAssociation',{InstanceId:instance,IntegrationType:'CASES_DOMAIN',IntegrationArn:{'Fn::GetAtt':['Service','DomainArn']}});
   document.Resources.InitialTemplate=resource('AWS::Cases::Template',{DomainId:{'Fn::GetAtt':['Service','DomainId']},Name:templateName,Status:'Active'});
   document.Outputs={BoundaryMatches:{Value:{'Fn::If':['ApprovedBoundary','true','false']}},DomainArn:{Condition:'ApprovedBoundary',Value:{'Fn::GetAtt':['Service','DomainArn']}},DomainId:{Condition:'ApprovedBoundary',Value:{'Fn::GetAtt':['Service','DomainId']}},TemplateId:{Condition:'ApprovedBoundary',Value:{'Fn::GetAtt':['InitialTemplate','TemplateId']}}};
   findings.push(...(awsCloudFormation.validate?.(document)??[]));
   if(findings.some(f=>f.severity==='error'))return{files:{},findings};
   return{files:{...result.files,'template.json':JSON.stringify(document,null,2)+'\n',...connectCasesFiles({account,region,instance,domainName:String(values.Name),templateName,authorization})},findings};
  },
 };
}
