import {test} from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,deliveryStatus,wiringDigest,LOCAL_GATES,INTEGRATIONS} from './platform-delivery.mjs';
const row=id=>({id,name:id,category:'test',terraform:[],ansible:[],native:[]});
const scope=snapshot('azure',[row('compute')]);
const variant={id:'linux',evidence:Object.fromEntries(LOCAL_GATES.map(g=>[g,'test fixture evidence']))};
const review={services:{compute:{disposition:'workflow',rationale:'VM build',variantCoverage:'Linux baseline; Windows separately tracked',variants:[variant]}},integrations:Object.fromEntries(INTEGRATIONS.map(g=>[g,'integration fixture evidence']))};
test('wiring and empty variants never imply completion on any platform',()=>{
 assert.equal(deliveryStatus(scope,scope).softwareComplete,false);
 assert.equal(deliveryStatus(scope,scope,{...review,services:{compute:{...review.services.compute,variants:[]}}}).softwareComplete,false);
 assert.equal(deliveryStatus(scope,scope,review).softwareComplete,true);
 const second={...variant,id:'windows',evidence:{}};
 assert.equal(deliveryStatus(scope,scope,{...review,services:{compute:{...review.services.compute,variants:[variant,second]}}}).softwareComplete,false);
});
test('catalog growth, wiring changes and unknown review IDs cannot silently change the finish line',()=>{
 assert.equal(deliveryStatus(scope,{...scope,platform:'aws'},review).softwareComplete,false);
 assert.equal(deliveryStatus(scope,{...scope,services:[...scope.services,...scope.services]},review).softwareComplete,false);
 assert.ok(deliveryStatus(scope,snapshot('azure',[row('compute'),row('new')]),review).scopeErrors.length);
 const changed=snapshot('azure',[{...row('compute'),terraform:[{id:'new-form'}]}]);
 assert.equal(deliveryStatus(scope,changed,review).softwareComplete,false);
 assert.equal(deliveryStatus(scope,changed,{...review,services:{compute:{...review.services.compute,reviewedWiring:wiringDigest(changed.services[0])}}}).softwareComplete,true);
 assert.ok(deliveryStatus(scope,scope,{...review,services:{...review.services,typo:{}}}).scopeErrors.length);
});
test('aliases inherit canonical gaps and cycles never count as completed services',()=>{
 const scoped=snapshot('aws',[row('a'),row('b')]);
 const alias=aliasOf=>({disposition:'alias',aliasOf,rationale:'same product'});
 const cycle=deliveryStatus(scoped,scoped,{services:{a:alias('b'),b:alias('a')}});
 assert.equal(cycle.counts.locallyVerified,0);
 const pending=deliveryStatus(scoped,scoped,{services:{a:alias('b')}});
 assert.equal(pending.services.find(s=>s.id==='a').state,'open');
});
test('aliases inherit only current canonical offered interfaces, including through chains',()=>{
 const alias=aliasOf=>({disposition:'alias',aliasOf,rationale:'same product'});
 const canonical={...review.services.compute};
 const run=(rows,services)=>{const s=snapshot('aws',rows);return deliveryStatus(s,s,{services});};
 const offered={terraform:[{id:'tf'}],native:['Native'],ansible:[{id:'ansible'}]};
 const rows=[{...row('a'),...offered},{...row('b'),...offered},{...row('c'),...offered}];
 const services={a:alias('b'),b:alias('c'),c:canonical};
 assert.equal(run(rows,services).counts.locallyVerified,3);
 for(const kind of ['terraform','native','ansible']){
  const extra=kind==='native'?'extra':{id:'extra'};
  const changed=rows.map(r=>r.id==='b'?{...r,[kind]:[...r[kind],extra]}:r);
  const result=run(changed,services);
  assert.equal(result.services.find(s=>s.id==='b').state,'open',kind);
  assert.equal(result.services.find(s=>s.id==='a').state,'open','chain must not bypass uncovered '+kind);
  assert.equal(result.services.find(s=>s.id==='c').state,'locally-verified');
 }
 const subset=rows.map(r=>r.id==='a'?row('a'):r);
 assert.equal(run(subset,services).counts.locallyVerified,3);
 // A reviewed wiring update cannot make extra current interfaces inherit coverage.
 const frozen=snapshot('aws',rows),current=snapshot('aws',rows.map(r=>r.id==='a'?{...r,native:['Native','NewNative']}:r));
 const updated={...services,a:{...services.a,reviewedWiring:wiringDigest(current.services.find(r=>r.id==='a'))}};
 assert.equal(deliveryStatus(frozen,current,{services:updated}).services.find(s=>s.id==='a').state,'open');
});
test('retirement and nondeployable dispositions require source and applicable export evidence',()=>{
 for(const disposition of ['retired','not-deployable']){
  assert.equal(deliveryStatus(scope,scope,{services:{compute:{disposition,rationale:'review'}}}).counts.locallyVerified,0);
 }
 assert.equal(deliveryStatus(scope,scope,{services:{compute:{disposition:'retired',rationale:'closed product',source:'primary reference',blockedExportEvidence:'negative export regression'}}}).counts.locallyVerified,1);
});

