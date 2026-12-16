// Independent checks of the actual Reports MySQL download, not fixture state.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
import {parseCsv} from '../src/core/csv.ts';
import {readYaml} from '../src/core/yaml-read.ts';
const dir=process.argv[2];assert.ok(dir);
const report=JSON.parse(readFileSync(dir+'/report.json','utf8'));
const project=report.project??report.actualExport,bytes=readFileSync(project),sha=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha,report.projectSha256??report.actualExportSha256);
const zip=openZip(bytes),indexName=zip.names.find(n=>n.endsWith('/reports/generated-code-index.json'));assert.ok(indexName);
const prefix=indexName.slice(0,-'reports/generated-code-index.json'.length),text=n=>zip.text(prefix+n),json=async n=>JSON.parse(await text(n));
assert.deepEqual((await json('reports/generated-code-index.json')).findings.filter(f=>f.severity==='error'),[]);
const plan=await json('plan/plan.json'),manifest=await json('migration/execute/manifest/items.json'),scope=await json('migration/execute/manifest/deployment-scope.json');
assert.equal(plan.databases.length,1);assert.equal(plan.workloads.length,0);assert.equal(plan.databases[0].engine,'mysql');assert.equal(plan.databases[0].version,'mysql-8.4');
assert.equal(manifest.items.length,1);const item=manifest.items[0];assert.equal(item.path,'deploy');assert.equal(item.engine,'mysql');assert.equal(item.id,plan.databases[0].id);
assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});
assert.deepEqual(scope.environments.map(e=>e.env).sort(),['dev','prod']);
for(const env of scope.environments){assert.equal(env.databases.length,1);assert.equal(env.databases[0].id,item.id);}
const backupOwners=new Set(),rds=[];
for(const name of zip.names.filter(n=>n.endsWith('.tf'))){const source=await zip.text(name),root=name.slice(prefix.length,name.lastIndexOf('/'));
 for(const block of topLevelBlocks(source)){if(block.kind!=='resource')continue;
  if(['aws_backup_vault','aws_backup_plan'].includes(block.labels[0]))backupOwners.add(root);
  if(block.labels[0]==='aws_db_instance'){rds.push({root,label:block.labels[1]});for(const re of [/engine\s*=\s*"mysql"/,/engine_version\s*=\s*"8.4"/,/manage_master_user_password\s*=\s*true/,/storage_encrypted\s*=\s*true/,/publicly_accessible\s*=\s*false/])assert.match(block.text,re);assert.doesNotMatch(block.text,/\bpassword\s*=/);}
 }
}
assert.equal(rds.length,2);assert.deepEqual(rds.map(r=>r.root).sort(),['apps/aws/dev','apps/aws/prod']);assert.equal(new Set(rds.map(r=>r.label)).size,2);
for(const root of ['apps/aws/dev','apps/aws/prod']){
 const source=(await Promise.all(zip.names.filter(n=>n.startsWith(prefix+root+'/')&&n.endsWith('.tf')).map(n=>zip.text(n)))).join('\n');
 assert.match(source,/name\s*=\s*"require_secure_transport"/);assert.match(source,/value\s*=\s*"ON"/);
 assert.match(source,/parameter_group_name\s*=\s*aws_db_parameter_group\./);
}
assert.deepEqual([...backupOwners],['terraform/aws']);assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
assert.ok(!zip.names.some(n=>n.startsWith(prefix+'images/')||/\/(?:discovery|coupling|ansible)\/.*\.(?:sh|ps1|py|ya?ml)$/.test(n)||/migration\/execute\/(?:paths|source|waves)\/.*\.(?:sh|ps1)$/.test(n)));
const guide=await text('AWS-NEW-MYSQL.md');assert.match(guide,/VERIFY_IDENTITY/);assert.match(guide,/require_secure_transport/);assert.match(guide,/mysql-ssl-connections\.require-ssl\.html/);assert.doesNotMatch(guide,/PostgreSQL|pg_dump|MySQL 8\.4\.Concepts/);
const jobs=readYaml(await text('.github/workflows/infra.yml')).documents[0].jobs,matrix=j=>j.strategy?.matrix?.include??[],applies=Object.entries(jobs).filter(([n])=>n.startsWith('apply-'));
const foundation=applies.find(([,j])=>matrix(j).some(s=>s.dir==='terraform/aws'));assert.ok(foundation);
function depends(name,target,seen=new Set()){if(seen.has(name))return false;seen.add(name);const n=jobs[name]?.needs,parents=typeof n==='string'?[n]:Array.isArray(n)?n:[];return parents.includes(target)||parents.some(p=>depends(p,target,seen));}
for(const env of ['dev','prod']){const app=applies.find(([,j])=>matrix(j).some(s=>s.dir==='apps/aws/'+env));assert.ok(app);assert.ok(depends(app[0],foundation[0]));assert.ok(!depends(foundation[0],app[0]));}
assert.match(await text('terraform/aws/outputs.tf'),/output "landing_zone"\s*\{/);
assert.match(await text('terraform/aws/01-landing-zone.tf'),/account_id\s*=\s*data\.aws_caller_identity\.current\.account_id/);
const proof={status:'PASS',actualDownloadedArchive:true,project,projectSha256:sha,logicalDatabases:1,actualRds:rds,backupOwners:[...backupOwners],noFakeSourceOrGuest:true,foundationBeforeApplications:true,engineSpecificGuide:true,liveAwsCalls:0};
writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
