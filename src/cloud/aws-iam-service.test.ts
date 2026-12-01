import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_IAM_SERVICE} from './aws-iam-service.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const trust=JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{Service:'lambda.amazonaws.com'},Action:'sts:AssumeRole'}]});
const permission=JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Action:'logs:CreateLogStream',Resource:'arn:aws:logs:us-east-1:123456789012:log-group:app:*'}]});
const build=(extra={})=>{const result=AWS_IAM_SERVICE.build({...defaultValues(AWS_IAM_SERVICE),aws_region:'us-east-1',name:'app-role',trust_json:trust,...extra},'iam');return {...result,findings:result.findings??[]};};
test('IAM role form separates trust from permissions and preserves explicit attachments',()=>{
 assert.equal(addServicesFor('aws').find(r=>r.id==='aws-identity-and-access-management')?.terraform[0],AWS_IAM_SERVICE);const result=build({permissions_json:permission,policy_arns:'arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(result.files['main.tf']!.includes('aws_iam_role_policy_attachment'));assert.ok(result.files['main.tf']!.includes('aws_iam_role_policy'));assert.ok(!result.files['main.tf']!.includes('aws_iam_access_key'));
});
test('IAM user, group and managed policy use their own setup paths',()=>{
 for(const kind of ['user','group','policy']){const result=build({kind,permissions_json:permission});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(result.files['main.tf']!.includes('resource "aws_iam_'+kind+'"'));assert.ok(!result.files['main.tf']!.includes('assume_role_policy'));}
 assert.ok(build({kind:'policy',permissions_json:''}).findings.some(f=>f.severity==='error'));
});
test('IAM form validates policies, role trust, paths and partition-specific attachments',()=>{
 for(const extra of [{trust_json:''},{permissions_json:'{"Statement":[{"Effect":"Wrong","Action":"s3:GetObject","Resource":"*"}]}'},{aws_region:'us-gov-west-1',policy_arns:'arn:aws:iam::aws:policy/ReadOnlyAccess'},{path:'missing-slashes'}])assert.ok(build(extra).findings.some(f=>f.severity==='error'));
});
test('IAM rejects malformed policies and saved values without exporting files',()=>{
 for(const extra of [{permissions_json:'{"Statement":[],"Statement":[]}'},{permissions_json:'{"Statement":[1e999]}'},{permissions_json:'{"Statement":[]}'},{permissions_json:JSON.stringify({Statement:{Effect:'Allow',Action:[],Resource:'*'}})},{permissions_json:trust},{trust_json:permission},{trust_json:JSON.stringify({Statement:{Effect:'Allow',Action:'sts:AssumeRole',Principal:{Service:[]}}})},{max_session_seconds:true},{max_session_seconds:''},{aws_region:'invalid'},{permissions_json:JSON.stringify({Statement:{Effect:'Allow',Action:'s3:GetObject',Resource:'arn:aws:s3:::'+ 'a'.repeat(11000)}})}]){const result=build(extra);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});}
});
test('IAM bounds attachments and binds customer policies to the caller account',()=>{
 const customer='arn:aws:iam::123456789012:policy/application/ReadOnly',result=build({policy_arns:customer+', '+customer,permissions_boundary:customer});assert.equal(result.findings.length,0);assert.match(result.files['main.tf']!,/data.aws_caller_identity.current.account_id == "123456789012"/);assert.equal((result.files['main.tf']!.match(/toset\(/g)||[]).length,1);
 for(const extra of [{policy_arns:customer,permissions_boundary:customer.replace('123456789012','234567890123')},{policy_arns:'arn:aws:iam::123456789012:policy/'},{kind:'group',policy_arns:Array.from({length:11},(_,i)=>'arn:aws:iam::aws:policy/Policy'+i).join(',')}])assert.deepEqual(build(extra).files,{});
 for(const kind of ['group','policy'])assert.equal(build({kind,permissions_json:permission,permissions_boundary:'ignored'}).findings.length,0);
 assert.ok(build({policy_arns:'arn:aws:iam::123456789012:policy/${literal}/ReadOnly'}).files['main.tf']!.includes('$${literal}'));
});
