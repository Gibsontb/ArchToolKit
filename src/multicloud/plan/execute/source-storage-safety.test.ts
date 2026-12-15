import {test} from 'node:test';import assert from 'node:assert/strict';
import {mgnBindingFixture} from '../../../testing/mgn-binding-fixture.ts';
import {workloadPlacement} from '../decide/disposition.ts';import {decidePlan} from '../decide/index.ts';
import {resolveMovePath,checkPathOverride} from './paths.ts';import {executionKit} from './kit.ts';
import {designPlan} from '../design/index.ts';import {wavePlanFor} from '../../../ui/multicloud/wave-model.ts';import {assembleMigrationProject} from '../../../ui/multicloud/project.ts';
import type {Plan,ComputeTarget,TargetDesign,WorkloadFacts} from '../types.ts';
const cases:WorkloadFacts[]=[{rdmGib:100},{sharedDisks:true},{readiness:[{id:'rdm-physical',severity:'blocker'}]},{readiness:[{id:'multi-writer',severity:'blocker'}]}];
test('explicit rehost intent cannot authorize replication for any positive RDM/shared source fact',async()=>{
 const f=await mgnBindingFixture();
 for(const facts of cases){const w={...f.context.plan.workloads[0]!,facts};const app={id:'app-shop',name:'shop',criticality:'tier2' as const,residency:'any' as const,latencyToOnPrem:'tolerant' as const,special:'none' as const,route:'rehost' as const};
 const p=workloadPlacement(w,app,f.context.plan.requirements,'2026-12-15');assert.equal(p.disposition,'rehost');assert.equal(p.explicit,true);assert.equal(p.method,'none');assert.ok(p.findings.some(x=>x.code==='plan.blocker.replicate'&&x.severity==='error'));
 const plan:Plan={...f.context.plan,apps:[app],workloads:[w],execution:{...f.context.plan.execution!,pathOverrides:{[w.id]:'aws-mgn'}}};
 // Deliberately retain the old replicate decision: the runtime cannot trust it.
 const r=resolveMovePath(w,plan,f.context.decision);assert.equal(r.path,undefined);assert.equal(r.refused?.path,'aws-mgn');assert.deepEqual(r.valid,[]);assert.equal(checkPathOverride(w,plan,f.context.decision,'aws-mgn').ok,false);
 }
});
test('standalone and combined project with explicit rehost never emit MGN or implicit empty EC2 for blocked sources',async()=>{
 const f=await mgnBindingFixture();const plan:Plan={...f.context.plan,requirements:{...f.context.plan.requirements,allowed:['aws']},apps:[{id:'app-shop',name:'shop',criticality:'tier2',residency:'any',latencyToOnPrem:'tolerant',special:'none',route:'rehost'}],workloads:f.context.plan.workloads.map((w,i)=>({...w,name:'source-'+i,pin:'aws' as const,facts:{rdmGib:100,sharedDisks:true}})),execution:{...f.context.plan.execution!,pathOverrides:Object.fromEntries(f.context.plan.workloads.map(w=>[w.id,'aws-mgn' as const]))}};
 const decision=decidePlan(plan);for(const w of plan.workloads){assert.equal(decision.items[w.id]!.disposition,'rehost');assert.equal(decision.items[w.id]!.method,'none');}
 const fresh=designPlan(plan,decision);assert.equal(fresh.platforms.flatMap(p=>p.compute).length,0);
 // Include a stale pre-fix grid on purpose; it must not turn method none into rebuild.
 const compute:ComputeTarget[]=plan.workloads.map(w=>({workload:w.id,size:'m5.large',vcpu:2,ramGib:8,image:{kind:'replicated',note:'stale legacy grid'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'replicate'}));
 const design:TargetDesign={...f.context.design,platforms:[{...f.context.design.platforms[0]!,compute}]},waves=wavePlanFor(plan,decision);
 for(const d of [decision,f.context.decision]){const kit=executionKit(plan,d,design,waves);assert.equal(kit.manifest.items.length,0);assert.ok(kit.findings.some(x=>x.code==='exec.path.source-storage-blocked'&&x.severity==='error'));assert.ok(!Object.keys(kit.files).some(x=>x.startsWith('paths/aws-mgn/')));
 const project=assembleMigrationProject({plan,decision:d,design,waves},{parts:['plan','app-stacks','execution','waves','reports'],environments:['prod']});
 const manifest=JSON.parse(project.files[project.root+'/migration/execute/manifest/items.json']!);assert.equal(manifest.items.length,0);assert.ok(project.findings.some(x=>x.code==='plan.tf.source-storage-blocked'));
 const tf=Object.entries(project.files).filter(([p])=>p.endsWith('.tf')).map(([,v])=>v).join('\n');assert.doesNotMatch(tf,/resource\s+"aws_instance"|aws_mgn_|atk_item\s*=/);assert.ok(!Object.keys(project.files).some(x=>x.includes('/paths/aws-mgn/')));
 }
});


test('explicit independently designed rebuild remains available without authorizing native MGN',async()=>{
 const f=await mgnBindingFixture(),w={...f.context.plan.workloads[0]!,facts:{rdmGib:100,sharedDisks:true},disposition:'replatform' as const};const plan:Plan={...f.context.plan,workloads:[w],execution:{...f.context.plan.execution!,pathOverrides:{}}};
 const p=workloadPlacement(w,undefined,plan.requirements,'2026-12-15');assert.equal(p.method,'rebuild');
 const previous=f.context.decision.items[w.id]!;const decision={...f.context.decision,items:{[w.id]:{...previous,disposition:'replatform' as const,method:'rebuild' as const}}};
 assert.equal(resolveMovePath(w,plan,decision).path,'rebuild');assert.equal(checkPathOverride(w,plan,decision,'aws-mgn').ok,false);
 const target:ComputeTarget={workload:w.id,size:'m5.large',vcpu:2,ramGib:8,image:{kind:'aws-ami-filter',owner:'099720109477',namePattern:'ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'rebuild'};
 const design:TargetDesign={...f.context.design,platforms:[{...f.context.design.platforms[0]!,compute:[target]}]};
 const project=assembleMigrationProject({plan,decision,design,waves:wavePlanFor(plan,decision)},{parts:['app-stacks'],environments:['prod']});
 assert.ok(!project.findings.some(x=>x.code==='plan.tf.source-storage-blocked'));
 assert.match(Object.values(project.files).join('\n'),/resource\s+"aws_instance"/);
});


