import{test}from'node:test';import assert from'node:assert/strict';import{proposedRiCohort,commitmentOdSourceGroups}from'./estate-ri-compute-controls.ts';
test('RI proposed continuous windows retain explicit stop, clip horizon, and omit excluded identities',()=>{
 const pricing={report:{rows:[{uid:'vc|id1',name:'same',wave:'1',quoteId:'q'},{uid:'other|id2',name:'same',wave:'2',quoteId:'q'},{uid:'retired',name:'retired',wave:'',quoteId:''}]}},settings={startMonth:'2027-01',months:12,waveCompute:[{wave:1,billFromMonth:'2027-02',billUntilMonth:'2027-04'},{wave:2,billFromMonth:'2027-03',billUntilMonth:'2029-01'}]};
 const rows=proposedRiCohort({pricing},settings,new Set(['vc|id1','other|id2']));assert.equal(rows.length,2);assert.equal(rows[0]!.continuousFromUtc,'2027-02-01T00:00:00Z');assert.equal(rows[0]!.continuousUntilUtc,'2027-04-01T00:00:00Z');assert.equal(rows[1]!.continuousUntilUtc,'2028-01-01T00:00:00Z');assert.notEqual(rows[0]!.uid,rows[1]!.uid);
});
test('RI missing source or required wave dates do not invent a continuous start',()=>{
 const settings={startMonth:'2027-01',months:12,waveCompute:[]};assert.deepEqual(proposedRiCohort(undefined,settings),[]);const rows=proposedRiCohort({pricing:{report:{rows:[{uid:'scoped',name:'vm',wave:'1',quoteId:'q'}]}}},settings,new Set(['scoped']));assert.equal(rows[0]!.continuousFromUtc,'');
});

test('RI selection starts empty until owner chooses explicit identities',()=>{
 const rows={pricing:{report:{rows:[{uid:'same-name-source',name:'same',wave:'1',quoteId:'linux'}]}}},settings={startMonth:'2027-01',months:12,waveCompute:[{wave:1,billFromMonth:'2027-01'}]};assert.deepEqual(proposedRiCohort(rows,settings),[]);

});

test('SP OD-source group choices preserve all identities without averaging distinct source/rates',()=>{
 const groups=commitmentOdSourceGroups([{uid:'vc1|same',onDemandQuoteId:'q1',onDemandHourlyUsd:'0.10'},{uid:'vc2|same',onDemandQuoteId:'q1',onDemandHourlyUsd:'0.10'},{uid:'vc3|other',onDemandQuoteId:'q2',onDemandHourlyUsd:'0.12'}]);
 assert.equal(groups.length,2);assert.deepEqual(groups[0]!.uids,['vc1|same','vc2|same']);assert.equal(groups[0]!.rate,'0.10');assert.deepEqual(groups[1]!.uids,['vc3|other']);
});
