import {test} from 'node:test';
import assert from 'node:assert/strict';
import {intakeFromServers,type ServerRecord} from './adapter.ts';
import {mergeIntake,mergeRows,editRow} from './merge.ts';
import {emptyInventory,inventoryVmSourceUid} from '../../../vmware/inventory.ts';
import {workloadsFromInventory} from './from-inventory.ts';
import {validatePlan} from './validate.ts';
import {trackerFor} from '../track/sync.ts';
import {reconcileEstate} from '../track/reconcile.ts';
import {emptyPlan,planEnvelope,planFromEnvelope} from '../store.ts';
import {prefillVmwareInventory,applyIntake} from '../../../ui/multicloud/sources-model.ts';
const record=(vcenter:string,vcpu:number):ServerRecord=>({name:'sql01',sourceKey:vcenter+'|sql01',os:'win-2019',vcpu,memoryGib:vcpu*4,disksGib:[100],provisionedGib:100,app:'Database'});
test('reordering same-name VMs across vCenters refreshes the correct hardware and database host',()=>{
 const initial=intakeFromServers([record('vc-a',2),record('vc-b',8)],{source:'estate',on:'2026-12-02'});
 const edited={...initial,workloads:[editRow(initial.workloads[0]!,{pin:'aws',app:'Owner choice'}),initial.workloads[1]!]};
 const fresh=intakeFromServers([record('vc-b',16),record('vc-a',4)],{source:'estate',on:'2026-12-02'});
 const merged=mergeIntake(edited,fresh,'merge');assert.equal(merged.workloads.length,2);
 const a=merged.workloads.find(w=>w.sourceKey==='vc-a|sql01')!,b=merged.workloads.find(w=>w.sourceKey==='vc-b|sql01')!;
 assert.equal(a.vcpu,4);assert.equal(a.name,'sql01');assert.equal(a.pin,'aws');assert.equal(a.app,'Owner choice');assert.equal(b.vcpu,16);assert.equal(b.name,'sql01-2');
 assert.equal(merged.databases.length,2);
 for(const db of merged.databases){const host=merged.workloads.find(w=>w.sourceKey===db.sourceKey)!;assert.deepEqual(db.hosts,[host.name]);assert.equal(db.vcpu,host.vcpu);}
 assert.deepEqual(mergeIntake(merged,fresh,'merge').workloads,merged.workloads);
});
test('a new source with an existing display name gets a unique row and repeated imports do not add it again',()=>{
 const first=intakeFromServers([record('vc-a',2)],{source:'estate',on:'2026-12-02'}),next=intakeFromServers([record('vc-b',8)],{source:'estate',on:'2026-12-02'});
 const merged=mergeIntake(first,next,'merge');assert.equal(merged.workloads.length,2);assert.equal(new Set(merged.workloads.map(w=>w.id)).size,2);assert.equal(new Set(merged.workloads.map(w=>w.name)).size,2);assert.equal(merged.workloads[0]!.vcpu,2);
 const repeated=mergeIntake(merged,next,'merge');assert.equal(repeated.workloads.length,2);assert.equal(repeated.databases.length,2);
});
test('legacy inferred databases bind through their unambiguous existing host before a reordered refresh',()=>{
 const initial=intakeFromServers([record('vc-a',2),record('vc-b',8)],{source:'estate',on:'2026-12-02'});
 const legacy={...initial,databases:initial.databases.map(({sourceKey,...db})=>db)};
 const fresh=intakeFromServers([record('vc-b',16),record('vc-a',4)],{source:'estate',on:'2026-12-02'});
 const merged=mergeIntake(legacy,fresh,'merge');assert.equal(merged.databases.length,2);
 assert.equal(merged.databases.find(db=>db.name==='sql01')!.vcpu,4);assert.equal(merged.databases.find(db=>db.name==='sql01-2')!.vcpu,16);
});
test('ambiguous old source keys do not collapse independently labelled rows',()=>{
 const initial=intakeFromServers([record('same-vc',2),record('same-vc',8)],{source:'estate',on:'2026-12-02'});
 assert.equal(mergeRows([],initial.workloads,'merge').length,2);assert.equal(mergeRows(initial.workloads,initial.workloads,'merge').length,2);
});
test('snapshot prefill and import summary keep each vCenter VM once after a reordered refresh',()=>{
 const vm=(vcenter:string,vcpu:number)=>({name:'sql01',vcenter,vcpu,memoryGib:vcpu*4,provisionedGib:100,powerState:'poweredOn' as const,guestOs:'Microsoft Windows Server 2019 Standard'});
 const inv={...emptyInventory({collectedAt:'2026-12-02'}),vms:[vm('vc-a',2),vm('vc-b',8)]};
 const estate={inventory:inv,findings:[],version:1,origin:'synthetic.xlsx',savedAt:'2026-12-02T10:00:00Z'};
 const first=prefillVmwareInventory(emptyPlan(),estate);assert.equal(first.workloads.length,2);
 const a=first.workloads.find(w=>w.sourceKey==='vc-a|sql01')!;
 const edited={...first,workloads:first.workloads.map(w=>w.id===a.id?editRow(w,{pin:'aws'}):w)};
 const next={...estate,savedAt:'2026-12-02T11:00:00Z',inventory:{...inv,vms:[vm('vc-b',16),vm('vc-a',4)]}};
 const second=prefillVmwareInventory(edited,next);assert.equal(second.workloads.length,2);assert.equal(second.workloads.find(w=>w.id===a.id)!.vcpu,4);assert.equal(second.workloads.find(w=>w.id===a.id)!.pin,'aws');assert.equal(second.workloads.find(w=>w.sourceKey==='vc-b|sql01')!.vcpu,16);assert.equal(prefillVmwareInventory(second,next),second);
  assert.equal(second.databases.length,2);const reopened=planFromEnvelope(JSON.parse(JSON.stringify(planEnvelope(second))));assert.ok('ok' in reopened);assert.deepEqual(reopened.ok.databases.map(db=>db.sourceKey),second.databases.map(db=>db.sourceKey));
 const fresh=intakeFromServers([record('vc-b',16),record('vc-a',4)],{source:'estate',on:'2026-12-02'}),result=applyIntake(edited,fresh,'merge');
 assert.equal(result.summary.workloads.added,0);assert.equal(result.summary.workloads.refreshed,2);assert.equal(result.summary.workloads.total,2);
});
const uidVm=(uuid:string,vcpu:number,name='sql01')=>({name,uuid,vcenter:'same-vc',vcpu,memoryGib:vcpu*4,provisionedGib:100,powerState:'poweredOn' as const,guestOs:'Microsoft Windows Server 2019 Standard'});
const uidIntake=(vms:ReturnType<typeof uidVm>[])=>workloadsFromInventory({...emptyInventory({collectedAt:'2026-12-02'}),vms},{includePoweredOff:false});
test('same-vCenter duplicate names and renames follow UUID while retaining row IDs and edited choices',()=>{
 const first=uidIntake([uidVm('uuid-a',2),uidVm('uuid-b',8)]),initial=mergeIntake({workloads:[],databases:[],apps:[]},first,'merge');assert.equal(initial.workloads.length,2);
 const a=initial.workloads.find(w=>w.sourceUid===inventoryVmSourceUid(uidVm('uuid-a',2)))!;const edited={...initial,workloads:initial.workloads.map(w=>w.id===a.id?editRow(w,{pin:'aws'}):w)};
 const next=uidIntake([uidVm('uuid-b',16),uidVm('uuid-a',4,'renamed-sql01')]),merged=mergeIntake(edited,next,'merge');assert.equal(merged.workloads.length,2);assert.equal(merged.workloads.find(w=>w.id===a.id)!.vcpu,4);assert.equal(merged.workloads.find(w=>w.id===a.id)!.pin,'aws');
 for(const db of merged.databases){const host=merged.workloads.find(w=>w.sourceUid===db.sourceUid)!;assert.deepEqual(db.hosts,[host.name]);assert.equal(db.vcpu,host.vcpu);}
 assert.equal(mergeIntake(merged,next,'merge').workloads.length,2);
});
test('unambiguous legacy identities upgrade, while ambiguous legacy refresh is blocked visibly without changing rows',()=>{
 const old=intakeFromServers([record('same-vc',2),record('same-vc',8)],{source:'estate',on:'2026-12-02'}),fresh=uidIntake([uidVm('uuid-a',4),uidVm('uuid-b',16)]);
 const plan={...emptyPlan(),...old},blocked=applyIntake(plan,fresh,'merge');assert.equal(blocked.plan.workloads,plan.workloads);assert.ok(blocked.findings.some(f=>f.severity==='error'));assert.ok(validatePlan(blocked.plan).some(f=>f.code==='plan.sources.duplicate-name'&&f.severity==='error'));
 const replaced=applyIntake(blocked.plan,fresh,'replace');assert.equal(replaced.plan.workloads.length,2);assert.ok(replaced.plan.workloads.every(w=>w.sourceUid));assert.deepEqual(replaced.plan.intakeFindings,[]);
 const unrelated=applyIntake(blocked.plan,intakeFromServers([],{source:'unrelated',on:'2026-12-02'}),'merge');assert.deepEqual(unrelated.plan.intakeFindings,blocked.plan.intakeFindings);
 const reopened=planFromEnvelope(JSON.parse(JSON.stringify(planEnvelope(blocked.plan))));assert.ok('ok' in reopened);assert.deepEqual(reopened.ok.intakeFindings,blocked.plan.intakeFindings);
 const modern=planFromEnvelope(JSON.parse(JSON.stringify(planEnvelope(replaced.plan))));assert.ok('ok' in modern);assert.deepEqual(modern.ok.workloads.map(w=>w.sourceUid),replaced.plan.workloads.map(w=>w.sourceUid));assert.deepEqual(modern.ok.databases.map(w=>w.sourceUid),replaced.plan.databases.map(w=>w.sourceUid));
 const unique=intakeFromServers([record('same-vc',2)],{source:'estate',on:'2026-12-02'}),upgraded=mergeIntake(unique,uidIntake([uidVm('uuid-a',4)]),'merge');assert.equal(upgraded.workloads.length,1);assert.equal(upgraded.workloads[0]!.id,unique.workloads[0]!.id);assert.ok(upgraded.workloads[0]!.sourceUid);
});
test('repeated copies of one UUID are one physical planner row even when aliases differ',()=>{
 const rows=uidIntake([uidVm('uuid-a',2),uidVm('uuid-a',2,'other-alias')]);assert.equal(mergeRows([],rows.workloads,'merge').length,1);
 const replaced=applyIntake(emptyPlan(),rows,'replace').plan;
 assert.equal(replaced.workloads.length,1);assert.equal(replaced.databases.length,1);assert.deepEqual(replaced.databases[0]!.hosts,[replaced.workloads[0]!.name]);
 assert.ok(!validatePlan(replaced).some(f=>f.code==='plan.sources.duplicate-name'&&f.severity==='error'));
});
test('tracker follows a renamed UUID and never treats a replacement with the same name as the old source',()=>{
 const initial=uidIntake([uidVm('uuid-a',2)]),plan={...emptyPlan(),...initial},tracker=trackerFor(plan);
 const inv=(vms:ReturnType<typeof uidVm>[])=>({...emptyInventory({collectedAt:'2026-12-02'}),vms});
 assert.ok(!reconcileEstate(tracker,plan,inv([uidVm('uuid-a',2,'renamed')])).some(f=>f.code==='track.reconcile.missing-source'||f.code==='track.reconcile.new-vm'));
 const replacement=reconcileEstate(tracker,plan,inv([uidVm('uuid-b',2)]));assert.ok(replacement.some(f=>f.code==='track.reconcile.missing-source'));assert.ok(replacement.some(f=>f.code==='track.reconcile.new-vm'));
 const external={...plan,workloads:plan.workloads.map(w=>({...w,origin:'hyperv' as const,sourceKey:'hyperv/other',sourceUid:undefined}))};
 const findings=reconcileEstate(trackerFor(external),external,inv([uidVm('uuid-a',2)]));assert.ok(!findings.some(f=>f.code==='track.reconcile.missing-source'));assert.ok(findings.some(f=>f.code==='track.reconcile.new-vm'));
});
test('affinity dependency hints resolve distinct same-name UUIDs and survive reordered aliases',()=>{
 const peers=[uidVm('uuid-a',2),uidVm('uuid-b',8)].map(v=>({...v,cluster:'cluster',clusterRules:['affinity'],clusterRuleNames:['together']}));
 const initial=uidIntake(peers);assert.deepEqual(initial.workloads[0]!.dependsOn,[initial.workloads[1]!.name]);assert.deepEqual(initial.workloads[1]!.dependsOn,[initial.workloads[0]!.name]);
 const fresh=uidIntake([...peers].reverse()),merged=mergeIntake(initial,fresh,'merge');assert.deepEqual(merged.workloads[0]!.dependsOn,[merged.workloads[1]!.name]);assert.deepEqual(merged.workloads[1]!.dependsOn,[merged.workloads[0]!.name]);
});
test('a large duplicate-name import refreshes each UUID once with unique row IDs',()=>{
 const records=Array.from({length:3000},(_,i)=>({...record('same-vc',i%8+1),sourceUid:'same-vc|uuid:'+i}));
 const first=intakeFromServers(records,{source:'estate',on:'2026-12-02'}),next=intakeFromServers([...records].reverse().map(r=>({...r,vcpu:r.vcpu+1})),{source:'estate',on:'2026-12-02'}),merged=mergeIntake(first,next,'merge');
 assert.equal(merged.workloads.length,3000);assert.equal(new Set(merged.workloads.map(w=>w.id)).size,3000);const expected=new Map(records.map(r=>[r.sourceUid,r.vcpu+1]));for(const w of merged.workloads)assert.equal(w.vcpu,expected.get(w.sourceUid!));
});
