/** Independent checks against the actual new-Linux project download. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {parseCsv} from '../src/core/csv.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
const dir=process.argv[2];assert.ok(dir,'Pass the actual Reports evidence directory');
const report=JSON.parse(readFileSync(dir+'/report.json','utf8')),bytes=readFileSync(report.project);
const sha=createHash('sha256').update(bytes).digest('hex');assert.equal(sha,report.projectSha256);
const zip=openZip(new Uint8Array(bytes));
const pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);
const prefix=pn.slice(0,-'plan/plan.json'.length),json=async p=>JSON.parse(await zip.text(prefix+p));
const plan=await json('plan/plan.json'),manifest=await json('migration/execute/manifest/items.json'),scope=await json('migration/execute/manifest/deployment-scope.json');
const index=await json('reports/generated-code-index.json');assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);
assert.equal(plan.workloads.length,2);assert.equal(manifest.items.length,2);assert.equal(scope.targets.length,2);
assert.deepEqual(new Set(manifest.items.map(i=>i.id)),new Set(plan.workloads.map(w=>w.id)));
assert.deepEqual(scope.targets.map(t=>t.env).sort(),['dev','prod']);
for(const w of plan.workloads){
 const item=manifest.items.find(i=>i.id===w.id),target=scope.targets.find(t=>t.workload===w.id);
 assert.ok(item&&target);assert.equal(item.path,'deploy');assert.equal(item.script,undefined);
 assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});
 assert.equal(target.env,w.env);assert.equal(target.terraformDir,'apps/aws/'+w.env);
 assert.equal(item.target.terraformDir,target.terraformDir);
 assert.equal(target.identityTags.atk_item,w.id);assert.equal(target.identityTags.atk_env,w.env);
 assert.equal(target.guestLimit,'platform_aws:&env_'+w.env);
 const compute=await zip.text(prefix+target.terraformDir+'/01-compute.tf');
 assert.ok(compute);assert.equal([...compute.matchAll(/\batk_item\s*=/g)].length,1,'One planned instance in each environment');
 assert.ok(compute.includes('atk_item = '+JSON.stringify(w.id)));
 for(const other of plan.workloads.filter(o=>o.id!==w.id))assert.ok(!compute.includes('atk_item = '+JSON.stringify(other.id)),'No copied other-environment VM');
 assert.match(compute,/user_data\s*=/);assert.match(compute,/prevent_destroy\s*=\s*true/);
}
const site=await zip.text(prefix+'ansible/site.yml');assert.ok(site);
assert.doesNotMatch(site,/join-linux-to-domain|ad-validation|join-windows/);
assert.match(await zip.text(prefix+'ansible/inventory/group_vars/linux.yml'),/StrictHostKeyChecking=yes/);
for(const name of zip.names.filter(n=>n.includes('/ansible/')&&n.includes('vault'))){
 assert.doesNotMatch(await zip.text(name),/vault_domain_(?:admin|password|user)/,'No AD credential requirement for cloud-IAM-only input');
}
assert.ok(zip.names.some(n=>n.startsWith(prefix+'images/')&&n.endsWith('.pkr.hcl')),'Legitimate commercial image build retained');
assert.ok(zip.names.includes(prefix+'ci/scripts/ansible.sh'));
assert.ok(!zip.names.some(n=>/\/(?:discovery|coupling)\/.*\.(?:sh|ps1)$/.test(n)));
assert.ok(!zip.names.some(n=>/migration\/execute\/(?:paths|waves|source)\/.*\.(?:sh|ps1)$/.test(n)));
assert.equal(parseCsv(await zip.text(prefix+'governance/cmdb/retire.csv')).rows.length,0);
const backupRoots=new Set();
for(const name of zip.names.filter(n=>n.endsWith('.tf'))){
 for(const b of topLevelBlocks(await zip.text(name)))if(b.kind==='resource'&&['aws_backup_vault','aws_backup_plan'].includes(b.labels[0]))backupRoots.add(name.slice(prefix.length,name.lastIndexOf('/')));
}
assert.deepEqual([...backupRoots],['terraform/aws']);
assert.match(await zip.text(prefix+'terraform/aws/outputs.tf'),/output "landing_zone"\s*\{/);
const readme=await zip.text(prefix+'ansible/README.md');
assert.match(readme,/platform_aws:&env_dev/);assert.match(readme,/platform_aws:&env_prod/);
assert.doesNotMatch(readme,/--limit wave_1|post-migration/);
const proof={status:'PASS',actualDownloadedArchive:true,project:report.project,projectSha256:sha,plannedVms:2,actualTargets:2,noCrossEnvironmentDuplication:true,exactItemAndEnvironmentIdentity:true,sourceRetirementRows:0,sharedBackupOwners:[...backupRoots],cloudIamOnlyNoAdJoinOrCredentials:true,strictKnownHostVerification:true,legitimateGuestBootstrapAndImageToolsRetained:true,explicitGuestEnvironmentCommands:true,liveAwsCalls:0,guestCommandsExecuted:false};
writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',projectSha256:sha,plannedVms:2,actualTargets:2,cloudIamOnlyNoAdJoinOrCredentials:true}));
