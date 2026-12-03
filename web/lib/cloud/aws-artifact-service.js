                                                   
import {error,            } from '../core/findings.js';
import {artifactReportReader,artifactReportGuide} from './aws-artifact-files.js';
/** Reports metadata only: document download and agreement acceptance are separate operations. */
export const AWS_ARTIFACT_REPORT_SERVICE={
 id:'aws_service_artifact_reports',label:'Read Artifact report or agreement metadata (SDK)',
 description:'Owner-bound report catalog, exact-version metadata or applicable customer-agreement listing in the commercial us-east-1 Artifact control plane. No report download, terms acceptance, agreement change or infrastructure deployment.',emits:[],
 inputs:[
  {id:'aws_region',label:'Artifact API region',control:'select',blankLabel:'Choose the reviewed API region',options:[{value:'us-east-1',label:'US East (N. Virginia) — commercial Artifact API'}]},
  {id:'account',label:'Expected querying AWS account ID',control:'text'},
  {id:'operation',label:'Metadata operation',control:'select',default:'LIST',options:[{value:'LIST',label:'List available report metadata'},{value:'METADATA',label:'Read one exact report version'},{value:'AGREEMENTS',label:'List customer agreements applicable to this identity'}]},
  {id:'pages',label:'Maximum catalog pages',control:'number',default:10,min:1,max:20,showWhen:{input:'operation',equals:['LIST','AGREEMENTS']},hint:'100 records per page. An unfinished catalog is labelled incomplete.'},
  {id:'report',label:'Artifact report ID',control:'text',showWhen:{input:'operation',equals:['METADATA']},hint:'report- followed by the exact16-character ID from the catalog.'},
  {id:'version',label:'Exact report version',control:'number',default:1,min:1,max:2147483647,showWhen:{input:'operation',equals:['METADATA']}},
  {id:'approved',label:'Artifact metadata access and local retention approved',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved for this account and boundary'}]},
 ],
 build(values)                                                 {
  const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.artifact.'+path,message,{path}));
  const text=(key       )=>{const v=values[key];if(v!==undefined&&typeof v!=='string')reject(key,'Use a text selection.');return typeof v==='string'?v.trim():'';};
  const integer=(key       ,min       ,max       )=>{const v=values[key],n=typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;if(!Number.isSafeInteger(n)||n<min||n>max)reject(key,`Use a whole number from ${min} to ${max}.`);return n;};
  const region=text('aws_region'),account=text('account'),operation=text('operation'),approved=text('approved');
  if(region!=='us-east-1')reject('aws_region','Choose the reviewed commercial Artifact API region; other partitions and workload authorization are separate.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the expected12-digit querying account ID.');
  if(!['LIST','METADATA','AGREEMENTS'].includes(operation))reject('operation','Choose report catalog, exact-version metadata or applicable customer agreements.');
  if(approved!=='true')reject('approved','Record actual metadata access and retention approval.');
  const pages=operation==='LIST'||operation==='AGREEMENTS'?integer('pages',1,20):undefined,report=operation==='METADATA'?text('report'):undefined,version=operation==='METADATA'?integer('version',1,2147483647):undefined;
  if(operation==='METADATA'&&!/^report-[A-Za-z0-9]{16}$/.test(report??''))reject('report','Use the exact Artifact report ID from its catalog.');
  if(findings.length)return{files:{},findings};
  return{files:{'ARTIFACT-CONFIG.json':JSON.stringify({region,account,operation,approved:true,...(operation==='METADATA'?{report,version}:{pages})},null,2)+'\n','READ-REPORTS.py':artifactReportReader,'SERVICE-SETUP.md':artifactReportGuide,'requirements.txt':'boto3>=1.44.12,<2\n'},findings};
 }
}                            ;
