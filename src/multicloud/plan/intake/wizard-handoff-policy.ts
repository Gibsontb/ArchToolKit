import {error,warning,type Finding} from '../../../core/findings.ts';
import {parseUniqueJson} from '../../../core/strict-json.ts';
import {PLACEMENT_REGIONS,regionEnvironment} from '../../../kit/placement-regions.ts';
import type {Plan,Platform,SecurityBaseline,Sovereignty} from '../types.ts';

export const WIZARD_RECEIPT_KEY='migration:setup:wizard-receipt';
export interface WizardPolicyInput {
 readonly answers:Readonly<Record<string,string|readonly string[]>>;
 readonly target:string;
 readonly offering:string;
 readonly region:string;
}
const platforms=new Set(['aws','azure','google','oci','vmware']);
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const scalar=(a:WizardPolicyInput['answers'],key:string):string=>typeof a[key]==='string'?a[key] as string:'';
const sovereigntyRank:Record<Sovereignty,number>={'none':0,'sovereign-region':1,'government-region':2,'dedicated':3,'air-gapped':4};
const strongerBaseline=(existing:SecurityBaseline,next:SecurityBaseline):SecurityBaseline=>
 existing==='internal'||existing==='stig'?existing:next==='stig'?'stig':existing==='cis-l2'||next==='cis-l2'?'cis-l2':'cis-l1';

/** Map explicit choices only. Labels and free-text notes never establish certification or an ATO. */
export function applyWizardHandoffPolicy(plan:Plan,input:WizardPolicyInput):{plan:Plan;findings:readonly Finding[]}{
 const findings:Finding[]=[],block=(key:string,message:string)=>findings.push(error('wizard.handoff.'+key,message,{path:WIZARD_RECEIPT_KEY}));
 for(const key of ['dataSensitivity','securityBaseline','secretsModel','complianceNotes','dataProtection'])if(input.answers[key]!==undefined&&typeof input.answers[key]!=='string')block('field-shape','A security/data declaration has an unsupported value shape; reconcile it rather than dropping it.');
 const target=({gcp:'google',vcf:'vmware'} as Readonly<Record<string,string>>)[input.target]??input.target;
 if(!platforms.has(target)){block('target','The selected target has no domain-platform adapter; do not substitute a default cloud.');return{plan,findings};}
 const platform=target as Platform,requirements=plan.requirements;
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
export function wizardHandoffPolicyFindings(plan:Plan):Finding[]{
 const raw=plan.designOverrides[WIZARD_RECEIPT_KEY];
 if(raw===undefined)return[];
 try{
  if(typeof raw!=='string'||new TextEncoder().encode(raw).length>98304)throw Error('Invalid receipt');
  const receipt=parseUniqueJson(raw,{maxCharacters:98304,maxNodes:10000});
  if(!object(receipt)||receipt.kind!=='archtoolkit.wizard-selection'||receipt.v!==1||!object(receipt.answers)||!['target','offering','region'].every(k=>typeof receipt[k]==='string'))throw Error('Invalid receipt');
  for(const value of Object.values(receipt.answers))if(!(typeof value==='string'||Array.isArray(value)&&value.every(v=>typeof v==='string')))throw Error('Invalid answers');
  return [...applyWizardHandoffPolicy(plan,{answers:receipt.answers as WizardPolicyInput['answers'],target:receipt.target as string,offering:receipt.offering as string,region:receipt.region as string}).findings];
 }catch{
  return[error('wizard.handoff.receipt','The saved wizard declaration receipt is malformed. Reconcile the handoff before generating executable files.',{path:WIZARD_RECEIPT_KEY})];
 }
}

export function assertWizardHandoffExportAllowed(plan:Plan):void{
 const blocked=wizardHandoffPolicyFindings(plan).filter(f=>f.severity==='error');
 if(blocked.length)throw Error('Wizard declarations require reconciliation before executable export: '+blocked.map(f=>f.message).join(' '));
}

/** Presentation only; malformed receipts are separately blocked by the policy findings. */
export function wizardHandoffReceipt(plan:Plan):Readonly<Record<string,unknown>>|undefined{
 const raw=plan.designOverrides[WIZARD_RECEIPT_KEY];
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>98304)return;
 try{const value=parseUniqueJson(raw,{maxCharacters:98304,maxNodes:10000});if(object(value)&&value.kind==='archtoolkit.wizard-selection'&&value.v===1)return value;}catch{/* report the blocking policy finding instead */}
}
