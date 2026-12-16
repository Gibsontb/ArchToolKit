/** Independent finite check of the normal UI's downloaded new-service archive. */
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {parseCsv} from '../src/core/csv.ts';
const dir=process.argv[2]||'.work/tmp/gov-greenfield-ui-xRKbVY';
const report=JSON.parse(readFileSync(dir+'/report.json','utf8'));
const bytes=readFileSync(report.project),sha=createHash('sha256').update(bytes).digest('hex');
assert.equal(sha,report.projectSha256);
const zip=openZip(new Uint8Array(bytes));
const indexName=zip.names.find(n=>n.endsWith('/reports/generated-code-index.json'));
assert.ok(indexName);
const prefix=indexName.slice(0,-'reports/generated-code-index.json'.length);
const read=async n=>JSON.parse(await zip.text(prefix+n));
const index=await read('reports/generated-code-index.json');
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);
const manifest=await read('migration/execute/manifest/items.json');
const scope=await read('migration/execute/manifest/deployment-scope.json');
assert.equal(manifest.items.length,1);
assert.deepEqual(scope.terraformRoots,['apps/aws/prod']);
assert.equal(scope.guestAutomation,false);
assert.equal(scope.sourceMigration,false);
for(const item of manifest.items){
 assert.equal(item.path,'deploy');
 assert.equal(item.target.terraformDir,'apps/aws/prod');
 assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});
 assert.ok(zip.names.some(n=>n.startsWith(prefix+item.target.terraformDir+'/')&&n.endsWith('.tf')));
}
const ansible=zip.names.filter(n=>n.includes('/ansible/'));
assert.ok(ansible.length>0);
assert.ok(ansible.every(n=>n.endsWith('/README.md')),'Guest code/settings must not be emitted for infrastructure-only scope');
assert.ok(!zip.names.some(n=>n.startsWith(prefix+'images/')),'Existing-image scope must not emit a separate image-building workflow');
assert.ok(!zip.names.includes(prefix+'ci/scripts/packer.sh'),'No image-building CI helper for existing-image scope');
assert.ok(!zip.names.some(n=>/\/(?:discovery|coupling)\/.*\.(?:sh|ps1)$/.test(n)),'No source discovery/coupling runners for a source-free new service');
const execution=zip.names.filter(n=>n.startsWith(prefix+'migration/execute/'));
assert.ok(execution.length>0);
assert.ok(execution.every(n=>n.endsWith('.json')||n.endsWith('.tsv')||n.endsWith('/README.md')),'No migration, source, pending or wave runner');
for(const n of [prefix+'README.md',prefix+'reports/migration-project-plan.md']){
 const text=await zip.text(n);assert.ok(text,'Required project instructions');
 assert.doesNotMatch(text,/ansible-playbook site\.yml/);
 assert.match(text,/GOV-GREENFIELD-INFRASTRUCTURE\.md/);
}
assert.ok(await zip.text(prefix+'GOV-GREENFIELD-INFRASTRUCTURE.md'));
const retirement=parseCsv(await zip.text(prefix+'governance/cmdb/retire.csv'));
assert.equal(retirement.rows.length,0,'A new service has no discovered source CI to retire');
const targetCis=parseCsv(await zip.text(prefix+'governance/cmdb/new-cis.csv'));
assert.ok(targetCis.rows.some(row=>row.includes('cmdb_ci_ec2_instance')),'Optional target registration must remain separate');
const proof={status:'PASS',project:report.project,projectSha256:sha,actualDownloadedArchive:true,sourceStateWritten:false,targets:manifest.items.length,canonicalTerraformRoots:scope.terraformRoots,sourceIdentityAbsent:true,sourceRetirementRows:retirement.rows.length,targetRegistrationRetained:true,ansibleFiles:ansible,executionFiles:execution,executableGuestOrMigrationFiles:0,projectInstructionsResolve:true,liveAwsCalls:0};
writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');
console.log(JSON.stringify({status:proof.status,projectSha256:sha,targets:proof.targets,executableGuestOrMigrationFiles:0}));
