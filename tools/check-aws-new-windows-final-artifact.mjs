// Root independent inspection of the downloaded Windows infrastructure project.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {parseCsv} from '../src/core/csv.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
import {readYaml} from '../src/core/yaml-read.ts';
const dir=process.argv[2];assert.ok(dir);
const report=JSON.parse(readFileSync(dir+'/report.json','utf8')),bytes=readFileSync(report.project),sha=createHash('sha256').update(bytes).digest('hex');assert.equal(sha,report.projectSha256);
const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);
const prefix=pn.slice(0,-'plan/plan.json'.length),text=n=>zip.text(prefix+n),json=async n=>JSON.parse(await text(n));
const plan=await json('plan/plan.json'),index=await json('reports/generated-code-index.json'),manifest=await json('migration/execute/manifest/items.json'),scope=await json('migration/execute/manifest/deployment-scope.json');
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);assert.equal(plan.workloads.length,2);assert.equal(manifest.items.length,2);assert.equal(scope.targets.length,2);assert.equal(scope.guestAutomation,false);assert.equal(scope.sourceMigration,false);
assert.deepEqual(scope.targets.map(t=>t.env).sort(),['dev','prod']);
for(const w of plan.workloads){
 assert.equal(w.os,'win-2022');assert.equal(w.licence,'li');
 const item=manifest.items.find(i=>i.id===w.id),target=scope.targets.find(t=>t.workload===w.id);assert.ok(item&&target);
 assert.equal(item.path,'deploy');assert.equal(item.script,undefined);assert.equal(target.env,w.env);assert.equal(target.terraformDir,'apps/aws/'+w.env);assert.equal(target.guestAutomation,false);assert.equal(target.ssmReadinessVerified,false);
 assert.deepEqual(item.source,{platform:'other',description:'Not applicable: new service, no discovered source'});assert.equal(item.target.terraformDir,target.terraformDir);assert.equal(item.target.terraformResource,target.terraformResource);
 const source=await text(target.terraformDir+'/01-compute.tf');assert.equal([...source.matchAll(/\batk_item\s*=/g)].length,1);assert.ok(source.includes('atk_item = '+JSON.stringify(w.id)));assert.ok(source.includes('atk_env = '+JSON.stringify(w.env)));
 assert.doesNotMatch(source,/\buser_data(?:_base64)?\s*=|\bkey_name\s*=|mig_bootstrap_windows|mig_bootstrap_linux|New-SelfSignedCertificate|variable "ssh_public_key"/);
 assert.match(source,/Windows_Server-2022-English-Full-Base/);assert.match(source,/commercial_windows_creation/);assert.match(source,/iam_instance_profile\s*=\s*var\.landing_zone\.instance_profile/);
 const saved=await json(target.terraformDir+'/archtoolkit-terraform-settings.json'),compute=saved.stack.find(i=>i.blueprintId==='commercial-windows-2022-infrastructure:aws_mig_compute');assert.ok(compute);assert.equal(compute.values.commercial_windows_2022_infrastructure_only,'true');
}
assert.ok(!zip.names.some(n=>n.startsWith(prefix+'images/')||/\/(?:discovery|coupling|ansible)\/.*\.(?:sh|ps1|py|ya?ml)$/.test(n)||/migration\/execute\/(?:paths|source|waves)\/.*\.(?:sh|ps1)$/.test(n)||n.endsWith('/ci/scripts/packer.sh')||n.endsWith('/ci/scripts/ansible.sh')));
assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
const backupOwners=new Set();for(const n of zip.names.filter(n=>n.endsWith('.tf')))for(const b of topLevelBlocks(await zip.text(n)))if(b.kind==='resource'&&['aws_backup_vault','aws_backup_plan'].includes(b.labels[0]))backupOwners.add(n.slice(prefix.length,n.lastIndexOf('/')));assert.deepEqual([...backupOwners],['terraform/aws']);
assert.match(await text('terraform/aws/01-landing-zone.tf'),/AmazonSSMManagedInstanceCore/);
const jobs=readYaml(await text('.github/workflows/infra.yml')).documents[0].jobs,entries=Object.entries(jobs).filter(([n])=>n.startsWith('apply-')),matrix=j=>j.strategy?.matrix?.include??[],foundation=entries.find(([,j])=>matrix(j).some(s=>s.dir==='terraform/aws'));assert.ok(foundation);
function depends(name,target,seen=new Set()){if(seen.has(name))return false;seen.add(name);const needs=jobs[name]?.needs,p=typeof needs==='string'?[needs]:Array.isArray(needs)?needs:[];return p.includes(target)||p.some(n=>depends(n,target,seen));}
for(const env of ['dev','prod']){const app=entries.find(([,j])=>matrix(j).some(s=>s.dir==='apps/aws/'+env));assert.ok(app);assert.ok(depends(app[0],foundation[0]));}
const guide=await text('AWS-NEW-WINDOWS-INFRASTRUCTURE.md');assert.match(guide,/GetPasswordData/);assert.match(guide,/Session Manager/);assert.match(guide,/not.*provided login path/);
const proof={status:'PASS',actualDownloadedArchive:true,project:report.project,projectSha256:sha,plannedWindowsItems:2,actualEnvironmentTargets:2,noSourceRetirement:true,noGuestBootstrapImageOrPasswordPath:true,durableProfile:true,backupOwners:[...backupOwners],foundationBeforeApplications:true,liveAwsCalls:0};writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
