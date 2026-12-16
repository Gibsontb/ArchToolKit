                                                
import{error,            }from'../core/findings.js';
import{stsAssumeRoleGuide,stsAssumeRoleProgram}from'./aws-sts-assume-role-files.js';
import{stsWindowsReceiverProgram}from'./aws-sts-windows-receiver-files.js';
export const STS_ASSUME_ROLE_REGIONS=['us-east-1','us-west-2']        ;
export const AWS_STS_ASSUME_ROLE_SERVICE={id:'aws_service_sts_assume_role',label:'Acquire one reviewed role session (SDK)',description:'Verify a current commercial role session, assume one approved role and verify the returned identity before saving sensitive credentials in a protected local directory. No automatic refresh or permission guarantee.',emits:[],inputs:[
 {id:'aws_region',label:'STS regional endpoint',control:'select',blankLabel:'Select a reviewed commercial region',options:STS_ASSUME_ROLE_REGIONS.map(value=>({value,label:value}))},
 {id:'sourcePrincipal',label:'Exact existing source assumed-role session ARN',control:'text'},
 {id:'targetRole',label:'Target IAM role ARN',control:'text'},
 {id:'sessionName',label:'New role session name',control:'text',hint:'Visible in target CloudTrail; use approved non-secret metadata.'},
 {id:'duration',label:'Session duration (seconds)',control:'select',options:[{value:'900',label:'900 (15 minutes)'},{value:'1800',label:'1800 (30 minutes)'},{value:'3600',label:'3600 (1 hour)'}]},
 {id:'mfaSerial',label:'MFA device ARN or hardware serial (if required)',control:'text',hint:'Code is prompted without echo by the generated controller, never entered here.'},
 {id:'externalIdRequired',label:'Target trust requires external ID',control:'select',options:[{value:'false',label:'Not required by reviewed trust'},{value:'true',label:'Prompt at runtime without echo'}]},
 {id:'dataClassification',label:'Credential output handling classification',control:'select',blankLabel:'Select approved receiving scope',options:[{value:'UNCLASSIFIED',label:'UNCLASSIFIED'},{value:'CUI',label:'CUI'}]},
 {id:'receivingBoundary',label:'Approved credential receiving boundary reference',control:'text'},
 {id:'retentionReference',label:'Credential retention and secure deletion reference',control:'text'},
 {id:'reviewRole',label:'Reviewing owner role',control:'text'},
 {id:'reviewDate',label:'Review date (YYYY-MM-DD)',control:'text'},
 {id:'decisionReference',label:'Role trust, permission, MFA and transfer decision reference',control:'text'},
 {id:'reviewed',label:'Exact role-session acquisition and sensitive output reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Owner declaration recorded (not independent approval)'}]},
],build(v)                                                 {
 const findings          =[],s=(k       )=>typeof v[k]==='string'?v[k]         :'';const region=s('aws_region'),sourcePrincipal=s('sourcePrincipal'),targetRole=s('targetRole'),sessionName=s('sessionName'),duration=s('duration'),mfaSerial=s('mfaSerial'),externalIdRequired=s('externalIdRequired');
 const fail=(k       ,message       )=>findings.push(error('aws.sts.assume.'+k,message,{path:k}));
 if(!STS_ASSUME_ROLE_REGIONS.some(x=>x===region))fail('region','Select one reviewed commercial endpoint. GovCloud, China and FIPS are not qualified by this workflow.');
 if(!/^arn:aws:sts::[0-9]{12}:assumed-role\/[A-Za-z0-9_+=,.@-]{1,64}\/[A-Za-z0-9_+=,.@-]{2,64}$/.test(sourcePrincipal))fail('sourcePrincipal','Use the exact current commercial assumed-role session ARN, without wildcard.');
 if(!/^arn:aws:iam::[0-9]{12}:role\/(?:[A-Za-z0-9_+=,.@-]+\/)*[A-Za-z0-9_+=,.@-]{1,64}$/.test(targetRole)||targetRole.length>2048)fail('targetRole','Use the exact approved commercial IAM role ARN, including its path.');
 if(!/^[A-Za-z0-9_+=,.@-]{2,64}$/.test(sessionName))fail('sessionName','Use a 2–64 character STS session name without secrets or spaces.');
 if(!['900','1800','3600'].includes(duration))fail('duration','Choose 900, 1800 or 3600 seconds; role chaining is limited to one hour.');
 if(mfaSerial&&!/^[A-Za-z0-9_+=/:,.@-]{9,256}$/.test(mfaSerial))fail('mfaSerial','Use the reviewed MFA device identifier, not the one-time code.');
 if(!['true','false'].includes(externalIdRequired))fail('externalIdRequired','Explicitly select the reviewed external-ID requirement.');
 if(!['UNCLASSIFIED','CUI'].includes(s('dataClassification')))fail('dataClassification','Only explicitly declared UNCLASSIFIED or CUI handling is in this finite scope.');
 for(const k of ['receivingBoundary','retentionReference','reviewRole','decisionReference'])if(!s(k).trim()||s(k).length>512||/[\r\n\x00-\x1f]/.test(s(k)))fail(k,'Record a bounded non-secret owner reference.');
 const date=s('reviewDate');if(date.startsWith('0000')||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)fail('reviewDate','Use an actual calendar review date (YYYY-MM-DD).');
 if(s('reviewed')!=='true')fail('reviewed','Record the owner review before generating sensitive credential acquisition software.');
 if(findings.length)return{files:{},findings};
 const config={version:1,region,sourcePrincipal,targetRole,sessionName,duration:Number(duration),mfaSerial,externalIdRequired:externalIdRequired==='true',declaration:{dataClassification:s('dataClassification'),receivingBoundary:s('receivingBoundary'),retentionReference:s('retentionReference'),reviewRole:s('reviewRole'),reviewDate:date,decisionReference:s('decisionReference'),reviewed:true,independentlyVerified:false,authorizationGranted:false}};
 return{files:{'ASSUME-ROLE-CONFIG.json':JSON.stringify(config,null,2)+'\n','ACQUIRE-ROLE.py':stsAssumeRoleProgram,'WINDOWS-RECEIVER.py':stsWindowsReceiverProgram,'SERVICE-SETUP.md':stsAssumeRoleGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
}}                            ;
