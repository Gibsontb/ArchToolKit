import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_SECRETS_SERVICE,AWS_KMS_SERVICE} from './aws-security-services.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const complete=(result:ReturnType<typeof AWS_KMS_SERVICE.build>)=>({...result,findings:result.findings??[],code:result.files['main.tf']??''});
const secret=(extra={})=>complete(AWS_SECRETS_SERVICE.build({...defaultValues(AWS_SECRETS_SERVICE),aws_region:'us-east-1',secret_name:'app/database',...extra},'secret'));
const key=(extra={})=>complete(AWS_KMS_SERVICE.build({...defaultValues(AWS_KMS_SERVICE),aws_region:'us-east-1',alias:'app/database',...extra},'key'));
test('Secrets Manager and KMS have their own service configuration forms',()=>{assert.equal(addServicesFor('aws').find(r=>r.id==='aws-secrets-manager')?.terraform[0],AWS_SECRETS_SERVICE);assert.equal(addServicesFor('aws').find(r=>r.id==='aws-key-management-service')?.terraform[0],AWS_KMS_SERVICE);assert.equal(secret().findings.filter(f=>f.severity==='error').length,0);assert.equal(key().findings.filter(f=>f.severity==='error').length,0);});
test('Secret contents remain a sensitive deployment input and rotation requires an initial version',()=>{
 assert.ok(!secret().code.includes('aws_secretsmanager_secret_version'));
 assert.ok(secret({rotation:'true',rotation_lambda:'arn:aws:lambda:us-east-1:123456789012:function:rotate'}).findings.some(f=>f.code==='aws.secrets.initial'));
 const result=secret({initial_version:'true',rotation:'true',rotation_lambda:'arn:aws:lambda:us-east-1:123456789012:function:rotate'});assert.equal(result.findings.filter(f=>f.severity==='error').length,0);assert.ok((result.files['variables.tf']??'').includes('sensitive = true'));assert.ok(result.code.includes('secret_string = var.initial_secret_string'));assert.ok(result.code.includes('ignore_changes = [secret_string]'));assert.ok(result.code.includes('aws_secretsmanager_secret_rotation'));
});
test('KMS usage determines the material type and supported rotation behavior',()=>{
 const signed=key({usage:'SIGN_VERIFY',signing_spec:'ECC_NIST_P256'});assert.equal(signed.findings.filter(f=>f.severity==='error').length,0);assert.ok(signed.code.includes('enable_key_rotation = false'));assert.ok(signed.code.includes('ECC_NIST_P256'));
 const hmac=key({usage:'GENERATE_VERIFY_MAC',hmac_spec:'HMAC_256'});assert.ok(hmac.code.includes('key_usage = "GENERATE_VERIFY_MAC"'));assert.ok(key({alias:'aws/managed'}).findings.some(f=>f.severity==='error'));assert.ok(key({policy_json:'{}'}).findings.some(f=>f.code==='aws.kms.policy'));assert.ok(key({deletion_days:0}).findings.some(f=>f.severity==='error'));
});

const statement={Effect:'Allow',Principal:{AWS:'arn:aws:iam::123456789012:root'},Action:'kms:*',Resource:'*'};
test('KMS policy parsing rejects ambiguous or malformed documents before export',()=>{
 const valid=key({multi_region:true,rotation:false,policy_json:JSON.stringify({Version:'2012-10-17',Statement:[{...statement,Sid:'Owner Ω'}]})});assert.deepEqual(valid.findings,[]);assert.match(valid.code,/multi_region = true/);assert.match(valid.code,/enable_key_rotation = false/);assert.ok(!valid.code.includes('Ω'));assert.ok(valid.code.includes('u03a9'));
 for(const policy_json of ['{"Statement":[],"Statement":[]}','{"Statement":[],"\\u0053tatement":[]}','{"Statement":NaN}','{"Statement":1e309}','{"Statement":[]}',JSON.stringify({Statement:[{...statement,Effect:['Allow']}]}),JSON.stringify({Statement:[{...statement,Principal:{}}]}),JSON.stringify({Statement:[{...statement,Action:undefined}]}),JSON.stringify({Statement:[{...statement,NotAction:'kms:Decrypt'}]}),JSON.stringify({Statement:[{...statement,Sid:'x'.repeat(33000)}]})]){
  const invalid=key({policy_json});assert.ok(invalid.findings.some(f=>f.code==='aws.kms.policy'));assert.deepEqual(invalid.files,{});
 }
 const notAction=key({policy_json:JSON.stringify({Statement:{...statement,Action:undefined,NotAction:'kms:Decrypt'}})});assert.deepEqual(notAction.findings,[]);
 for(const changed of [{multi_region:'unknown'},{rotation:'unknown'},{deletion_days:[7]},{description:'x'.repeat(8193)}]){const invalid=key(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'));assert.deepEqual(invalid.files,{});}
 assert.deepEqual(key({usage:'SIGN_VERIFY',rotation:'ignored-hidden'}).findings,[]);
});

test('Secret references and rotation preserve deployment-only values and reject invalid saved selections',()=>{
 const id='12345678-abcd-4bcd-8bcd-123456789abc',arn='arn:aws:kms:us-east-1:123456789012:key/'+id,lambda='arn:aws:lambda:us-east-1:123456789012:function:rotate:approved';
 for(const kms_key of [id,'mrk-'+'a'.repeat(32),'alias/application/secret',arn,'arn:aws:kms:us-east-1:123456789012:alias/application/secret'])assert.deepEqual(secret({kms_key}).findings,[]);
 const valid=secret({initial_version:true,rotation:true,rotation_lambda:' '+lambda+' ',kms_key:' '+arn+' '});assert.deepEqual(valid.findings,[]);assert.ok(valid.code.includes('rotation_lambda_arn = "'+lambda+'"'));assert.match(valid.files['variables.tf']!,/nullable = false/);assert.ok(!AWS_SECRETS_SERVICE.inputs.some(input=>['secret_string','secret_value','initial_secret_string'].includes(input.id)));
 for(const changed of [{initial_version:'unknown'},{rotation:'unknown'},{kms_key:arn.replace('us-east-1','eu-west-1')},{kms_key:arn.replace('arn:aws:','arn:aws-us-gov:')},{kms_key:'invalid-key'},{rotation:true,initial_version:true,rotation_lambda:lambda.replace('us-east-1','eu-west-1')},{rotation:true,initial_version:true,rotation_lambda:lambda,rotation_days:true},{recovery_days:[7]},{description:'x'.repeat(2049)}]){const invalid=secret(changed);assert.ok(invalid.findings.some(f=>f.severity==='error'));assert.deepEqual(invalid.files,{});}
 assert.deepEqual(secret({rotation:false,rotation_days:'ignored-hidden',rotation_lambda:'ignored-hidden'}).findings,[]);
});
