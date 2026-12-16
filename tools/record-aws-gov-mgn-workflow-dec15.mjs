/** One-time finite software qualification; never closes platform or authorization gates. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const project=read('.work/tmp/gov-reports-final-rzgsZI/report.json');
const provider=read('.work/tmp/gov-reports-final-rzgsZI/provider-validation/report.json');
const ui=read('.work/tmp/gov-boundary-ui-USXHDA/report.json');
const ci=read('.work/tmp/gov-ci-final-reconcile-ZiHhwD/report.json');
const native=read('.work/tmp/gov-ci-native-YcS9Ri/report.json');
assert.equal(project.status,'passed');
assert.equal(createHash('sha256').update(readFileSync(project.project)).digest('hex'),project.sha256);
assert.equal(provider.sha256,project.sha256);
assert.equal(provider.results.length,3);
assert.ok(provider.results.every(x=>x.valid&&x.accountBound&&x.fips&&!x.diagnostics.length));
assert.equal(new Set(project.items.map(x=>x.source.sourceUid)).size,2);
assert.ok(project.items.every(x=>x.path==='aws-mgn'&&x.target.terraformDir==='apps/aws/prod'));
assert.deepEqual(project.manifest,{status:'DECLARED_PLANNING_BOUNDARY_ONLY',independentlyVerified:false,authorizationGranted:false,liveAcceptanceVerified:false});
for(const key of ['supportedFileImports','uncheckedMetadataRejected','dirtyDeclarationImmediatelyClearsSavedReview','actualTimelineEditInvalidates','reloadRetainsReview','portableImportClearsReview'])assert.equal(ui.assertions[key],true);
assert.deepEqual(ui.pageErrors,[]);
assert.equal(ci.actualProjectSha256,project.sha256);
assert.ok(ci.rows.every(x=>x.currentSourceExact));
assert.equal(native.nativeRuntimeCases.length,11);
assert.equal(native.realAwsCalls,0);assert.equal(native.realTerraformCalls,0);assert.equal(native.network,false);
const file='docs/platform-delivery-reviews.json',reviews=read(file);
for(const gate of ['classification-and-authorization','region-and-platform-routing','plan-procedures-code-report'])assert.ok(!reviews.aws.integrationProgress[gate].govMigrationWorkflow,'Do not replay this qualification.');
const evidence={date:'2026-12-15',state:'FINITE_EXISTING_SOURCE_GOV_MGN_SOFTWARE_WORKFLOW_LOCALLY_QUALIFIED',evidence:'docs/aws-gov-mgn-workflow-dec15.json',actualProjectSha256:project.sha256,broaderGateClosed:false,authorizationGranted:false,liveAcceptanceVerified:false};
const doc={...evidence,scope:'Existing registered agent-based VM sources to replicated EC2 in one reviewed GovCloud account/region, UNCLASSIFIED/CUI owner declarations; unchanged reviewed production sources only.',
 evidence:{model:'docs/aws-gov-migration-boundary-model-dec15.json',technical:'docs/aws-gov-mgn-technical-dec15.json',settings:'docs/aws-gov-terraform-binding-dec15.json',ui:'docs/aws-gov-migration-ui-report-dec15.json',fullProject:'docs/aws-gov-full-project-dec15.json'},
 verification:{focusedGovTests:16,actualGuiProject:project.project,actualProjectSha256:project.sha256,terraformRoots:provider.results,nativeCiLocalStubCases:11,currentCiBytes:ci.rows,globalTypecheckPassed:false,changedGovProductionDiagnostics:0},
 limits:['No production ATO/APL, independent classification, client cryptographic-module validation or live acceptance.','No deployment, agent installation, replication, launch, cutover, remote-state access or live OIDC exchange.','No Gov pricing completeness, new services, database/container/agentless migration, standalone Gov bootstrap/pilot, native HSM or nonproduction copies.','Actual GUI qualification uses supported inventory/plan file imports and current Constraints review; this does not qualify a new full Gov wizard journey.','Broad AWS service coverage and four broader integration gates remain open.'],recordScriptExecutedOnce:true};
for(const gate of ['classification-and-authorization','region-and-platform-routing','plan-procedures-code-report'])reviews.aws.integrationProgress[gate].govMigrationWorkflow=evidence;
writeFileSync('docs/aws-gov-mgn-workflow-dec15.json',JSON.stringify(doc,null,2)+'\n');
writeFileSync(file,JSON.stringify(reviews,null,2)+'\n');
console.log('Recorded finite existing-source Gov MGN software workflow; broader gates remain open.');
