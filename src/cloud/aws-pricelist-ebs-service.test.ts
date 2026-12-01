import{test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';import{AWS_EBS_PRICELIST_SERVICE as b}from'./aws-pricelist-ebs-service.ts';import{addServicesFor}from'./add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('EBS gp3 pricing exports a separate monthly rate reader and preserves existing bundled compute',()=>{
 const row=addServicesFor('aws').find(row=>row.id==='aws-price-list-service')!;assert.ok(row.terraform.includes(b));assert.equal(row.terraform[0]!.id,'aws_service_pricelist_ec2');assert.ok(!addServicesFor('aws').find(row=>row.id==='aws-pricing-calculator')!.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2']){
  const result=b.build({...values,aws_region});assert.deepEqual(result.findings,[]);assert.deepEqual(JSON.parse(result.files['PRICE-CONFIG.json']!),{region:aws_region,account:values.account,volumeType:'gp3',approved:true});
  assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec/);assert.match(result.files['providers.tf']!,/region\s*=\s*"us-east-1"/);assert.match(result.files['QUOTE.py']!,/https:\/\/api\.pricing\.us-east-1\.amazonaws\.com/);assert.doesNotMatch(result.files['QUOTE.py']!,/\.create_volume\(|\.modify_volume\(|\.run_instances\(|\.purchase_/);assert.match(result.files['SERVICE-SETUP.md']!,/Do not multiply these monthly rates/);assert.match(result.files['SERVICE-SETUP.md']!,/per actual volume/);
 }
});
test('EBS pricing rejects unapproved owner/region configurations without exporting files',()=>{
 for(const bad of [{aws_region:'us-gov-west-1'},{aws_region:''},{account:'123'},{approved:'false'},{approved:true}]){const result=b.build({...values,...bad});assert.deepEqual(result.files,{});assert.ok(result.findings.length);}
});
