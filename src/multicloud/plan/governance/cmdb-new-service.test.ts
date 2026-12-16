import{test}from'node:test';import assert from'node:assert/strict';import{emptyPlan}from'../store.ts';import{newCis,retireCis,relationships,cmdbFiles,managedNewCiReview}from'./cmdb.ts';import type{Workload,Plan,ItemDecision,AppPattern}from'../types.ts';
import{newApplication}from'../apps/components.ts';import{chooseAppPlatform}from'../apps/recommend.ts';
const workload=(id:string,overrides:Partial<Workload>={}):Workload=>({id,name:id,app:'Service',env:'prod',role:'app',os:'ubuntu-22.04',vcpu:2,ramGib:8,disksGib:[32],criticality:'tier2',rpo:'4h',rto:'4h',licence:'free',dependsOn:[],source:'manual',...overrides});
const decision=(w:Workload):ItemDecision=>({id:w.id,kind:'workload',disposition:w.disposition??'rehost',method:'rebuild',options:[],chosen:{platform:'aws',score:0,hits:[]},pinned:false,margin:0,findings:[]});
test('ordinary new/manual and synthetic targets stay registerable but never become source retirements',()=>{const workloads=[workload('existing-source',{disposition:'rehost'}),workload('manual-new',{disposition:'new'}),workload('synthetic-target',{synthetic:true}),workload('decision-new')],items=Object.fromEntries(workloads.map(w=>[w.id,{...decision(w),...(w.id==='decision-new'?{disposition:'new' as const}:{})}])),plan:Plan={...emptyPlan(),workloads,decision:{engineVersion:'test',platforms:['aws'],subsetScores:[],items,findings:[]}};assert.equal(plan.awsMigrationBoundary,undefined);assert.deepEqual(retireCis(plan).map(r=>r.name),['existing-source']);assert.deepEqual(newCis(plan).map(r=>r.name),['decision-new','existing-source','manual-new','synthetic-target']);assert.ok(newCis(plan).every(r=>r.class==='cmdb_ci_ec2_instance'));});
test('actual tracked migration retirement retains dates/classes while even a synthetic tracker record cannot retire a source',()=>{const existing=workload('existing-source',{source:'estate',sourceUid:'vc:vm:uuid',disposition:'rehost'}),synthetic=workload('synthetic-target',{synthetic:true,disposition:'new'}),untracked=workload('untracked-real',{disposition:'rehost',origin:'kvm'}),plan={...emptyPlan(),workloads:[existing,synthetic,untracked]},tracker={decommissions:[existing,synthetic].map(w=>({item:w.id,at:'2026-12-15T12:00:00Z',backupVerified:true,cmdbUpdated:false}))};assert.deepEqual(retireCis(plan,tracker),[{name:'existing-source',class:'cmdb_ci_vmware_instance',app:'Service',install_status:'7',retired_on:'2026-12-15'}]);assert.equal(retireCis(plan).find(r=>r.name==='untracked-real')?.class,'cmdb_ci_linux_server');});

function newManaged(pattern:AppPattern):Plan{
 const b=emptyPlan(),made=newApplication({...b,mode:'new',requirements:{...b.requirements,allowed:['aws'],regions:{aws:{primary:'us-east-1'}}}},{name:'SYNTHETIC CMDB '+pattern,pattern});
 const plan=chooseAppPlatform(made.plan,made.app.id,'aws').plan,items:Record<string,ItemDecision>={};
 for(const w of plan.workloads)items[w.id]=decision(w);
 for(const d of plan.databases)items[d.id]={id:d.id,kind:'database',disposition:'new',method:'rebuild',options:[],chosen:{platform:'aws',score:0,hits:[]},pinned:false,margin:0,findings:[]};
 return{...plan,decision:{engineVersion:'test',platforms:['aws'],subsetScores:[],items,findings:[]}};
}
test('owned new managed services are review-only, never fake EC2 or actionable relationships',()=>{
 for(const pattern of ['file-share','messaging','static-site','microservices','database'] as const){
  const plan=newManaged(pattern),snapshot=JSON.stringify(plan),out=cmdbFiles(plan);
  assert.ok(managedNewCiReview(plan).length>0,pattern);
  assert.deepEqual(newCis(plan),[]);assert.deepEqual(relationships(plan),[]);
  assert.ok(out.files['governance/cmdb/managed-targets-review.csv']);
  assert.ok(!('governance/cmdb/update-cmdb.sh' in out.files));
  assert.ok(out.findings.some(f=>f.code==='cmdb.managed-target-mapping-required'));
  assert.equal(JSON.stringify(plan),snapshot);
 }
});
test('explicit new VM ownership keeps existing VM registration and updater behavior',()=>{
 const base=newManaged('messaging'),plan={...base,appPlans:base.appPlans!.map(ap=>({...ap,variants:{...ap.variants,aws:ap.variants.aws!.map(c=>c.kind==='pattern'?{...c,tierPattern:'vm' as const}:c)}}))};
 assert.equal(managedNewCiReview(plan).length,0);assert.equal(newCis(plan).length,1);
 assert.equal(newCis(plan)[0]!.class,'cmdb_ci_ec2_instance');assert.equal(relationships(plan).length,1);
 assert.ok(cmdbFiles(plan).files['governance/cmdb/update-cmdb.sh']);
});
