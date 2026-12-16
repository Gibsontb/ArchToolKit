/** Independent check of the actual source-free PostgreSQL project download. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {parseCsv} from '../src/core/csv.ts';
import {readYaml} from '../src/core/yaml-read.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
const dir=process.argv[2];assert.ok(dir,'Pass the actual Reports evidence directory');
const report=JSON.parse(readFileSync(dir+'/report.json','utf8'));
const bytes=readFileSync(report.project),sha=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha,report.projectSha256);
const zip=openZip(new Uint8Array(bytes));
const indexName=zip.names.find(n=>n.endsWith('/reports/generated-code-index.json'));assert.ok(indexName);
const prefix=indexName.slice(0,-'reports/generated-code-index.json'.length);
const json=async n=>JSON.parse(await zip.text(prefix+n));
const index=await json('reports/generated-code-index.json');
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);
const manifest=await json('migration/execute/manifest/items.json'),scope=await json('migration/execute/manifest/deployment-scope.json');
assert.equal(manifest.items.length,1);
const item=manifest.items[0];assert.equal(item.kind,'database');assert.equal(item.path,'deploy');
assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});
assert.deepEqual(scope.environments.map(e=>e.env).sort(),['dev','prod']);
for(const env of scope.environments){assert.equal(env.databases.length,1);assert.equal(env.databases[0].id,item.id);}
assert.ok(!zip.names.some(n=>n.startsWith(prefix+'images/')||n.endsWith('/ci/scripts/packer.sh')));
assert.ok(!zip.names.some(n=>/\/(?:discovery|coupling)\/.*\.(?:sh|ps1)$/.test(n)));
assert.ok(!zip.names.some(n=>/\/ansible\/.*\.(?:ya?ml|sh|py|ps1)$/.test(n)));
assert.ok(!zip.names.some(n=>/migration\/execute\/(?:paths|source|waves)\/.*\.(?:sh|ps1)$/.test(n)));
assert.equal(parseCsv(await zip.text(prefix+'governance/cmdb/retire.csv')).rows.length,0);
const backupRoots=new Set(),databaseLabels=[];
for(const name of zip.names.filter(n=>n.endsWith('.tf'))){
 const text=await zip.text(name),root=name.slice(prefix.length,name.lastIndexOf('/'));
 for(const block of topLevelBlocks(text)){
  if(block.kind!=='resource')continue;
  if(['aws_backup_vault','aws_backup_plan'].includes(block.labels[0]))backupRoots.add(root);
  if(block.labels[0]==='aws_db_instance'){
   assert.ok(['apps/aws/dev','apps/aws/prod'].includes(root));
   databaseLabels.push(block.labels[1]);
   assert.match(block.text,/manage_master_user_password\s*=\s*true/);
   assert.match(block.text,/publicly_accessible\s*=\s*false/);
   assert.match(block.text,/storage_encrypted\s*=\s*true/);
   assert.doesNotMatch(block.text,/\bpassword\s*=/);
  }
 }
}
assert.deepEqual([...backupRoots],['terraform/aws'],'Foundation alone owns shared backup vaults/plans');
assert.equal(databaseLabels.length,2);assert.equal(new Set(databaseLabels).size,2);
const workflow=readYaml(await zip.text(prefix+'.github/workflows/infra.yml')).documents[0];
const jobs=workflow.jobs;
const matrix=j=>j.strategy?.matrix?.include??[];
const applies=Object.entries(jobs).filter(([name])=>name.startsWith('apply-'));
const foundation=applies.find(([,job])=>matrix(job).some(s=>s.dir==='terraform/aws'));assert.ok(foundation,'Foundation apply phase required');
assert.ok(matrix(foundation[1]).every(s=>s.dir.startsWith('terraform/')));
function dependsOn(name,target,seen=new Set()){
 if(seen.has(name))return false;seen.add(name);
 const needs=jobs[name]?.needs,parents=typeof needs==='string'?[needs]:Array.isArray(needs)?needs:[];
 return parents.includes(target)||parents.some(p=>dependsOn(p,target,seen));
}
for(const env of ['dev','prod']){
 const app=applies.find(([,job])=>matrix(job).some(s=>s.dir==='apps/aws/'+env));assert.ok(app,env);
 assert.ok(dependsOn(app[0],foundation[0]),env+' must follow Foundation');
 assert.ok(!dependsOn(foundation[0],app[0]),'No inverted Foundation dependency');
}
const foundationText=await zip.text(prefix+'terraform/aws/01-landing-zone.tf');
assert.match(foundationText,/account_id\s*=\s*data\.aws_caller_identity\.current\.account_id/);
assert.match(await zip.text(prefix+'terraform/aws/outputs.tf'),/output "landing_zone"\s*\{/,'Actual exported name must match the CI and manual handoff command');
const instructions=await zip.text(prefix+'AWS-NEW-POSTGRESQL.md');assert.ok(instructions);
const proof={status:'PASS',actualDownloadedArchive:true,project:report.project,projectSha256:sha,logicalDatabases:1,environments:['dev','prod'],distinctRdsResources:databaseLabels,sourceRetirementRows:0,sharedBackupOwners:[...backupRoots],foundationApplyJob:foundation[0],foundationBeforeApplicationStages:true,actualFoundationAccountOutput:true,noGuestImageSourceMigrationRunners:true,liveAwsCalls:0,executedWorkflows:false};
writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({status:'PASS',projectSha256:sha,sharedBackupOwners:[...backupRoots],foundationBeforeApplicationStages:true}));
