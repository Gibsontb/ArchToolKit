/** Verify an actual report-only correction and reuse all previously checked Terraform bytes. */
import{readFile,writeFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{openZip}from'../src/core/zip.ts';import{planModel}from'../src/ui/multicloud/plan-model.ts';import{wavePlanFor}from'../src/ui/multicloud/wave-model.ts';import{assembleMigrationProject}from'../src/ui/multicloud/project.ts';
const[dir,priorDir,kind]=process.argv.slice(2);assert.ok(dir&&priorDir&&['api','messaging'].includes(kind));
const read=async p=>JSON.parse(await readFile(p,'utf8')),sha=v=>createHash('sha256').update(v).digest('hex');
async function archive(d){const report=await read(path.join(d,'report.json')),bytes=await readFile(report.project);assert.equal(sha(bytes),report.projectSha256);const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));return{report,zip,prefix:pn.slice(0,-'plan/plan.json'.length)};}
const current=await archive(dir),prior=await archive(priorDir),text=p=>current.zip.text(current.prefix+p);
const plan=JSON.parse(await text('plan/plan.json')),index=JSON.parse(await text('reports/generated-code-index.json')),m=planModel(plan),generated=assembleMigrationProject({plan,decision:m.decision,design:m.design,waves:wavePlanFor(plan,m.decision)},{parts:index.parts.map(p=>p.part)}),entries=new Map(Object.entries(generated.files).map(([p,v])=>[p.slice(generated.root.length+1),v]));
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);assert.deepEqual(current.zip.names.map(p=>p.slice(current.prefix.length)).sort(),[...entries.keys()].sort());
for(const[p,v]of entries)assert.equal(await text(p),v,p);
const tfNames=a=>a.zip.names.filter(p=>p.endsWith('.tf')).map(p=>p.slice(a.prefix.length)).sort();assert.deepEqual(tfNames(current),tfNames(prior));
const exactTf=[];for(const p of tfNames(current)){const v=await text(p);assert.equal(v,await prior.zip.text(prior.prefix+p),p);exactTf.push({path:p,sha256:sha(v)});}
const report=await text('reports/migration-project-plan.md'),scope=JSON.parse(await text('migration/execute/manifest/deployment-scope.json'));
const heading=kind==='api'?'### Actual API application infrastructure':'### Actual private Messaging infrastructure';assert.ok(report.includes(heading));assert.ok(!report.includes('### Servers\n'));
assert.equal(scope.targets.length,kind==='api'?6:2);for(const t of scope.targets)assert.ok(report.includes(t.terraformResource)&&report.includes(t.terraformDir));
const result={status:'PASS',actualProject:current.report.project,projectSha256:current.report.projectSha256,priorProjectSha256:prior.report.projectSha256,currentSourceAllFilesExact:entries.size,actualManagedTargetTable:true,noGenericPlanningServerTable:true,actualTargets:scope.targets.length,allTerraformPathsAndBytesExact:exactTf,providerRepeated:false,liveAwsCalls:0};
await writeFile(path.join(dir,'managed-target-report-delta.json'),JSON.stringify(result,null,2)+'\n');console.log('PASS '+kind+' actual managed-target report/'+entries.size+' source files/'+exactTf.length+' exact prior Terraform files.');
