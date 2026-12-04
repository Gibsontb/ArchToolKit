                                                   
import {error,            } from '../core/findings.js';
import {discoverySummaryFiles} from './aws-discovery-summary-files.js';
export const AWS_DISCOVERY_SUMMARY_SERVICE={
 id:'aws_service_discovery_summary',label:'Read existing Application Discovery aggregate summary (SDK)',description:'Existing eligible account only. Verify the configured Migration Hub home region, then read aggregate discovery and collector counts. No collectors, agents, records, imports, exports, collection or migrations are created or started.',emits:[],
 inputs:[{id:'aws_region',label:'Existing approved Migration Hub home region',control:'select',blankLabel:'Choose the existing home region',options:[{value:'us-east-1',label:'US East (N. Virginia)'},{value:'us-west-2',label:'US West (Oregon)'}]},
 {id:'account',label:'Expected existing AWS account ID',control:'text'},
 {id:'authorization',label:'Aggregate access / retention approval reference',control:'text'},
 {id:'approved',label:'Existing ADS eligibility, exact home region and aggregate disclosure approved',control:'select',default:'false',options:[{value:'false',label:'Not recorded'},{value:'true',label:'Approved existing-account aggregate read'}]}],
 build(values){
  const findings          =[],reject=(path       ,message       )=>findings.push(error('aws.discovery-summary.'+path,message,{path}));
  const region=String(values.aws_region??''),account=String(values.account??''),authorization=String(values.authorization??'');
  if(!['us-east-1','us-west-2'].includes(region))reject('aws_region','Choose a qualified existing US home region. This recipe never sets or changes it.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact existing account ID.');
  if(!authorization||authorization!==authorization.trim()||authorization.length>256||/[\u0000-\u001f\u007f-\u009f]/.test(authorization))reject('authorization','Record the actual approved aggregate access and retention decision reference.');
  if(values.approved!=='true')reject('approved','Record prior ADS eligibility, home region and owner approval. An attestation is not an access grant.');
  return {files:findings.length?{}:discoverySummaryFiles({region,account,authorization}),findings};
 }
}                             ;
