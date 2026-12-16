/** One-time bounded software evidence; broad AWS/TCO/operational gates stay open. */
import {readFileSync,writeFileSync,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const entry=read('.work/tmp/aws-full-estate-entry-z4abox/report.json');
const review=read('.work/tmp/aws-full-estate-review-report-Wnsvd6/report.json');
const code=read('.work/tmp/aws-synthetic-scale-report-KLxopP/report.json');
const priced=read('.work/tmp/aws-scale-priced-project-GlLUvN/report.json');
const provider=read('.work/tmp/aws-synthetic-scale-report-KLxopP/provider-validation/report.json');
const indexing=read('docs/aws-wizard-continue-indexing-dec15.json');
for(const p of[entry,review,code,priced]){assert.equal(p.status,'passed');assert.deepEqual(p.pageErrors,[]);assert.deepEqual(p.externalRequests,[]);assert.equal(p.stateWritesInjected,false);assert.equal(p.liveAwsCalls,0);}
assert.equal(entry.workloads,15254);assert.equal(entry.apps,377);assert.equal(entry.unassignedRetainedUnchanged,9);assert.ok(entry.allSelectedAppAnswersSurviveReload);
assert.equal(review.uniqueSourceUids,15254);assert.equal(review.runnableFiles,0);assert.ok(review.unassignedExecutableGuard);
assert.equal(code.manifestSourceUids,15254);assert.equal(code.ansibleSources,15254);assert.equal(code.ansibleTargetGroups,15254);assert.equal(code.generationErrors,0);assert.ok(code.ansibleSourceUidAndWaveMatchManifest&&code.allLaunchFilesMatchManifestResources);
assert.equal(provider.results.length,2);assert.ok(provider.results.every(p=>p.valid&&!p.diagnostics.length));
assert.equal(priced.uniqueAssignedUids,15254);assert.equal(priced.matchedCurrentDesign,15254);assert.ok(priced.oneInstancePerSourceVm&&priced.originalAssignmentBytesPreserved&&priced.exactBigIntRowSum);assert.equal(priced.monthlyComputeUsd,'1374667.5990000');assert.equal(priced.pricingFiles,4);assert.equal(priced.unchangedPriorCodeFiles,34373);assert.equal(priced.actualBillingSavingsOrFullTcoClaim,false);
for(const p of[review,code,priced]){const hash=createHash('sha256');for await(const bytes of createReadStream(p.project??p.file))hash.update(bytes);assert.equal(hash.digest('hex'),p.sha256);}
const file='docs/platform-delivery-reviews.json',reviews=read(file);
const gates=['inventory-to-sizing','plan-procedures-code-report','onprem-destination-tco'];
for(const gate of gates)assert.ok(!reviews.aws.integrationProgress[gate].largeVmWorkflow,'Do not replay this record.');
const evidence={date:'2026-12-15',state:'FINITE_LARGE_VM_SOFTWARE_WORKFLOW_LOCALLY_QUALIFIED',evidence:'docs/aws-large-vm-workflow-dec15.json',broaderGateClosed:false,liveAcceptanceVerified:false};
const doc={...evidence,scope:'Actual original estate input/review preserves all default-scope identities; independent clean synthetic Linux/UEFI/non-RDM estate proves full commercial AWS code and compute-pricing integration at 15,254 VMs/377 applications.',
 evidence:{storage:'docs/estate-storage-atomic-dec15.json',actualEstate:'docs/aws-full-estate-entry-dec15.json',syntheticCode:'docs/aws-synthetic-scale-code-dec15.json',syntheticPricedCode:'docs/aws-scale-priced-code-dec15.json',indexing:'docs/aws-wizard-continue-indexing-dec15.json'},
 originalEstate:{workloadVms:16794,templates:447,defaultScope:15254,apps:377,unassignedRetained:9,reviewProject:review.file,reviewSha256:review.sha256,executableReadiness:false},
 syntheticSoftware:{vms:15254,apps:377,codeProject:code.project,codeSha256:code.sha256,codeGenerationErrors:0,terraformRoots:provider.results.map(p=>({root:p.root,valid:p.valid,diagnostics:p.diagnostics})),pricedProject:priced.project,pricedSha256:priced.sha256,pricingFiles:4,originalAssignmentBytesPreserved:true,unchangedCodeFiles:34373,computeOnlyMonthlyUsd:priced.monthlyComputeUsd,syntheticRate:true},
 measuredOptimization:{counterfactualOnly:true,beforeMs:indexing.phaseBeforeMs.applyWizardIntent,afterMs:indexing.phaseAfterMs.applyWizardIntent,completeOutput:indexing.completeOutputExact},
 limits:['Original estate still requires actual application grouping for nine VMs, Foundation design and resolution of replication blockers; synthetic data does not resolve those records.','Synthetic compute pricing is not an actual customer bill, full TCO, savings result, OS/license inference or target suitability approval.','No live credentials, cloud deployment, migration, Ansible playbook execution, source copy, agency authorization or ATO acceptance.','Four broader integration gates and wider AWS catalog qualification remain open.'],recordScriptExecutedOnce:true};
for(const gate of gates)reviews.aws.integrationProgress[gate].largeVmWorkflow=evidence;
writeFileSync('docs/aws-large-vm-workflow-dec15.json',JSON.stringify(doc,null,2)+'\n');
writeFileSync(file,JSON.stringify(reviews,null,2)+'\n');
console.log('Recorded large VM software workflow; original estate readiness and broader gates remain open.');
