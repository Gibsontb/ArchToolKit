import{test}from'node:test';import assert from'node:assert/strict';
import{stripSecrets}from'../kit/settings-file.ts';import type{BlueprintValues}from'../kit/blueprint.ts';import{restoreApiKeyPolicySettings}from'./aws-api-key-policy-settings.ts';
test('only the exact public Method Boolean is restored after credential scrubbing, including false',()=>{
 for(const[id,key]of[['res_aws_api_gateway_method','r.api_key_required'],['cfn:AWS::ApiGateway::Method','ApiKeyRequired']]as const)for(const value of['true','false']){
  const original={[key]:value,'r.api_key':'SYNTHETIC_SECRET','r.access_token':'SYNTHETIC_TOKEN',name:'public'};
  const scrubbed=stripSecrets(original)as BlueprintValues,result=restoreApiKeyPolicySettings(id,original,scrubbed);
  assert.equal(result[key],value);assert.equal(result['r.api_key'],undefined);assert.equal(result['r.access_token'],undefined);assert.equal(result.name,'public');assert.equal(scrubbed[key],undefined);assert.equal(original['r.api_key'],'SYNTHETIC_SECRET');
 }
});
test('invalid expressions, opaque JSON and unrelated blueprint fields are never restored',()=>{
 for(const value of['TRUE','1','var.policy','{"value":true}','{{ policy }}',''])assert.deepEqual(restoreApiKeyPolicySettings('res_aws_api_gateway_method',{'r.api_key_required':value},{}),{});
 assert.deepEqual(restoreApiKeyPolicySettings('res_aws_api_gateway_api_key',{'r.api_key_required':'true'},{}),{});
 assert.deepEqual(restoreApiKeyPolicySettings(undefined,{ApiKeyRequired:'true'},{}),{});
 assert.deepEqual(restoreApiKeyPolicySettings('res_aws_api_gateway_method',{ApiKeyRequired:'true'},{}),{});
});
