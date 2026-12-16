import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreCognitoPolicySettings} from './aws-cognito-raw-expert.ts';
import {stripSecrets} from '../kit/settings-file.ts';
test('public policy values survive without restoring credentials or unknown password keys',()=>{
 const original={'b.password_policy':'true','r.password_policy.minimum_length':'14','r.password_policy.password_history_size':'5','r.password_policy.require_symbols':'false','r.password':'DO_NOT_SAVE','r.password_policy.custom_password':'DO_NOT_SAVE','r.password_policy.temporary_password_validity_days':'DO_NOT_SAVE'};
 const scrubbed=stripSecrets(original) as typeof original;
 const restored=restoreCognitoPolicySettings('res_aws_cognito_user_pool',original,scrubbed);
 assert.equal(restored['b.password_policy'],'true');assert.equal(restored['r.password_policy.minimum_length'],'14');assert.equal(restored['r.password_policy.password_history_size'],'5');assert.equal(restored['r.password_policy.require_symbols'],'false');
 for(const key of ['r.password','r.password_policy.custom_password','r.password_policy.temporary_password_validity_days'])assert.equal(restored[key],undefined);
 assert.deepEqual(restoreCognitoPolicySettings('res_aws_cognito_user',original,scrubbed),scrubbed);
 assert.equal(original['r.password'],'DO_NOT_SAVE');
});
test('client token duration units survive while token material and invalid units stay stripped',()=>{
 const original={'r.token_validity_units.access_token':'minutes','r.token_validity_units.id_token':'hours','r.token_validity_units.refresh_token':'days','r.access_token':'DO_NOT_SAVE','r.refresh_token':'DO_NOT_SAVE'};
 const restored=restoreCognitoPolicySettings('res_aws_cognito_user_pool_client',original,stripSecrets(original) as typeof original);
 assert.equal(restored['r.token_validity_units.access_token'],'minutes');assert.equal(restored['r.token_validity_units.id_token'],'hours');assert.equal(restored['r.token_validity_units.refresh_token'],'days');
 assert.equal(restored['r.access_token'],undefined);assert.equal(restored['r.refresh_token'],undefined);
 assert.equal(restoreCognitoPolicySettings('res_aws_cognito_user_pool_client',{'r.token_validity_units.access_token':'DO_NOT_SAVE'}, {})['r.token_validity_units.access_token'],undefined);
});
