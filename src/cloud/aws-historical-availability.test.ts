import{test}from'node:test';import assert from'node:assert/strict';import{addServicesFor}from'./add-service-catalog.ts';
test('primary-established discontinued products retain historical IDs without deployment forms',()=>{
 const rows=addServicesFor('aws');for(const[id,date]of [['aws-glue-elastic-views',undefined],['aws-application-cost-profiler','2024-09-30'],['aws-blockchain-templates','2019-04-30']]as const){const row=rows.find(r=>r.id===id)!;assert.equal(row.availability?.status,'retired');assert.equal(row.availability?.effective,date);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0);assert.equal(row.entryGuidance?.kind,'reference');}
 assert.match(rows.find(r=>r.id==='aws-glue-elastic-views')!.availability!.message,/April 2022/);assert.notEqual(rows.find(r=>r.id==='aws-glue')?.availability?.status,'retired');assert.match(rows.find(r=>r.id==='aws-blockchain-templates')!.availability!.message,/AMB closed to new customers.*2026.*2027/);
});
test('Alexa historical product identity does not invent verified retirement or implemented replacement',()=>{
 const rows=addServicesFor('aws');for(const id of ['alexa-top-sites','alexa-web-information-service']){const row=rows.find(r=>r.id===id)!;assert.equal(row.availability,undefined);assert.equal(row.entryGuidance?.kind,'reference');assert.match(row.entryGuidance!.message,/not.*Alexa voice|not the Alexa voice/);assert.match(row.entryGuidance!.message,/not been established/);assert.equal(row.terraform.length+row.ansible.length+row.native.length,0);}
});
