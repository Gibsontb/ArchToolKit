import{test}from'node:test';import assert from'node:assert/strict';import{parseUniqueJson}from'./strict-json.ts';
test('strict JSON preserves legal values, escaped keys/strings and prototype-looking data without object pollution',()=>{
 const source=' {"quote":"escaped \\\" and \\\\ unicode \\u2603","empty":"","boolean":true,"null":null,"array":[-1,0,1.25,2e3,false],"__proto__":{"polluted":true},"constructor":"data"} ';
 const result=parseUniqueJson(source) as Record<string,unknown>;assert.deepEqual(JSON.parse(JSON.stringify(result)),JSON.parse(source));assert.equal(Object.getPrototypeOf(result),null);assert.equal(({} as Record<string,unknown>).polluted,undefined);
});
test('strict JSON rejects ambiguous duplicate keys and invalid, nonfinite or excessively nested values',()=>{
 for(const source of ['{"instances":3,"instances":300}','{"id":1,"\\u0069d":2}','{"nested":{"a":1,"a":2}}','{"a":1,}','[1,]','01','NaN','Infinity','1e999','true false','{"x":"bad\nstring"}','"unterminated','{"a" 1}','['.repeat(66)+'0'+']'.repeat(66)])assert.throws(()=>parseUniqueJson(source),source);
});

test('larger dedicated imports opt into bounded limits without weakening ordinary JSON callers',()=>{
 const source='['+'0,'.repeat(100000)+'0]';
 assert.throws(()=>parseUniqueJson(source),/value count/);
 assert.equal((parseUniqueJson(source,{maxNodes:200000}) as unknown[]).length,100001);
 for(const maxNodes of [0,Infinity,1000001])assert.throws(()=>parseUniqueJson('0',{maxNodes}),/Invalid bounded/);
 assert.throws(()=>parseUniqueJson('0',{maxCharacters:128*1024*1024+1}),/Invalid bounded/);
 assert.throws(()=>parseUniqueJson('{"id":1,"id":2}',{maxNodes:200000}),/duplicate/);
});
