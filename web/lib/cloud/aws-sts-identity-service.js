                                                import{error,            }from'../core/findings.js';import{stsIdentityGuide,stsIdentityProgram}from'./aws-sts-identity-files.js';
export const STS_IDENTITY_REGIONS=['us-east-1','us-east-2','us-west-1','us-west-2']        ;
export const AWS_STS_IDENTITY_SERVICE={id:'aws_service_sts_identity',label:'Verify one existing role session identity (SDK)',description:'One regional GetCallerIdentity read checks an independently approved account and exact assumed-role ARN/session name. No credentials issued, role assumption or authorization proof.',emits:[],inputs:[
 {id:'aws_region',label:'STS regional endpoint',control:'select',blankLabel:'Select a reviewed US commercial region',options:STS_IDENTITY_REGIONS.map(value=>({value,label:value}))},
 {id:'account',label:'Expected AWS account ID',control:'text'},
 {id:'principal',label:'Exact expected assumed-role session ARN',control:'text',hint:'arn:aws:sts::123456789012:assumed-role/RoleName/ExactSessionName. No wildcard; renew/review when the session name changes.'},
 {id:'approved',label:'Identity read and local metadata retention approved',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved exact identity and retention'}]},
],build(values)                                                 {const findings          =[],text=(key       )=>{const value=values[key];if(typeof value!=='string')findings.push(error('aws.sts.'+key,'Use the exact text selection.',{path:key}));return typeof value==='string'?value:'';};const region=text('aws_region'),account=text('account'),principal=text('principal'),approved=text('approved');
 if(!STS_IDENTITY_REGIONS.some(v=>v===region))findings.push(error('aws.sts.region','Select a reviewed US commercial region.'));
 if(!/^\d{12}$/.test(account))findings.push(error('aws.sts.account','Use the expected 12-digit account.'));
 if(!/^arn:aws:sts::[0-9]{12}:assumed-role\/[A-Za-z0-9_+=,.@-]{1,64}\/[A-Za-z0-9_+=,.@-]{2,64}$/.test(principal)||principal.split(':')[4]!==account)findings.push(error('aws.sts.principal','Use the exact approved assumed-role ARN and session name in this account.'));
 if(approved!=='true')findings.push(error('aws.sts.approval','Approve the exact identity read and local metadata retention.'));
 if(findings.length)return{files:{},findings};return{files:{'STS-IDENTITY-CONFIG.json':JSON.stringify({region,account,principal,approved:true},null,2)+'\n','CHECK-IDENTITY.py':stsIdentityProgram,'SERVICE-SETUP.md':stsIdentityGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
}}                            ;
