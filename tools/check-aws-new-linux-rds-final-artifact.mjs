// Independent actual Reports archive verification for the finite VM/RDS composition.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
import {parseVms} from '../src/terraform/blueprints/migration/common.ts';
import {parseCsv} from '../src/core/csv.ts';
import {readYaml} from '../src/core/yaml-read.ts';
const dir=process.argv[2];assert.ok(dir);const report=JSON.parse(readFileSync(dir+'/report.json','utf8')),bytes=readFileSync(report.project),sha=createHash('sha256').update(bytes).digest('hex');assert.equal(sha,report.projectSha256);
const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);const prefix=pn.slice(0,-'plan/plan.json'.length),text=n=>zip.text(prefix+n),json=async n=>JSON.parse(await text(n));
const plan=await json('plan/plan.json'),manifest=await json('migration/execute/manifest/items.json'),scope=await json('migration/execute/manifest/deployment-scope.json');
assert.deepEqual((await json('reports/generated-code-index.json')).findings.filter(f=>f.severity==='error'),[]);assert.equal(plan.workloads.length,4);assert.equal(plan.databases.length,1);assert.equal(manifest.items.length,5);assert.equal(scope.targets.length,4);assert.equal(scope.sourceMigration,false);assert.equal(scope.guestAutomation,'linux-vm-only');
assert.equal(new Set(scope.targets.map(t=>t.workload)).size,4);
for(const item of manifest.items){assert.equal(item.path,'deploy');assert.equal(item.script,undefined);assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});}
for(const env of ['dev','prod']){
 const expected=plan.workloads.filter(w=>w.env===env),targets=scope.targets.filter(t=>t.env===env);assert.equal(expected.length,2);assert.deepEqual(targets.map(t=>t.workload).sort(),expected.map(w=>w.id).sort());
 const root='apps/aws/'+env,saved=await json(root+'/archtoolkit-terraform-settings.json'),errors=[],rows=saved.stack.filter(i=>i.blueprintId==='aws_mig_compute').flatMap(i=>parseVms(i.values.vms,'gp3',errors,plan.id,true));assert.deepEqual(errors.filter(f=>f.severity==='error'),[]);assert.deepEqual(rows.map(r=>r.resourceKey).sort(),expected.map(w=>w.id).sort());
 const source=(await Promise.all(zip.names.filter(n=>n.startsWith(prefix+root+'/')&&n.endsWith('.tf')).map(n=>zip.text(n)))).join('\n'),blocks=topLevelBlocks(source),dbs=blocks.filter(b=>b.kind==='resource'&&b.labels[0]==='aws_db_instance');assert.equal(dbs.length,1);assert.match(dbs[0].text,/engine\s*=\s*"postgres"/);assert.match(dbs[0].text,/manage_master_user_password\s*=\s*true/);assert.match(dbs[0].text,/publicly_accessible\s*=\s*false/);assert.match(dbs[0].text,/storage_encrypted\s*=\s*true/);
 for(const w of expected){const t=targets.find(t=>t.workload===w.id),item=manifest.items.find(i=>i.id===w.id);assert.equal(t.terraformDir,root);assert.equal(item.target.terraformResource,t.terraformResource);assert.ok(source.includes('atk_item = '+JSON.stringify(w.id)));assert.equal(t.guestLimit,'platform_aws:&env_'+env);}
 for(const other of plan.workloads.filter(w=>w.env!==env))assert.ok(!source.includes('atk_item = '+JSON.stringify(other.id)));
 const dbEnv=scope.databaseEnvironments.find(e=>e.env===env);assert.ok(dbEnv);assert.equal(dbEnv.databases.length,1);assert.equal(dbEnv.databases[0].id,plan.databases[0].id);assert.equal(dbEnv.databases[0].terraformResource,'aws_db_instance.'+dbs[0].labels[1]);
}
assert.ok(!zip.names.some(n=>/\/(?:discovery|coupling)\/.*\.(?:sh|ps1)$/.test(n)||/migration\/execute\/(?:paths|source|waves)\/.*\.(?:sh|ps1)$/.test(n)));
assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
const site=await text('ansible/site.yml');assert.doesNotMatch(site,/role:\s*linux_ad_join/);assert.match(await text('ansible/inventory/group_vars/linux.yml'),/StrictHostKeyChecking=yes/);
for(const name of zip.names.filter(n=>n.includes('/ansible/')&&n.includes('vault')))assert.doesNotMatch(await zip.text(name),/vault_domain_(?:admin|password|user)/);
const instructions=await text('ansible/README.md');for(const env of ['dev','prod'])assert.ok(instructions.includes('platform_aws:&env_'+env));assert.doesNotMatch(instructions,/--limit wave_1|post-migration/);
assert.ok(zip.names.some(n=>n.startsWith(prefix+'images/')&&n.endsWith('.pkr.hcl')));assert.ok(zip.names.includes(prefix+'ci/scripts/ansible.sh'));
const backupOwners=new Set();for(const n of zip.names.filter(n=>n.endsWith('.tf')))for(const b of topLevelBlocks(await zip.text(n)))if(b.kind==='resource'&&['aws_backup_vault','aws_backup_plan'].includes(b.labels[0]))backupOwners.add(n.slice(prefix.length,n.lastIndexOf('/')));assert.deepEqual([...backupOwners],['terraform/aws']);
const jobs=readYaml(await text('.github/workflows/infra.yml')).documents[0].jobs,applies=Object.entries(jobs).filter(([n])=>n.startsWith('apply-')),matrix=j=>j.strategy?.matrix?.include??[],foundation=applies.find(([,j])=>matrix(j).some(s=>s.dir==='terraform/aws'));assert.ok(foundation);
function depends(name,target,seen=new Set()){if(seen.has(name))return false;seen.add(name);const n=jobs[name]?.needs,parents=typeof n==='string'?[n]:Array.isArray(n)?n:[];return parents.includes(target)||parents.some(p=>depends(p,target,seen));}
for(const env of ['dev','prod']){const app=applies.find(([,j])=>matrix(j).some(s=>s.dir==='apps/aws/'+env));assert.ok(app);assert.ok(depends(app[0],foundation[0]));}
const proof={status:'PASS',actualDownloadedArchive:true,project:report.project,projectSha256:sha,plannedLinuxVms:4,logicalDatabases:1,unionManifestItems:5,actualVmTargets:4,actualRdsResources:2,noClonesOrFakeSources:true,guestOnlyLinuxVmRows:true,cloudIamOnlyNoAd:true,backupOwners:[...backupOwners],foundationBeforeApplications:true,liveAwsCalls:0};writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
