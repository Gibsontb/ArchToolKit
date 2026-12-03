import{test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';import{AWS_ACCOUNT_REGION_SERVICE as blueprint,AWS_ACCOUNT_OPT_IN_REGIONS}from'./aws-account-region-service.ts';import{addServicesFor}from'./add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'af-south-1',account:'123456789012',operation:'ENABLE'};
test('Account names expose a guided opt-in workflow with explicit operation and current-owner binding',()=>{
 for(const id of ['aws-account','aws-account-management'])assert.equal(addServicesFor('aws').find(row=>row.id===id)!.terraform[0],blueprint);
 assert.deepEqual(blueprint.build({...values,operation:''}).files,{});
 assert.equal(AWS_ACCOUNT_OPT_IN_REGIONS.length,17);
 for(const region of AWS_ACCOUNT_OPT_IN_REGIONS)for(const operation of ['ENABLE','DISABLE']){
  const r=blueprint.build({...values,aws_region:region,operation});assert.deepEqual(r.findings,[]);assert.ok(r.files['main.tf']!.includes('enabled = '+(operation==='ENABLE'))||new RegExp('enabled\\s+= '+(operation==='ENABLE')).test(r.files['main.tf']!));
  assert.doesNotMatch(r.files['main.tf']!,/^\s+account_id\s*=/m);assert.match(Object.entries(r.files).filter(([name])=>name.endsWith('.tf')).map(([,body])=>body).join('\n'),/allowed_account_ids/);
  assert.doesNotMatch(r.files['PREFLIGHT.ps1']!,/'enable-region'|'disable-region'/);
 }
});
test('Account region setup refuses default/other-partition Regions and malformed values',()=>{
 for(const region of ['us-east-1','us-west-2','us-gov-west-1','cn-north-1','eusc-de-east-1']){const r=blueprint.build({...values,aws_region:region});assert.ok(r.findings.some(f=>f.path==='aws_region'));assert.deepEqual(r.files,{});}
 for(const[key,value]of Object.entries({account:['123456789012'],operation:true,aws_region:{value:'af-south-1'}})){const r=blueprint.build({...values,[key]:value});assert.ok(r.findings.some(f=>f.path===key));assert.deepEqual(r.files,{});}
});