test('explicit unfinished requirements block completion even when evidence and coverage text are filled',()=>{
 for(const entry of [{remainingWork:['Implement the required Windows enrollment path']},{remainingWork:'unstructured gap'},{remainingWork:[' ']}]){
  const status=deliveryStatus(scope,scope,{...review,services:{compute:{...review.services.compute,...entry}}});
  assert.equal(status.softwareComplete,false);assert.equal(status.services[0].state,'open');
 }
 const status=deliveryStatus(scope,scope,{...review,services:{compute:{...review.services.compute,remainingWork:[]}},serviceProgress:{compute:{remainingWork:['Restore reviewed source identities']}}});
 assert.ok(status.services[0].open.includes('explicit-remaining-requirements'));
});

test('recorded integration evidence cannot close a gate with an explicit required remainder',()=>{
 const status=deliveryStatus(scope,scope,{...review,integrationProgress:{'inventory-to-sizing':{remainingWork:['Verify the changed-inventory rejection flow']}}});
 assert.equal(status.softwareComplete,false);
 assert.equal(status.integration.find(item=>item.id==='inventory-to-sizing').state,'open');
 assert.equal(status.counts.locallyVerified,1,'A service disposition remains distinct from its open integration');
});

test('partial integration references are visible without replacing accepted whole-gate evidence or clearing requirements',()=>{
 const integrations={...review.integrations};delete integrations['inventory-to-sizing'];
 const progress={state:'partial-open',evidence:'Existing normal-entry component proof',remainingWork:['Owner-specific destination design remains unresolved'],normalEntry:{proof:'docs/normal-entry-fixture.json',broaderGateClosed:false}};
 const input={...review,integrations,integrationProgress:{'inventory-to-sizing':progress}},before=JSON.stringify(input),status=deliveryStatus(scope,scope,input),gate=status.integration.find(g=>g.id==='inventory-to-sizing');
 assert.equal(gate.state,'open');assert.equal(gate.evidence,null);assert.deepEqual(gate.open,['integration-evidence','explicit-remaining-requirements']);
 assert.equal(gate.partialProgress.evidence,progress.evidence);assert.deepEqual(gate.partialProgress.references,[{key:'normalEntry',proof:'docs/normal-entry-fixture.json',broaderGateClosed:false}]);assert.deepEqual(gate.partialProgress.remainingWork,progress.remainingWork);assert.equal(gate.partialProgress.grantsWholeGateClosure,false);assert.equal(status.softwareComplete,false);assert.equal(JSON.stringify(input),before);
 const accepted=deliveryStatus(scope,scope,{...input,integrations:review.integrations}).integration.find(g=>g.id==='inventory-to-sizing');assert.equal(accepted.evidence,'integration fixture evidence');assert.equal(accepted.state,'open');assert.deepEqual(accepted.open,['explicit-remaining-requirements']);
});
