import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_DYNAMODB_SERVICE,AWS_ECR_SERVICE} from './aws-data-services.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const complete=(result:ReturnType<typeof AWS_ECR_SERVICE.build>)=>({...result,findings:result.findings??[],code:result.files['main.tf']??''});
const db=(extra={})=>complete(AWS_DYNAMODB_SERVICE.build({...defaultValues(AWS_DYNAMODB_SERVICE),aws_region:'us-east-1',table_name:'app-data',partition_key:'pk',...extra},'table'));
const ecr=(extra={})=>complete(AWS_ECR_SERVICE.build({...defaultValues(AWS_ECR_SERVICE),aws_region:'us-east-1',repository_name:'team/application',...extra},'repo'));
test('DynamoDB and ECR select their own dedicated setup forms',()=>{
 assert.equal(addServicesFor('aws').find(r=>r.id==='amazon-dynamodb')?.terraform[0],AWS_DYNAMODB_SERVICE);assert.equal(addServicesFor('aws').find(r=>r.id==='amazon-elastic-container-registry')?.terraform[0],AWS_ECR_SERVICE);assert.equal(db().findings.filter(f=>f.severity==='error').length,0);assert.equal(ecr().findings.filter(f=>f.severity==='error').length,0);
});
test('DynamoDB index key definitions are deduplicated and type conflicts block export',()=>{
 const result=db({sort_key:'sk',indexes:'by-customer | customer | S | sk | S | ALL |  | ',ttl_attribute:'expires',stream:'NEW_AND_OLD_IMAGES'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=result.code;assert.ok(code.includes('global_secondary_index'));assert.equal((code.match(/name = "sk"/g)??[]).length,1);assert.ok(code.includes('stream_enabled = true'));assert.ok(code.includes('attribute_name = "expires"'));assert.ok(!code.includes('read_capacity ='));
 assert.ok(db({indexes:'by-customer | pk | N |  |  | ALL |  | '}).findings.some(f=>f.code==='aws.dynamodb.key-conflict'));
 assert.ok(db({billing_mode:'PROVISIONED',read_capacity:0}).findings.some(f=>f.severity==='error'));
});
test('DynamoDB provisioned capacity and customer encryption reach configuration',()=>{
 const result=db({billing_mode:'PROVISIONED',read_capacity:10,write_capacity:5,indexes:'by-customer | customer | S |  |  | KEYS_ONLY | 2 | 3',encryption:'customer',kms_key:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok(result.code.includes('read_capacity = 10'));assert.ok(result.code.includes('kms_key_arn'));
});
test('ECR lifecycle and encryption options produce an image repository only',()=>{
 const result=ecr({keep_tagged:10,tag_prefix:'build-',untagged_days:30,encryption:'KMS',kms_key:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=result.code;for(const expected of ['image_tag_mutability = "IMMUTABLE"','force_delete = false','aws_ecr_lifecycle_policy','encryption_type = "KMS"'])assert.ok(code.includes(expected),expected);assert.ok(!code.includes('aws_ecs_service'));assert.ok(ecr({keep_tagged:3,tag_prefix:''}).findings.some(f=>f.code==='aws.ecr.prefix'));
});

test('ECR supports GovCloud dual-layer KMS and rejects invalid saved lifecycle/key choices',()=>{
 const key='arn:aws-us-gov:kms:us-gov-west-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc';
 const gov=ecr({aws_region:'us-gov-west-1',encryption:'KMS_DSSE',kms_key:key});assert.deepEqual(gov.findings,[]);assert.match(gov.code,/encryption_type = "KMS_DSSE"/);assert.ok(gov.code.includes(key));
 for(const changed of [{encryption:'KMS_DSSE'},{encryption:'KMS',kms_key:key},{encryption:'KMS',kms_key:'arn:aws:kms:us-east-1:123456789012:key/abc'},{keep_tagged:true,tag_prefix:'build-'},{untagged_days:' '},{force_delete:'maybe'},{scan_on_push:'maybe'},{aws_region:'unknown'}]){const invalid=ecr(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'));assert.deepEqual(invalid.files,{});}
 const flags=ecr({force_delete:true,scan_on_push:false,encryption:'AES256',kms_key:'ignored-hidden-value'});assert.deepEqual(flags.findings,[]);assert.match(flags.code,/force_delete = true/);assert.match(flags.code,/scan_on_push = false/);assert.ok(!flags.code.includes('ignored-hidden-value'));
});

test('DynamoDB validates saved capacity, retention and key location before export',()=>{
 const key='arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc';
 for(const changed of [{billing_mode:'PROVISIONED',read_capacity:true},{billing_mode:'PROVISIONED',write_capacity:' '},{pitr:'unknown'},{deletion_protection:'unknown'},{encryption:'customer',kms_key:key.replace('us-east-1','eu-west-1')},{encryption:'customer',kms_key:key.replace('arn:aws:','arn:aws-us-gov:')},{encryption:'customer',kms_key:'arn:aws:kms:us-east-1:123456789012:key/abc'},{ttl_attribute:'x'.repeat(256)},{indexes:'by-customer | customer | S | | | ALL | | | ignored'}]){const invalid=db(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'),JSON.stringify(changed));assert.deepEqual(invalid.files,{});}
 const onDemand=db({billing_mode:'PAY_PER_REQUEST',read_capacity:'ignored',write_capacity:true,pitr:false,deletion_protection:false,encryption:'customer',kms_key:' '+key+' '});assert.deepEqual(onDemand.findings,[]);assert.match(onDemand.code,/deletion_protection_enabled = false/);assert.match(onDemand.code,/point_in_time_recovery \{ enabled = false/);assert.ok(onDemand.code.includes('kms_key_arn = "'+key+'"'));assert.ok(!onDemand.code.includes('read_capacity ='));
});
