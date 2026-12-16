import {error,warning,            } from '../../../core/findings.js';
import {parseUniqueJson} from '../../../core/strict-json.js';
import {PLACEMENT_REGIONS,regionEnvironment} from '../../../kit/placement-regions.js';
                                                                                         
import{awsMigrationBoundaryFindings}from'../aws-migration-boundary.js';

export const WIZARD_RECEIPT_KEY='migration:setup:wizard-receipt';
export const WIZARD_UNASSIGNED_SOURCES_KEY='migration:setup:unassigned-source-workloads';
// Stored receipts include the selected estate IDs; the incoming handoff keeps its smaller limit.
const RECEIPT_LIMIT=8*1024*1024;
const RECEIPT_NODES=100000;
                                    
                                                                    
                        
                          
                        
 
const platforms=new Set(['aws','azure','google','oci','vmware']);
const object=(v        )                            =>v!==null&&typeof v==='object'&&!Array.isArray(v);
const scalar=(a                             ,key       )       =>typeof a[key]==='string'?a[key]          :'';
const sovereigntyRank                           ={'none':0,'sovereign-region':1,'government-region':2,'dedicated':3,'air-gapped':4};
const strongerBaseline=(existing                 ,next                 )                 =>
 existing==='internal'||existing==='stig'?existing:next==='stig'?'stig':existing==='cis-l2'||next==='cis-l2'?'cis-l2':'cis-l1';

/** Map explicit choices only. Labels and free-text notes never establish certification or an ATO. */
export function applyWizardHandoffPolicy(plan     ,input                  )                                        {
 const findings          =[],block=(key       ,message       )=>findings.push(error('wizard.handoff.'+key,message,{path:WIZARD_RECEIPT_KEY}));
 for(const key of ['dataSensitivity','securityBaseline','secretsModel','complianceNotes','dataProtection'])if(input.answers[key]!==undefined&&typeof input.answers[key]!=='string')block('field-shape','A security/data declaration has an unsupported value shape; reconcile it rather than dropping it.');
 const target=({gcp:'google',vcf:'vmware'}                                   )[input.target]??input.target;
 if(!platforms.has(target)){block('target','The selected target has no domain-platform adapter; do not substitute a default cloud.');return{plan,findings};}
 const platform=target            ,requirements=plan.requirements;
 if(!requirements.allowed.includes(platform))block('allowed','The selected target is outside this project’s allowed platforms. Review that conflict before generation.');
 const regions={...requirements.regions};
 if(platform!=='vmware'){
  if(input.region)regions[platform]={...regions[platform],primary:input.region};
  if(!input.region||!PLACEMENT_REGIONS[platform]?.includes(input.region))block('region','The selected target region is missing or unrecognized; no default region was substituted.');
 }else if(input.region)regions.vmware={...regions.vmware,primary:input.region};
 const detected=platform==='vmware'?'commercial':regionEnvironment(platform,input.region);
 const offering=input.offering||detected;
 let sovereignty=requirements.sovereignty;
 if(offering!=='commercial'||detected!=='commercial'){
  if(sovereigntyRank[sovereignty]<sovereigntyRank['government-region'])sovereignty='government-region';
  block('boundary','The requested government/restricted offering is retained, but this handoff has no qualified receiving-boundary execution path. Review it explicitly; commercial defaults cannot replace it.');
 }else if(requirements.sovereignty!=='none'){
  block('sovereignty','This project already declares a restricted sovereignty requirement. Commercial wizard choices cannot silently downgrade that requirement.');
 }
 if(input.offering&&detected&&input.offering!==detected)block('offering-region','The selected offering and region disagree. Resolve the mismatch before generation.');
 const sensitivity=scalar(input.answers,'dataSensitivity');
 if(!['public','internal','confidential','regulated','ps-l2','ps-l4','ps-l5','ps-l6'].includes(sensitivity))block('sensitivity','The wizard data-sensitivity choice is missing or unsupported; select and review it explicitly.');
 if(sensitivity.startsWith('ps-'))block('public-sector','The public-sector level is a retained declaration, not a DoD, civilian, classification or authorization determination. This handoff cannot approve that receiving boundary.');
 if(sensitivity==='regulated'&&!requirements.frameworks.length)block('framework','Regulated data was selected without explicit project frameworks. Review the applicable requirements rather than inferring them from a generic label.');
 const baseline=scalar(input.answers,'securityBaseline');
 let securityBaseline=requirements.securityBaseline;
 if(baseline==='stig')securityBaseline=strongerBaseline(securityBaseline,'stig');
 else if(baseline==='regulated')securityBaseline=strongerBaseline(securityBaseline,'cis-l2');
 else if(baseline&&baseline!=='standard'&&baseline!=='minimal')block('baseline','The declared security baseline is unsupported and was not replaced with a default.');
 let keys=requirements.keys;
 const secrets=scalar(input.answers,'secretsModel');
 if(secrets&&!['basic','secrets-manager','hsm-backed'].includes(secrets))block('secrets','The declared key/secrets model is unsupported and was not replaced with a default.');
 const protection=scalar(input.answers,'dataProtection');
 if(protection&&!['at-rest','in-transit-and-at-rest','field-level'].includes(protection))block('protection','The declared data-protection model is unsupported and must be reviewed.');
 if(secrets==='hsm-backed'){
  keys='hsm';block('hsm','HSM-backed keys were requested. Preserve that requirement and qualify the actual key/module configuration before exporting executable infrastructure.');
 }
 const notes=scalar(input.answers,'complianceNotes');
 if(/\b(?:classified|classnet|secret|top[\s_-]+secret|il[\s-]*6)\b/i.test(notes))block('restricted-notes','The notes contain a restricted/classification declaration requiring explicit review. A commercial selection cannot silently erase it.');
 if(notes)findings.push(warning('wizard.handoff.notes','Compliance notes are retained verbatim for review; free text is not interpreted as a framework, certificate or approval.',{path:WIZARD_RECEIPT_KEY}));
 return{plan:{...plan,requirements:{...requirements,regions,sovereignty,securityBaseline,keys}},findings};
}

