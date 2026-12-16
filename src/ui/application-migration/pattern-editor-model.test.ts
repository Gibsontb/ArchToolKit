import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyPlan} from '../../multicloud/plan/store.ts';
import {newApplication} from '../../multicloud/plan/apps/components.ts';
import {chooseAppPlatform} from '../../multicloud/plan/apps/recommend.ts';
import {componentsOn,updateComponent} from './app-model.ts';
import {patternEditorBlueprint,patternEditorValues,savePatternSettings} from './pattern-editor-model.ts';
import type {PatternComponent,Plan} from '../../multicloud/plan/types.ts';
function fixture(pattern:'messaging'|'file-share'|'batch-pipeline'='messaging'){
 const b=emptyPlan(),made=newApplication({...b,mode:'new',requirements:{...b.requirements,allowed:['aws'],regions:{aws:{primary:'us-east-1'}}}},{name:'SYNTHETIC component editing',pattern,load:{environments:['dev','prod'],nonprodPct:25}}),plan=chooseAppPlatform(made.plan,made.app.id,'aws').plan;
 const c=componentsOn(plan,made.app.id,'aws').components[0];assert.ok(c?.kind==='pattern');return{plan,appId:made.app.id,c};
}
function current(plan:Plan,appId:string):PatternComponent{const c=componentsOn(plan,appId,'aws').components[0];assert.ok(c?.kind==='pattern');return c;}
test('unchanged editor preserves undeclaredness, displays engine baselines and merges only explicit service changes',()=>{
 const f=fixture(),bp=patternEditorBlueprint(f.plan,f.appId,'aws',f.c)!;assert.equal(bp.id,'aws_new_default_messaging');
 assert.ok(!bp.inputs.some(i=>['app','component','criticality','owner','network','landing_zone_source'].includes(i.id)));
 assert.equal(savePatternSettings(f.plan,f.appId,'aws',f.c.id,bp.id,new Map()),f.plan);
 assert.deepEqual(f.c.settings,{});assert.equal(patternEditorValues(f.c,bp,'aws',new Map()).engine_version,'3.13');
 const change=new Map<string,string|undefined>([['engine','ActiveMQ']]);assert.equal(patternEditorValues(f.c,bp,'aws',change).engine_version,'5.19');assert.equal(patternEditorValues(f.c,bp,'aws',change).instance_type,'mq.m5.large');
 const latest=updateComponent(f.plan,f.appId,'aws',f.c.id,{settings:{unrelated_owner_note:'retained'}});
 const next=savePatternSettings(latest,f.appId,'aws',f.c.id,bp.id,change);assert.deepEqual(current(next,f.appId).settings,{unrelated_owner_note:'retained',engine:'ActiveMQ'});
 assert.equal(next.workloads.length,f.plan.workloads.length);assert.deepEqual(next.workloads.map(w=>w.id),f.plan.workloads.map(w=>w.id));assert.equal(new Set(next.workloads.map(w=>w.id)).size,next.workloads.length);
 const explicit=updateComponent(next,f.appId,'aws',f.c.id,{settings:{...current(next,f.appId).settings,engine_version:'3.13'}}),c=current(explicit,f.appId);
 assert.equal(patternEditorValues(c,bp,'aws',new Map()).engine_version,'3.13');
 const reset=savePatternSettings(explicit,f.appId,'aws',f.c.id,bp.id,new Map([['engine_version',undefined]]));assert.equal(Object.hasOwn(current(reset,f.appId).settings,'engine_version'),false);
 assert.equal(patternEditorValues(current(reset,f.appId),bp,'aws',new Map()).engine_version,'5.19');
 const removed=savePatternSettings(reset,f.appId,'aws',f.c.id,bp.id,new Map([['unrelated_owner_note',undefined]]));assert.equal(Object.hasOwn(current(removed,f.appId).settings,'unrelated_owner_note'),false);assert.equal(current(removed,f.appId).settings.engine,'ActiveMQ');
});
test('Batch pattern editing resolves the real paired-job profile rather than a nonexistent base builder',()=>{
 const f=fixture('batch-pipeline'),components=componentsOn(f.plan,f.appId,'aws').components;
 const job=components.find(c=>c.kind==='pattern'&&c.tierPattern==='batch');assert.ok(job?.kind==='pattern');
 const bp=patternEditorBlueprint(f.plan,f.appId,'aws',job)!;assert.equal(bp.id,'aws_new_batch_job_workflow');
 assert.ok(bp.inputs.some(i=>i.id==='size'));assert.ok(bp.inputs.some(i=>i.id==='capacity'));assert.ok(!bp.inputs.some(i=>i.id.startsWith('atk_')||i.id==='network'));
 assert.equal(savePatternSettings(f.plan,f.appId,'aws',job.id,bp.id,new Map()),f.plan);
 const next=savePatternSettings(f.plan,f.appId,'aws',job.id,bp.id,new Map([['size','512:1024']]));
 const saved=componentsOn(next,f.appId,'aws').components.find(c=>c.id===job.id);assert.ok(saved?.kind==='pattern');assert.deepEqual(saved.settings,{size:'512:1024'});
 const workflow=components.find(c=>c.kind==='pattern'&&c.tierPattern==='workflow');assert.ok(workflow?.kind==='pattern');
 assert.deepEqual(patternEditorBlueprint(f.plan,f.appId,'aws',workflow)!.inputs.map(i=>[i.id,i.options?.map(o=>o.value)]),[['type',['STANDARD']]]);
});
test('derivation and ownership changes cannot be overwritten; file creation never offers fake directory defaults',()=>{
 const f=fixture(),bp=patternEditorBlueprint(f.plan,f.appId,'aws',f.c)!;
 assert.throws(()=>savePatternSettings(f.plan,f.appId,'aws',f.c.id,bp.id,new Map([['network','wrong']])) ,/derived/);
 const duplicate={...f.plan,appPlans:f.plan.appPlans!.map(a=>({...a,variants:{...a.variants,aws:[f.c,f.c]}}))};assert.throws(()=>savePatternSettings(duplicate,f.appId,'aws',f.c.id,bp.id,new Map([['engine','ActiveMQ']])),/ownership/);
 const changed=updateComponent(f.plan,f.appId,'aws',f.c.id,{settings:{blueprint:'azure_app_managed_messaging'}});assert.equal(patternEditorBlueprint(changed,f.appId,'aws',current(changed,f.appId)),undefined);
 const file=fixture('file-share'),form=patternEditorBlueprint(file.plan,file.appId,'aws',file.c)!;assert.equal(form.id,'aws_new_default_file_share');assert.ok(!form.inputs.some(i=>['domain','dns_ips','ad_user','ou','ad_secret_arn'].includes(i.id)));assert.deepEqual(patternEditorValues(file.c,form,'aws',new Map()),{});
 const ordinary={...f.plan,apps:f.plan.apps.map(({route:_route,...app})=>{void _route;return app;})},base=patternEditorBlueprint(ordinary,f.appId,'aws',f.c)!;assert.equal(base.id,'aws_app_managed_messaging');assert.equal(patternEditorValues(f.c,base,'aws',new Map([['engine','ActiveMQ']])).engine_version,undefined);
});
