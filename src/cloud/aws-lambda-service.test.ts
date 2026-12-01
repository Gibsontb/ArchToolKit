import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_LAMBDA_SERVICE} from './aws-lambda-service.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const build=(extra={})=>{const result=AWS_LAMBDA_SERVICE.build({...defaultValues(AWS_LAMBDA_SERVICE),aws_region:'us-east-1',function_name:'app-function',role_arn:'arn:aws:iam::123456789012:role/app-function',s3_bucket:'app-code-storage',s3_key:'function.zip',...extra},'function');return {...result,findings:result.findings??[]};};
test('Lambda standalone form configures ZIP runtime without requiring a landing zone',()=>{
 assert.equal(addServicesFor('aws').find(row=>row.id==='aws-lambda')?.terraform[0],AWS_LAMBDA_SERVICE);const result=build();assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=Object.values(result.files).join('\n');for(const expected of ['aws_lambda_function','s3_key = "function.zip"','runtime = "python3.13"','aws_cloudwatch_log_group'])assert.ok(code.includes(expected),expected);assert.ok(!code.includes('var.landing_zone'));assert.ok(!result.files['main.tf']!.includes('vpc_config'));
});
test('Lambda image mode omits ZIP settings and validates regional artifacts',()=>{
 const result=build({package_type:'Image',image_uri:'123456789012.dkr.ecr.us-east-1.amazonaws.com/app:v1',s3_bucket:'',s3_key:''});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(!result.files['main.tf']!.includes('runtime ='));assert.ok(!result.files['main.tf']!.includes('s3_bucket'));
 assert.ok(build({package_type:'Image',image_uri:'123456789012.dkr.ecr.eu-west-1.amazonaws.com/app:v1'}).findings.some(f=>f.code==='aws.lambda.image-region'));
});
test('Lambda validates identity, network, resources and application variables',()=>{
 for(const extra of [{role_arn:''},{timeout_seconds:901},{vpc:'true',subnet_ids:''},{environment_json:'{"1BAD":"value"}'},{environment_json:'{"VALID":123}'},{aws_region:'us-gov-west-1'}])assert.ok(build(extra).findings.some(f=>f.severity==='error'));
 const result=build({vpc:'true',subnet_ids:'subnet-1234abcd,subnet-abcd1234',security_group_ids:'sg-1234abcd',environment_json:'{"APP_MODE":"test"}',reserved_concurrency:0});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(result.files['main.tf']!.includes('reserved_concurrent_executions = 0'));assert.ok(result.files['main.tf']!.includes('vpc_config'));
});
test('Lambda blocks malformed saved configuration and duplicate or reserved environment values',()=>{
 for(const extra of [{timeout_seconds:true},{timeout_seconds:null},{reserved_concurrency:false},{vpc:'invalid'},{log_days:45},{environment_json:'{"APP_MODE":"one","APP_MODE":"two"}'},{environment_json:'{"AWS_REGION":"us-east-1"}'},{environment_json:JSON.stringify({APP_MODE:'€'.repeat(1400)})},{s3_key:'x'.repeat(1025)},{handler:'bad handler'},{package_type:'Image',image_uri:'123456789012.dkr.ecr.us-east-1.amazonaws.com.cn/app:v1'},{package_type:'Image',image_uri:'123456789012.dkr.ecr-fips.us-east-1.amazonaws.com/app:v1'}]){const result=build(extra);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});}
 const literal=build({environment_json:'{"APP_PATH":"${literal}","NODE_OPTIONS":"--enable-source-maps"}',vpc:false,subnet_ids:'ignored'});assert.equal(literal.findings.length,0);assert.ok(literal.files['main.tf']!.includes('$${literal}'));assert.ok(literal.files['main.tf']!.includes('data.aws_caller_identity.current.account_id'));assert.ok(!literal.files['main.tf']!.includes('data "aws_subnet"'));
});
test('Lambda saved boolean VPC choice emits subnet checks and enforces API list bounds',()=>{
 const result=build({vpc:true,subnet_ids:'subnet-1234abcd',security_group_ids:'sg-1234abcd'});assert.equal(result.findings.length,0);assert.match(result.files['main.tf']!,/data "aws_subnet" "selected"/);assert.match(result.files['main.tf']!,/subnet.ipv6_native/);
 assert.deepEqual(build({vpc:true,subnet_ids:'subnet-1234abcd',security_group_ids:Array.from({length:6},(_,i)=>'sg-'+i.toString(16).padStart(8,'0')).join(',')}).files,{});
 assert.equal(build({package_type:'Image',image_uri:'234567890123.dkr.ecr.us-east-1.amazonaws.com/application/nested@sha256:'+'a'.repeat(64),runtime:'ignored',handler:'ignored'}).findings.length,0);
});
