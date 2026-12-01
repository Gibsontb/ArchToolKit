import{test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';import{AWS_PRICELIST_SERVICE as b}from'./aws-pricelist-service.ts';
import{addServicesFor}from'./add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('EC2 Price List quote exports a separate metadata reader with bundled CPU/RAM and independent pricing region',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='aws-price-list-service')!.terraform.includes(b));assert.ok(!addServicesFor('aws').find(s=>s.id==='aws-pricing-calculator')!.terraform.includes(b));
 for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const hours of [1,672,696,720,730,744]){
  const r=b.build({...values,aws_region:region,hours});assert.deepEqual(r.findings,[]);assert.deepEqual(JSON.parse(r.files['PRICE-CONFIG.json']!),{region,account:values.account,instance:'m6i.large',hours,approved:true});
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.match(r.files['providers.tf']!,/region\s*=\s*"us-east-1"/);assert.match(r.files['QUOTE.py']!,/https:\/\/api\.pricing\.us-east-1\.amazonaws\.com/);assert.doesNotMatch(r.files['QUOTE.py']!,/\.run_instances\(|\.modify_|\.purchase_/);assert.match(r.files['SERVICE-SETUP.md']!,/Do not add a separate RAM or vCPU rate/);
 }
});
test('Price List quote rejects unsupported region, malformed owner/type/hours and missing approval without code',()=>{
 for(const bad of [{aws_region:'us-gov-west-1'},{account:'123'},{approved:'false'},{instance:'db.m6i.large'},{instance:'m6i.large\nwrong'},{hours:0},{hours:745},{hours:1.5},{hours:true}]){const r=b.build({...values,...bad});assert.ok(r.findings.length,JSON.stringify(bad));assert.deepEqual(r.files,{});}
});
