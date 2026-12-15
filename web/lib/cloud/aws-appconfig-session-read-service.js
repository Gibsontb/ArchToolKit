                                                   
import {error,            } from '../core/findings.js';
import {appconfigSessionReadFiles} from './aws-appconfig-session-read-files.js';

/** Existing resources only; deliberately separate from configuration creation/deployment. */
export const AWS_APPCONFIG_SESSION_READ_SERVICE={
 id:'aws_service_appconfig_session_read',label:'Read one approved existing hosted configuration (SDK)',
 description:'Retrieve one completed hosted/freeform version into a new protected POSIX directory. Exact owner, deployment, version label and approved content hash required. No polling, configuration application or resource changes.',emits:[],
 inputs:[
  {id:'aws_region',label:'Existing configuration region',control:'select',blankLabel:'Choose region',options:[{value:'us-east-1',label:'US East (N. Virginia)'},{value:'us-west-2',label:'US West (Oregon)'}]},
  {id:'account',label:'Expected owning and caller account ID',control:'text'},
  {id:'application',label:'Existing application ID',control:'text'},
  {id:'environment',label:'Existing environment ID',control:'text'},
  {id:'profile',label:'Existing hosted/freeform profile ID',control:'text'},
  {id:'deployment',label:'Latest completed environment deployment number',control:'number'},
  {id:'configurationVersion',label:'Expected hosted configuration version number',control:'number'},
  {id:'versionLabel',label:'Expected version label',control:'text',hint:'Use the existing owner-reviewed label, not only the numeric hosted version.'},
  {id:'sha256',label:'Approved payload SHA-256',control:'text',hint:'64 lowercase hex characters from the approved exact configuration bytes; not a guessed or newly trusted digest.'},
  {id:'outputParent',label:'Approved existing protected POSIX output directory',control:'text',hint:'Absolute path on the approved Linux/macOS controller, owned by its user with no group/world access. GUI remains usable on Windows.'},
  {id:'outputName',label:'New receipt directory name',control:'text',default:'appconfig-read'},
  {id:'dataClassification',label:'Declared payload handling category',control:'select',blankLabel:'Choose approved category',options:[{value:'UNCLASSIFIED',label:'UNCLASSIFIED'},{value:'CUI',label:'CUI — approved receiving boundary required'}]},
  {id:'receivingBoundary',label:'Approved receiving boundary identifier',control:'text',hint:'Record the actual permitted enclave/system and output boundary; this declaration does not grant authorization.'},
  {id:'authorization',label:'Data owner / receiving boundary / retention decision reference',control:'text'},
  {id:'approved',label:'Exact non-secret payload, retrieval and local receiving boundary approved',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved bounded retrieval and local receipt'}]},
 ],
 build(values){
  const findings          =[],reject=(key       ,message       )=>findings.push(error('aws.appconfig-session.'+key,message,{path:key}));
  const text=(key       )=>typeof values[key]==='string'?values[key]          :String(values[key]??'');
  const region=text('aws_region'),account=text('account'),application=text('application'),environment=text('environment'),profile=text('profile'),versionLabel=text('versionLabel'),sha256=text('sha256'),outputParent=text('outputParent'),outputName=text('outputName'),authorization=text('authorization'),dataClassification=text('dataClassification'),receivingBoundary=text('receivingBoundary');
  if(!['us-east-1','us-west-2'].includes(region))reject('aws_region','Select a qualified commercial region.');
  if(!/^\d{12}$/.test(account))reject('account','Enter the exact owning/caller account ID.');
  for(const [key,value]of Object.entries({application,environment,profile}))if(!/^[a-z0-9]{4,7}$/.test(value))reject(key,'Enter the existing resource ID (4–7 lowercase letters or digits), not a name or ARN.');
  const integer=(key       )=>{const value=text(key);if(!/^[1-9]\d{0,8}$/.test(value))reject(key,'Enter a positive integer of at most nine digits.');return Number(value);};
  const deployment=integer('deployment'),configurationVersion=integer('configurationVersion');
  if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(versionLabel)||/^\d+$/.test(versionLabel))reject('versionLabel','Enter a 1–64 character alphanumeric version label with optional dot, underscore or hyphen; it cannot be only digits.');
  if(!/^[0-9a-f]{64}$/.test(sha256))reject('sha256','Enter the approved exact payload SHA-256, using 64 lowercase hex characters.');
  if(!/^\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+$/.test(outputParent)||outputParent.split('/').some(p=>p==='.'||p==='..'))reject('outputParent','Use an absolute POSIX directory path with plain letters, digits, dot, underscore or hyphen components, without traversal.');
  if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(outputName))reject('outputName','Use 1–64 letters, digits, hyphens or underscores, starting with a letter or digit.');
  if(!authorization||authorization!==authorization.trim()||authorization.length>256||/[\u0000-\u001f\u007f-\u009f]/.test(authorization))reject('authorization','Record the actual data-owner, receiving-boundary and retention decision reference (1–256 characters).');
  if(!['UNCLASSIFIED','CUI'].includes(dataClassification))reject('dataClassification','Select an owner-declared UNCLASSIFIED or CUI payload category. Classified processing is not qualified.');
  if(!receivingBoundary||receivingBoundary!==receivingBoundary.trim()||receivingBoundary.length>256||/[\u0000-\u001f\u007f-\u009f]/.test(receivingBoundary))reject('receivingBoundary','Record the approved receiving enclave/system identifier (1–256 characters).');
  if(values.approved!=='true')reject('approved','Record approval for this exact non-secret payload and receiving boundary.');
  return {files:findings.length?{}:appconfigSessionReadFiles({version:1,region,account,application,environment,profile,deployment,configurationVersion,versionLabel,sha256,outputParent,outputName,authorization,dataClassification,receivingBoundary,approved:true}),findings};
 },
}                             ;
