import{test}from'node:test';import assert from'node:assert/strict';import{AWS_ARTIFACT_DOWNLOAD_SERVICE as b}from'./aws-artifact-download-service.ts';import{defaultValues}from'../kit/blueprint.ts';import{addServicesFor}from'./add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',report:'report-1234567890AbCdEf',version:3,document_region:'us-east-1',approved:'true'};
test('Artifact document export separates terms capture from hash-confirmed report retrieval',()=>{
 assert.ok(addServicesFor('aws').find(row=>row.id==='aws-artifact')!.terraform.includes(b));
 for(const region of ['us-east-1','us-east-2','us-west-1','us-west-2']){const result=b.build({...values,document_region:region});assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['ARTIFACT-DOWNLOAD-CONFIG.json']!).documentRegion,region);assert.match(result.files['RETRIEVE-REPORT.py']!,/confirm-terms-sha256/);assert.match(result.files['SERVICE-SETUP.md']!,/two-step PDF-only/);assert.ok(!Object.keys(result.files).some(file=>file.endsWith('.tf')));}
});
test('Artifact document export rejects malformed selections and unsupported document boundaries without files',()=>{
 for(const bad of [{approved:false},{approved:'false'},{account:123456789012},{aws_region:'us-west-2'},{document_region:'eu-west-1'},{document_region:['us-east-1']},{report:'report-short'},{version:true},{version:0},{version:1.5},{max_mib:0},{max_mib:101},{max_mib:Infinity}]){const result=b.build({...values,...bad} as never);assert.ok(result.findings.length,JSON.stringify(bad));assert.deepEqual(result.files,{});}
});
