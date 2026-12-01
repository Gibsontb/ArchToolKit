import{test}from'node:test';import assert from'node:assert/strict';import{rdsWindowErrors}from'./aws-rds-windows.ts';
test('RDS windows validate minimum durations, shape and optional defaults',()=>{
 for(const windows of [['',''],['01:00-01:30',''],['','sun:23:45-mon:00:15'],['23:30-00:00','mon:00:00-mon:00:30']])assert.deepEqual(rdsWindowErrors(...windows as [string,string]),[]);
 for(const windows of [['01:00-01:29',''],['01:00-01:00',''],['24:00-01:00',''],['','mon:01:00-mon:01:29'],['','mon:01:00-mon:01:00'],['','bad:01:00-mon:02:00']])assert.ok(rdsWindowErrors(...windows as [string,string]).length);
});
test('RDS overlap includes midnight, Sunday wrap and maintenance spanning multiple days',()=>{
 for(const windows of [['01:00-02:00','mon:01:30-mon:02:30'],['23:30-00:30','mon:00:00-mon:00:45'],['00:00-01:00','sun:23:30-mon:00:30'],['05:00-06:00','mon:07:00-tue:07:00'],['23:30-00:30','sun:23:00-mon:00:00']])assert.ok(rdsWindowErrors(...windows as [string,string]).some(error=>error.message.includes('overlap')),windows.join('/'));
 assert.deepEqual(rdsWindowErrors('01:00-02:00','mon:02:00-mon:02:30'),[]);
 assert.deepEqual(rdsWindowErrors('23:30-00:30','sun:22:00-sun:23:30'),[]);
});
