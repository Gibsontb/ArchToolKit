                                                   
import {error,            } from '../core/findings.js';
import {artifactReportReader} from './aws-artifact-files.js';
import {artifactDownloadProgram,artifactDownloadGuide} from './aws-artifact-download-files.js';
export const AWS_ARTIFACT_DOWNLOAD_SERVICE={
 id:'aws_service_artifact_report_download',label:'Retrieve report terms, then an explicitly reviewed report (SDK)',
 description:'Two separate operator steps for one exact commercial Artifact report version. PDF terms and report retained locally; report retrieval requires the reviewed terms hash and querying account confirmation. Organization agreements are separate.',emits:[],
 inputs:[
  {id:'aws_region',label:'Artifact API region',control:'select',blankLabel:'Select the reviewed API region',options:[{value:'us-east-1',label:'US East (N. Virginia) — commercial Artifact API'}]},
  {id:'account',label:'Expected querying AWS account ID',control:'text'},
  {id:'report',label:'Artifact report ID',control:'text'},
  {id:'version',label:'Exact report version',control:'number',default:1,min:1,max:2147483647},
  {id:'document_region',label:'Approved document S3 signing region',control:'select',blankLabel:'Choose the approved document region',options:['us-east-1','us-east-2','us-west-1','us-west-2'].map(value=>({value,label:value})),hint:'Must match the region in the service-returned presigned S3 URL. API region alone does not approve document transfer.'},
  {id:'max_mib',label:'Maximum PDF size (MiB)',control:'number',default:50,min:1,max:100},
  {id:'approved',label:'Document access, S3 region and local retention approved',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved document boundary and authorized reviewer'}]},
 ],
 build(values)                                                 {
  const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.artifact-download.'+path,message,{path}));
  const text=(key       )=>{const value=values[key];if(typeof value!=='string')reject(key,'Use a text selection.');return typeof value==='string'?value.trim():'';};
  const integer=(key       ,min       ,max       )=>{const value=values[key],n=typeof value==='number'||typeof value==='string'&&value.trim()!==''?Number(value):NaN;if(!Number.isSafeInteger(n)||n<min||n>max)reject(key,`Use a whole number from ${min} to ${max}.`);return n;};
  const region=text('aws_region'),account=text('account'),report=text('report'),documentRegion=text('document_region'),approved=text('approved'),version=integer('version',1,2147483647),maxMiB=integer('max_mib',1,100);
  if(region!=='us-east-1')reject('aws_region','Choose the reviewed commercial Artifact API region.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the expected12-digit querying account.');
  if(!/^report-[A-Za-z0-9]{16}$/.test(report))reject('report','Use the exact Artifact report ID.');
  if(!['us-east-1','us-east-2','us-west-1','us-west-2'].includes(documentRegion))reject('document_region','Choose an approved reviewed commercial US document region.');
  if(approved!=='true')reject('approved','Record actual document boundary, retention and reviewer authorization.');
  if(findings.length)return{files:{},findings};
  return{files:{'ARTIFACT-DOWNLOAD-CONFIG.json':JSON.stringify({region,account,report,version,documentRegion,maxMiB,approved:true},null,2)+'\n','RETRIEVE-REPORT.py':artifactDownloadProgram,'READ-REPORTS.py':artifactReportReader,'SERVICE-SETUP.md':artifactDownloadGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
 }
}                            ;
