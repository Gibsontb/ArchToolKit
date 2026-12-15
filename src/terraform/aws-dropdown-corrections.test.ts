import {it} from 'node:test';import assert from 'node:assert/strict';import {resourceBlueprint} from './schema-blueprints.ts';
it('suggests provider values rather than argument names for five audited AWS raw forms',()=>{
 for(const [type,field,expected]of[
  ['aws_cognito_user_pool','mfa_configuration',['OFF','ON','OPTIONAL']],
  ['aws_cloudfront_cache_policy','parameters_in_cache_key_and_forwarded_to_origin.headers_config.header_behavior',['none','whitelist']],
  ['aws_bedrockagent_agent_action_group','action_group_executor.custom_control',['RETURN_CONTROL']],
 ]as const){const input=resourceBlueprint(type,'res').inputs.find(i=>i.id==='r.'+field);assert.deepEqual(input?.options?.map(o=>o.value),expected);}
 for(const [type,field]of[['aws_appsync_source_api_association','source_api_arn'],['aws_appsync_source_api_association','merged_api_arn'],['aws_appsync_source_api_association','source_api_id'],['aws_appsync_source_api_association','merged_api_id'],['aws_dx_bgp_peer','bgp_asn_long']]as const){const input=resourceBlueprint(type,'res').inputs.find(i=>i.id==='r.'+field);assert.equal(input?.control,'text');assert.equal(input?.options,undefined);}
});
