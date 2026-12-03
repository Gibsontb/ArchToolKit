import{test}from'node:test';import assert from'node:assert/strict';import{AWS_PRICELIST_SERVICE as b}from'./aws-pricelist-service.ts';import{defaultValues}from'../kit/blueprint.ts';
const base={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',instance:'m5.large',hours:730,approved:'true'};
test('Windows LI pricing selection preserves identity-only Terraform and legacy Linux configuration',()=>{
 const linux=b.build(base),legacy=b.build({...base,platform:undefined}),windows=b.build({...base,platform:'WINDOWS_LI'});assert.deepEqual(linux.findings,[]);assert.deepEqual(windows.findings,[]);assert.equal(linux.files['PRICE-CONFIG.json'],legacy.files['PRICE-CONFIG.json']);assert.deepEqual(JSON.parse(windows.files['PRICE-CONFIG.json']!),{region:'us-east-1',account:base.account,instance:'m5.large',hours:730,approved:true,platform:'WINDOWS_LI'});
 for(const[name,text]of Object.entries(linux.files))if(/\.tf(?:\.json)?$/.test(name))assert.equal(windows.files[name],text,'Windows must not change the identity Terraform: '+name);
 for(const platform of ['WINDOWS_BYOL','SQL_STANDARD',['WINDOWS_LI'],true]){const result=b.build({...base,platform} as never);assert.ok(result.findings.length);assert.deepEqual(result.files,{});}
});
