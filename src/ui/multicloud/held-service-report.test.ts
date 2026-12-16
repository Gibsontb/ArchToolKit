import{test}from'node:test';import assert from'node:assert/strict';
import{emptyPlan}from'../../multicloud/plan/store.ts';
import{newApplication,withAppPlan}from'../../multicloud/plan/apps/components.ts';
import{chooseAppPlatform}from'../../multicloud/plan/apps/recommend.ts';
import{planModel}from'./plan-model.ts';import{wavePlanFor}from'./wave-model.ts';import{assembleMigrationProject,PROJECT_PARTS}from'./project.ts';

test('held VDI report preserves desktop mode and provides review steps rather than unavailable migration instructions',()=>{
 for(const persistent of [undefined,'yes'] as const){
  const original=emptyPlan(),created=newApplication({...original,mode:'new',requirements:{...original.requirements,allowed:['aws'],regions:{aws:{primary:'us-east-1'}}}},{name:'Synthetic held desktop review',pattern:'vdi'});
  const selected=chooseAppPlatform(created.plan,created.app.id,'aws').plan,ap=selected.appPlans![0]!;
  const plan=persistent===undefined?selected:withAppPlan(selected,{...ap,variants:{...ap.variants,aws:ap.variants.aws!.map(c=>c.kind==='pattern'?{...c,settings:{...c.settings,persistent}}:c)}});
  const model=planModel(plan),result=assembleMigrationProject({plan,decision:model.decision,design:model.design,waves:wavePlanFor(plan,model.decision)},{parts:PROJECT_PARTS.map(p=>p.id)});
  const report=result.files[result.root+'/reports/migration-project-plan.md']!;
  assert.ok(report.includes('Executable infrastructure, guest configuration and migration runners are withheld.'));
  assert.ok(!report.includes('Follow the generated execution kit for replication'));
  assert.ok(!Object.keys(result.files).some(p=>p.endsWith('.tf')||p.endsWith('pending.sh')||p.endsWith('ansible/site.yml')));
  assert.ok(result.findings.some(f=>f.code==='plan.new-default-template.unqualified'));
  const component=plan.appPlans![0]!.variants.aws![0]!;
  assert.equal(component.kind,'pattern');
  if(component.kind!=='pattern')throw Error('Expected the original desktop pattern.');
  assert.equal(component.settings.persistent,persistent);
  if(persistent===undefined)assert.ok(report.includes('Pools stopped accepting new customers'));
  else assert.ok(!result.findings.some(f=>f.message.includes('The default nonpersistent WorkSpaces Pools path')));
 }
});
