/** Independent real Reports export inspection; no AWS calls or message operations. */
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openZip} from '../src/core/zip.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
import {planModel} from '../src/ui/multicloud/plan-model.ts';
import {wavePlanFor} from '../src/ui/multicloud/wave-model.ts';
import {assembleMigrationProject} from '../src/ui/multicloud/project.ts';
import {parseCsv} from '../src/core/csv.ts';

const directory=process.argv[2];assert.ok(directory);
const report=JSON.parse(await readFile(path.join(directory,'report.json'),'utf8'));
const bytes=await readFile(report.project),sha=v=>createHash('sha256').update(v).digest('hex');
assert.equal(sha(bytes),report.projectSha256);
const zip=openZip(bytes),planName=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(planName);
const prefix=planName.slice(0,-'plan/plan.json'.length),text=p=>zip.text(prefix+p),json=async p=>JSON.parse(await text(p));
const plan=await json('plan/plan.json'),index=await json('reports/generated-code-index.json'),model=planModel(plan);
const generated=assembleMigrationProject({plan,decision:model.decision,design:model.design,waves:wavePlanFor(plan,model.decision)},{parts:index.parts.map(p=>p.part)});
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);
const current=new Map(Object.entries(generated.files).map(([p,v])=>[p.slice(generated.root.length+1),v]));
assert.deepEqual(zip.names.map(n=>n.slice(prefix.length)).sort(),[...current.keys()].sort());
const files=[];for(const [p,value] of current){assert.equal(await text(p),value,p);files.push({path:p,sha256:sha(value)});}
const scope=await json('migration/execute/manifest/deployment-scope.json'),manifest=await json('migration/execute/manifest/items.json');
assert.equal(scope.targets.length,2);assert.equal(scope.sourceMigration,false);assert.equal(scope.guestAutomation,false);
assert.equal(manifest.items.length,1);assert.equal(manifest.items[0].target.deploymentService,'aws-mq');
assert.equal(manifest.items[0].path,'deploy');assert.equal(manifest.items[0].source.platform,'other');assert.ok(!manifest.items[0].script);
assert.ok(!zip.names.some(n=>/images\/|packer|collect-|pending\.sh|ansible\/site.yml|migration\/execute\/(?:paths|source|waves)\//.test(n)));
const actualTargets=[],brokerNames=new Set();
for(const env of ['dev','prod']){
 const targets=scope.targets.filter(t=>t.env===env);assert.equal(targets.length,1);const target=targets[0];
 assert.equal(target.kind,'mq-broker');assert.equal(target.terraformDir,'apps/aws/'+env);
 const tf=(await Promise.all(zip.names.filter(n=>n.startsWith(prefix+target.terraformDir+'/')&&n.endsWith('.tf')).map(n=>zip.text(n)))).join('\n');
 const blocks=topLevelBlocks(tf),brokers=blocks.filter(b=>b.kind==='resource'&&b.labels[0]==='aws_mq_broker');assert.equal(brokers.length,1);
 const broker=brokers[0];assert.equal(broker.labels.join('.'),target.terraformResource);
 assert.match(broker.text,/engine_type\s*=\s*"RabbitMQ"/);assert.match(broker.text,/engine_version\s*=\s*"3.13"/);
 assert.match(broker.text,/host_instance_type\s*=\s*"mq.m7g.large"/);assert.match(broker.text,/deployment_mode\s*=\s*"SINGLE_INSTANCE"/);
 assert.match(broker.text,/publicly_accessible\s*=\s*false/);assert.match(broker.text,new RegExp('atk_env\\s*=\\s*"'+env+'"'));
 assert.ok(broker.text.includes(JSON.stringify(target.component)));
 const name=/\bbroker_name\s*=\s*([^\n]+)/.exec(broker.text)?.[1];assert.ok(name&&!brokerNames.has(name));brokerNames.add(name);
 const passwords=blocks.filter(b=>b.kind==='variable'&&b.labels[0].endsWith('_mq_admin_password'));assert.equal(passwords.length,1);
 assert.match(passwords[0].text,/sensitive\s*=\s*true/);assert.doesNotMatch(passwords[0].text,/\bdefault\s*=/);
 assert.equal(target.actualSpecification.queuesCreated,false);assert.equal(target.actualSpecification.applicationUsersCreated,false);
 assert.equal(target.actualSpecification.readinessVerified,false);assert.equal(target.actualSpecification.clientConnectivityVerified,false);
 assert.equal(target.actualSpecification.dedicatedClientIngressGenerated,false);
 assert.ok(!blocks.some(b=>b.kind==='resource'&&['aws_instance','aws_lambda_event_source_mapping'].includes(b.labels[0])));
 actualTargets.push({...target,actualResourceSha256:sha(broker.text)});
}
assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
assert.match(await text('AWS-NEW-MESSAGING.md'),/5671/);assert.match(await text('AWS-NEW-MESSAGING.md'),/not.*create.*queue|does not create.*queue/i);
const result={status:'PASS',actualProject:report.project,projectSha256:report.projectSha256,currentSourceAllFilesExact:true,files,actualServiceTargets:actualTargets,twoDistinctEnvironmentBrokers:true,ownerPasswordRequiredNoDefault:true,noGuestSourceImageOrPendingRunners:true,sourceRetirementRows:0,clientConnectivityVerified:false,queueOrApplicationSetupVerified:false,liveAwsCalls:0};
await writeFile(path.join(directory,'independent-artifact.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS actual Messaging '+files.length+' files/two private brokers; client and queue setup unverified.');
