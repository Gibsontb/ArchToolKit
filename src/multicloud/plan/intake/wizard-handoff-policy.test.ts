import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyPlan} from '../store.ts';
import {applyWizardHandoffPolicy,wizardHandoffPolicyFindings,assertWizardHandoffExportAllowed,WIZARD_RECEIPT_KEY,type WizardPolicyInput} from './wizard-handoff-policy.ts';
import type {Plan,PlanDecision,TargetDesign,WavePlan} from '../types.ts';
import {executionKit} from '../execute/kit.ts';
import {terraformFiles} from '../generate/terraform.ts';
import {ansibleFiles} from '../generate/ansible.ts';
import {generateAppStack} from '../apps/generate.ts';
import {assembleMigrationProject,PROJECT_PARTS} from '../../../ui/multicloud/project.ts';

const input:WizardPolicyInput={target:'aws',offering:'commercial',region:'us-west-2',answers:{dataSensitivity:'public',securityBaseline:'standard'}};
function saved(plan:Plan,selection:WizardPolicyInput):Plan{return{...plan,designOverrides:{...plan.designOverrides,[WIZARD_RECEIPT_KEY]:JSON.stringify({kind:'archtoolkit.wizard-selection',v:1,name:'My initiative',description:'Preserved description',source:'vsphere',...selection,policyFindings:[]})}};}
const decision:PlanDecision={engineVersion:'test',platforms:[],subsetScores:[],items:{},findings:[]};
const design:TargetDesign={platforms:[],findings:[]};

test('explicit commercial region is preserved without weakening project security',()=>{
 const base=emptyPlan('Policy test');const p={...base,requirements:{...base.requirements,securityBaseline:'stig' as const,keys:'hsm' as const,frameworks:['pci-dss-4' as const]}};
 const result=applyWizardHandoffPolicy(p,input);
 assert.equal(result.plan.requirements.regions.aws?.primary,'us-west-2');assert.equal(result.plan.requirements.securityBaseline,'stig');assert.equal(result.plan.requirements.keys,'hsm');assert.deepEqual(result.plan.requirements.frameworks,['pci-dss-4']);assert.equal(result.findings.some(f=>f.severity==='error'),false);
 assert.equal(wizardHandoffPolicyFindings(saved(result.plan,input)).some(f=>f.severity==='error'),false);
});
test('government offering, ambiguous public-sector labels, HSM and restricted notes never become commercial approval',()=>{
 for(const selection of [{...input,offering:'govcloud',region:'us-gov-west-1'},{...input,answers:{dataSensitivity:'ps-l5'}},{...input,answers:{dataSensitivity:'public',secretsModel:'hsm-backed'}},{...input,answers:{dataSensitivity:'public',complianceNotes:'ClassNet receiving scope'}},{...input,region:''},{...input,target:'proxmox'}]){
  const result=applyWizardHandoffPolicy(emptyPlan('Blocked'),selection);assert.ok(result.findings.some(f=>f.severity==='error'));
  const p=saved(result.plan,selection);assert.throws(()=>assertWizardHandoffExportAllowed(p),/reconciliation/);
  if(selection.offering==='govcloud'){assert.equal(result.plan.requirements.regions.aws?.primary,'us-gov-west-1');assert.equal(result.plan.requirements.sovereignty,'government-region');}
 }
});
test('generic regulated labels and free text do not invent framework certifications',()=>{
 const p=emptyPlan('Regulated');const result=applyWizardHandoffPolicy(p,{...input,answers:{dataSensitivity:'regulated',securityBaseline:'regulated',complianceNotes:'Review HIPAA applicability'}});
 assert.deepEqual(result.plan.requirements.frameworks,[]);assert.equal(result.plan.requirements.securityBaseline,'cis-l2');assert.ok(result.findings.some(f=>f.code==='wizard.handoff.framework'));
});
test('malformed receipts and forged empty finding arrays fail closed while old plans remain unchanged',()=>{
 const p=emptyPlan('Legacy');assert.deepEqual(wizardHandoffPolicyFindings(p),[]);
 for(const raw of ['{bad','{"kind":"archtoolkit.wizard-selection","v":1,"answers":{}}'])assert.ok(wizardHandoffPolicyFindings({...p,designOverrides:{[WIZARD_RECEIPT_KEY]:raw}}).some(f=>f.severity==='error'));
 const gov=saved(p,{...input,offering:'govcloud',region:'us-gov-west-1'});assert.ok(wizardHandoffPolicyFindings(gov).some(f=>f.severity==='error'));
});
test('blocked declarations withhold executable exports but preserve reviewable project intent',()=>{
 const p=saved(emptyPlan('Blocked intent'),{...input,offering:'govcloud',region:'us-gov-west-1'});
 const waves:WavePlan={settings:p.waveSettings,waves:[],groups:[],findings:[]};
 for(const build of [()=>executionKit(p,decision,design,waves),()=>terraformFiles(p,decision,design),()=>ansibleFiles(p,decision,design),()=>generateAppStack(p,[])])assert.throws(build,/reconciliation/);
 const project=assembleMigrationProject({plan:p,decision,design,waves},{parts:PROJECT_PARTS.map(x=>x.id)});
 assert.ok(Object.keys(project.files).some(path=>path.endsWith('/WIZARD-DECLARATIONS-BLOCKED.md')));
 assert.ok(Object.keys(project.files).some(path=>path.endsWith('/plan/plan.json')));
 assert.ok(Object.keys(project.files).every(path=>! /\.(?:tf|sh|ps1|py|ya?ml)$/.test(path)));
 const report=Object.entries(project.files).find(([path])=>path.endsWith('/reports/migration-project-plan.md'))![1];assert.match(report,/Preserved description/);assert.match(report,/us-gov-west-1/);assert.match(report,/govcloud/);
});
