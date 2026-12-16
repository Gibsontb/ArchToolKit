/** Batched source-generation regression using retained real UI exports, not new UI/live proofs. */
import{readFile,writeFile,mkdtemp}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{openZip}from'../src/core/zip.ts';import{planModel}from'../src/ui/multicloud/plan-model.ts';import{wavePlanFor}from'../src/ui/multicloud/wave-model.ts';import{assembleMigrationProject}from'../src/ui/multicloud/project.ts';import{topLevelBlocks}from'../src/terraform/stack.ts';import{WORK_TMP}from'./work.mjs';
const cases=[
 ['linux','aws-new-linux-final-report-jfOKGd',2,true],
 ['windows','aws-new-windows-ui-ERKdyJ',2,false],
 ['postgres','aws-new-postgres-canonical-report-EUoTvV',2,false],
 ['mysql','aws-new-mysql-final-report-4XRKnK',2,false],
 ['linux-rds','aws-new-linux-rds-final-ui-wP3LZD',6,true],
 ['eks','aws-managed-container-working-report-83fPMM',6,false],
 ['web','aws-default-webapp-working-report-oJSFPA',6,false],
 ['event','aws-default-event-working-report-fLUJZS',6,false],
 ['api','aws-default-api-working-report-83ELXA',6,false],
 ['batch','aws-default-batch-working-report-npFsAf',8,false],
 ['messaging','aws-default-messaging-working-report-LaPEYo',2,false],
 ['static','aws-default-static-working-report-SP722O',4,false],
];
if(process.argv[2])cases.push(['file-share',process.argv[2],2,false]);
const out=await mkdtemp(path.join(WORK_TMP,'aws-core-project-integration-')),results=[];
const sha=v=>createHash('sha256').update(v).digest('hex');
for(const[name,directory,count,guestExpected]of cases){
 const dir=path.isAbsolute(directory)?directory:path.join(WORK_TMP,directory),r=JSON.parse(await readFile(path.join(dir,'report.json'),'utf8')),bytes=await readFile(r.project);assert.equal(sha(bytes),r.projectSha256);
 const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);const prefix=pn.slice(0,-'plan/plan.json'.length),plan=JSON.parse(await zip.text(pn)),before=JSON.stringify(plan),index=JSON.parse(await zip.text(prefix+'reports/generated-code-index.json'));
 const model=planModel(plan),current=assembleMigrationProject({plan,decision:model.decision,design:model.design,waves:wavePlanFor(plan,model.decision)},{parts:index.parts.map(p=>p.part)});
 assert.equal(JSON.stringify(plan),before,name+' original choices must not be mutated');
 assert.deepEqual(current.findings.filter(f=>f.severity==='error'),[],name+' source generation');
 const files=new Map(Object.entries(current.files).map(([p,v])=>[p.slice(current.root.length+1),v]));
 const scope=JSON.parse(files.get('migration/execute/manifest/deployment-scope.json'));const targets=[...(scope.targets??[]),...(scope.databaseEnvironments??scope.environments??[]).flatMap(e=>(e.databases??[]).map(d=>({...d,terraformDir:e.dir,env:e.env})))];assert.equal(targets.length,count,name+' exact actual target count');
 const pairs=new Set();for(const t of targets){const key=t.terraformDir+'|'+t.terraformResource;assert.equal(pairs.has(key),false,name+' duplicate actual resource target');pairs.add(key);const blocks=[...files].filter(([p])=>p.startsWith(t.terraformDir+'/')&&p.endsWith('.tf')).flatMap(([,text])=>topLevelBlocks(text));assert.equal(blocks.filter(b=>b.kind==='resource'&&b.labels.join('.')===t.terraformResource.split('[')[0]).length,1,name+' actual resource binding');}
 assert.ok(![...files.keys()].some(p=>/pending\.sh|collect-|migration\/execute\/(?:paths|source|waves)\/.*\.(?:sh|ps1)$/.test(p)),name+' no accidental source-migration scaffold');
 if(!guestExpected)assert.ok(!files.has('ansible/site.yml'),name+' no invented guest automation');
 results.push({name,retainedRealUiReport:path.join(dir,'report.json'),priorArchiveSha256:r.projectSha256,currentGenerationFiles:files.size,actualTargets:count,allActualTargetBindingsFound:true,originalChoicesUnchanged:true,errors:0});
}
await writeFile(path.join(out,'report.json'),JSON.stringify({status:'PASS',kind:'SOURCE_GENERATION_REGRESSION_NOT_NEW_NORMAL_UI_OR_PROVIDER_ACCEPTANCE',cases:results,normalUiRepeated:false,providerRepeated:false,liveAwsCalls:0},null,2)+'\n');console.log('PASS '+results.length+' retained real UI plans/source generation/resource bindings. '+out);
