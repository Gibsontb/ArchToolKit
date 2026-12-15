import {test} from 'node:test';import assert from 'node:assert/strict';
import {mgnBindingFixture} from '../../testing/mgn-binding-fixture.ts';import {wavePlanFor} from './wave-model.ts';import {assembleMigrationProject} from './project.ts';
import type {ComputeTarget,TargetDesign} from '../../multicloud/plan/types.ts';

test('real project assembly carries unpinned derived waves into Ansible and execution manifest together',async()=>{
 const f=await mgnBindingFixture(),{plan,decision}=f.context;
 assert.ok(plan.apps.every(app=>app.wave===undefined));assert.ok(plan.workloads.every(w=>!Object.hasOwn(w,'wave')));
 const compute:ComputeTarget[]=plan.workloads.map(w=>({workload:w.id,size:'m5.large',vcpu:w.vcpu,ramGib:w.ramGib,image:{kind:'replicated',note:'MGN arrives with source disks'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'replicate'}));
 const design:TargetDesign={...f.context.design,platforms:[{...f.context.design.platforms[0]!,compute}]};
 const waves=wavePlanFor(plan,decision);assert.ok(waves.groups.some(g=>g.items.length===2));
 const project=assembleMigrationProject({plan,decision,design,waves},{parts:['plan','app-stacks','ansible','execution','waves','reports'],environments:['prod']});
 assert.ok(!project.findings.some(f=>f.code==='plan.ansible.no-wave'));
 const base=project.root+'/',manifest=JSON.parse(project.files[base+'migration/execute/manifest/items.json']!);
 const aws=project.files[base+'ansible/inventory/aws_ec2.yml']!,sources=project.files[base+'ansible/inventory/sources.yml']!;
 const computeTf=project.files[base+'apps/aws/prod/01-compute.tf']!;assert.ok(computeTf);assert.equal([...computeTf.matchAll(/atk_wave\s*=\s*"1"/g)].length,2);
 for(const workload of plan.workloads)assert.ok(computeTf.includes('atk_item = '+JSON.stringify(workload.id)));
 for(const group of waves.groups.filter(g=>g.items.some(id=>plan.workloads.some(w=>w.id===id)))){assert.ok(aws.includes('wave_'+group.wave+':'));assert.ok(aws.includes('wave_'+group.wave+'_test:'));assert.ok(sources.includes('wave_'+group.wave+'_sources:'));for(const id of group.items)assert.equal(manifest.items.find((i:{id:string})=>i.id===id).wave,group.wave);}
});