/** Re-evaluate declarations for every export; stored finding arrays are never an authorization bypass. */
export function wizardHandoffPolicyFindings(plan     ,design                                )          {
 const direct          =[];
 const unassigned=plan.designOverrides?.[WIZARD_UNASSIGNED_SOURCES_KEY];
 if(unassigned!==undefined){
  try{
   const value=parseUniqueJson(unassigned,{maxCharacters:8*1024*1024,maxNodes:100000})                          ;
   if(!object(value)||value.v!==1||Object.keys(value).sort().join(',')!=='rows,v'||!Array.isArray(value.rows))throw Error('Invalid retained source scope.');
   const ids=new Set        (),sources=new Set        ();
   for(const row of value.rows){if(!object(row)||Object.keys(row).sort().join(',')!=='sourceUid,workload'||typeof row.workload!=='string'||!row.workload||row.workload.length>1024||typeof row.sourceUid!=='string'||!row.sourceUid||row.sourceUid.length>2048||ids.has(row.workload)||sources.has(row.sourceUid))throw Error('Invalid retained source identity.');ids.add(row.workload);sources.add(row.sourceUid);}
   const pending=plan.workloads.filter(w=>ids.has(w.id)||!!w.sourceUid&&sources.has(w.sourceUid));
   if(pending.length)direct.push(error('wizard.handoff.unassigned-sources',`${pending.length} source VM(s) were retained without an application assignment. Their source facts are preserved, but the selected application answers were not applied to them. Assign their applications and review/apply the wizard scope again, or explicitly remove them from this initiative, before exporting executable code.`,{path:WIZARD_UNASSIGNED_SOURCES_KEY}));
  }catch{direct.push(error('wizard.handoff.unassigned-sources','The retained unassigned source scope is malformed. Reconcile it through source inventory and wizard scope review before executable export.',{path:WIZARD_UNASSIGNED_SOURCES_KEY}));}
 }
 const govActual=!!design?.platforms.some(p=>p.platform==='aws'&&['us-gov-east-1','us-gov-west-1'].includes(p.region));
 const govFindings=govActual&&design?awsMigrationBoundaryFindings(plan,design):[];
 const govReviewed=govActual&&govFindings.length===0;
 const finish=(findings          )=>{
  if(!govReviewed)return findings;
  // A current owner declaration can qualify only this finite Gov VM route.
  // Unsupported classifications, malformed answers, IL6 and other controls remain errors.
  const qualified=new Set(['wizard.handoff.legacy-aws-boundary','wizard.handoff.design-region','wizard.handoff.current-boundary','wizard.handoff.boundary','wizard.handoff.sovereignty','wizard.handoff.hsm']);
  return findings.filter(f=>!qualified.has(f.code));
 };
 if(govActual)direct.push(...govFindings);
 // Legacy plan files can declare the boundary directly without wizard answers.
 // Inspect only actual AWS targets, not an allowed-platform list or a recommendation.
 if(design?.platforms.some(p=>p.platform==='aws')){
  const required=plan.requirements.sovereignty;
  const aws=design.platforms.filter(p=>p.platform==='aws');
  const regions=[plan.requirements.regions.aws?.primary,plan.requirements.regions.aws?.dr,...aws.flatMap(p=>[p.region,p.drRegion])].filter((r)            =>!!r);
  const restrictedAws=regions.some(r=>['govcloud','restricted','secret','top-secret'].includes(regionEnvironment('aws',r)));
  if(required==='government-region'||required==='air-gapped'||restrictedAws)direct.push(error('wizard.handoff.legacy-aws-boundary','This actual AWS migration design declares a government or air-gapped receiving boundary. That full migration/execution path is not qualified here; preserve the declared requirements and review the destination rather than substituting commercial defaults. Individual separately qualified service workflows remain separate.',{path:required==='government-region'||required==='air-gapped'?'requirements.sovereignty':'requirements.regions.aws'}));
 }
 const receipt=wizardHandoffReceipt(plan);
 const awsDeclaration=receipt?.target==='aws'||(plan.appPlans??[]).some(app=>(app.design?.cloud??app.platform)==='aws'&&Object.keys(app.design?.answers??{}).some(key=>['dataSensitivity','securityBaseline','secretsModel','complianceNotes','dataProtection'].includes(key)));
 if(design&&awsDeclaration){
  const current=plan.requirements.regions.aws;
  for(const target of design.platforms.filter(p=>p.platform==='aws')){
   if(!current?.primary||!PLACEMENT_REGIONS.aws?.includes(current.primary)||regionEnvironment('aws',current.primary)!=='commercial'||target.region!==current.primary)direct.push(error('wizard.handoff.design-region','The actual AWS design region does not match a current recognized commercial declaration. Reconcile the saved selection and regenerate the design before executable export.',{path:'requirements.regions.aws.primary'}));
   if(target.drRegion&&(regionEnvironment('aws',target.drRegion)!=='commercial'||!PLACEMENT_REGIONS.aws?.includes(target.drRegion)||(current?.dr&&target.drRegion!==current.dr)))direct.push(error('wizard.handoff.design-dr-region','The actual AWS DR region is restricted, unrecognized or contradicts the explicitly declared DR region. Reconcile it before executable export.',{path:'requirements.regions.aws.dr'}));
  }
 }
 for(const app of plan.appPlans??[]){
  const answers=app.design?.answers;
  if(!answers||!['dataSensitivity','securityBaseline','secretsModel','complianceNotes','dataProtection'].some(key=>answers[key]!==undefined&&answers[key]!==''))continue;
  const target=app.design?.cloud??app.platform;
  if(!target){direct.push(error('wizard.handoff.target-unresolved','This application declares security or data-handling requirements but has no explicit target platform. Select and review its target before executable export; a recommendation is not an approved receiving boundary.',{path:'appPlans.'+app.app+'.design.answers'}));continue;}
  const region=plan.requirements.regions[target]?.primary??'';
  const offering=target==='vmware'?'commercial':regionEnvironment(target,region);
  direct.push(...applyWizardHandoffPolicy(plan,{answers:answers                                ,target,offering,region}).findings.map(f=>({...f,path:'appPlans.'+app.app+'.design.answers'})));
 }
 const raw=plan.designOverrides[WIZARD_RECEIPT_KEY];
 if(raw===undefined)return finish(direct);
 try{
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>RECEIPT_LIMIT)throw Error('Invalid receipt');
  const receipt=parseUniqueJson(raw,{maxCharacters:RECEIPT_LIMIT,maxNodes:RECEIPT_NODES});
  if(!object(receipt)||receipt.kind!=='archtoolkit.wizard-selection'||receipt.v!==1||!object(receipt.answers)||!['target','offering','region'].every(k=>typeof receipt[k]==='string'))throw Error('Invalid receipt');
  for(const value of Object.values(receipt.answers))if(!(typeof value==='string'||Array.isArray(value)&&value.every(v=>typeof v==='string')))throw Error('Invalid answers');
  const findings=applyWizardHandoffPolicy(plan,{answers:receipt.answers                                ,target:receipt.target          ,offering:receipt.offering          ,region:receipt.region          }).findings;
  if(receipt.target==='aws'){
   const current=plan.requirements.regions.aws?.primary??'';
   if(!current||!PLACEMENT_REGIONS.aws?.includes(current))direct.push(error('wizard.handoff.current-region','The current AWS primary region is missing or unrecognized. Restore an explicit selection; a design default cannot replace the declaration.',{path:'requirements.regions.aws.primary'}));
   if(current&&regionEnvironment('aws',current)!=='commercial')direct.push(error('wizard.handoff.current-boundary','The current AWS region requests a government/restricted receiving boundary. The retained commercial receipt does not qualify that execution path.',{path:'requirements.regions.aws.primary'}));
  }
  return finish([...direct,...findings]);
 }catch{
  return[...direct,error('wizard.handoff.receipt','The saved wizard declaration receipt is malformed. Reconcile the handoff before generating executable files.',{path:WIZARD_RECEIPT_KEY})];
 }
}

export function assertWizardHandoffExportAllowed(plan     ,design                                )     {
 const blocked=wizardHandoffPolicyFindings(plan,design).filter(f=>f.severity==='error');
 if(blocked.length)throw Error('Migration boundary and wizard declarations require reconciliation before executable export: '+blocked.map(f=>f.message).join(' '));
}

/** Presentation only; malformed receipts are separately blocked by the policy findings. */
export function wizardHandoffReceipt(plan     )                                           {
 const raw=plan.designOverrides[WIZARD_RECEIPT_KEY];
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>RECEIPT_LIMIT)return;
 try{const value=parseUniqueJson(raw,{maxCharacters:RECEIPT_LIMIT,maxNodes:RECEIPT_NODES});if(object(value)&&value.kind==='archtoolkit.wizard-selection'&&value.v===1)return value;}catch{/* report the blocking policy finding instead */}
}
