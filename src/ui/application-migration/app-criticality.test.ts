import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultFileShareFixture} from '../../testing/aws-default-file-share.ts';
import {setAppField,updateComponent} from './app-model.ts';
import type {Plan} from '../../multicloud/plan/types.ts';
test('new-app criticality regenerates stable owned rows and retains explicit recovery/settings and unrelated inventory',()=>{
 const f=defaultFileShareFixture(),app=f.plan.apps[0]!,c=f.plan.appPlans![0]!.variants.aws![0]!,owned=f.plan.workloads[0]!;
 const unrelated={...owned,id:'w:unrelated-inventory',name:'Unrelated source',app:'Other application',synthetic:false,sourceUid:'synthetic-source-uid'};
 const plan:Plan=updateComponent({...f.plan,workloads:[{...owned,rpo:'1h',rto:'1h',edited:['rpo','rto']},unrelated]},app.id,'aws',c.id,{settings:{capacity_gib:'4096',owner_note:'preserved'}}),next=setAppField(plan,app.id,'criticality','tier1'),row=next.workloads.find(w=>w.id===owned.id)!;
 assert.equal(row.criticality,'tier1');assert.equal(row.rpo,'1h');assert.equal(row.rto,'1h');assert.equal(next.workloads.find(w=>w.id===unrelated.id),unrelated);assert.deepEqual(next.appPlans![0]!.variants.aws!.map(c=>c.kind==='pattern'?c.settings:{}),plan.appPlans![0]!.variants.aws!.map(c=>c.kind==='pattern'?c.settings:{}));assert.equal(next.workloads.length,plan.workloads.length);assert.equal(setAppField(next,app.id,'criticality','tier1'),next);
});
test('migrating application criticality leaves source workload and database objects unchanged',()=>{
 const f=defaultFileShareFixture(),plan={...f.plan,appPlans:f.plan.appPlans!.map(a=>({...a,origin:'migrate' as const}))},next=setAppField(plan,plan.apps[0]!.id,'criticality','tier1');assert.equal(next.workloads,plan.workloads);assert.equal(next.databases,plan.databases);
});
