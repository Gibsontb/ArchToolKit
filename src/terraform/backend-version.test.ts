import{test}from'node:test';import assert from'node:assert/strict';import{backendVersionConstraint}from'./backend-version.ts';
import{scaffold}from'./scaffold.ts';
import{buildStack}from'./stack.ts';
import type{Blueprint}from'../kit/blueprint.ts';
test('S3 native-locking minimum is conjoined with, never substituted for, owner constraints',()=>{
 for(const owner of['>= 1.7.0','>= 1.17.0','~> 1.9.0','< 1.10.0'])assert.equal(backendVersionConstraint(owner,'s3'),owner+', >= 1.10.0');
 assert.equal(backendVersionConstraint('>= 1.10.0','s3'),'>= 1.10.0');
 assert.equal(backendVersionConstraint('>= 1.7.0, >= 1.10.0','s3'),'>= 1.7.0, >= 1.10.0');
 for(const backend of[undefined,'none','local','azurerm','gcs','oci'])assert.equal(backendVersionConstraint('>= 1.7.0',backend),'>= 1.7.0');
});
test('scaffold and stack advertise the same S3 locking minimum while preserving other backends',()=>{
 const blueprint:Blueprint={id:'fixture',label:'Fixture',description:'S3 minimum integration fixture',inputs:[],emits:[],build:()=>({files:{'main.tf':'resource "aws_s3_bucket" "app" {}\n'}})};
 for(const backend of['s3','local','azurerm','gcs','none']as const){
  const expected='required_version = "'+(backend==='s3'?'>= 1.7.0, >= 1.10.0':'>= 1.7.0')+'"';
  assert.ok(scaffold({targets:['aws'],backend,requiredVersion:'>= 1.7.0'}).files['terraform.tf']!.includes(expected));
  const result=buildStack([{id:'fixture',blueprintId:'fixture',label:'fixture',values:{}}],()=>blueprint,{target:'aws',requiredVersion:'>= 1.7.0',...(backend==='none'?{}:{backend})});
  assert.ok(result.files['versions.tf']!.includes(expected));
 }
});
