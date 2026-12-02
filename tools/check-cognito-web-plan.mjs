/** Local native plans only. No authentication, AWS calls or deployment. */
import assert from 'node:assert/strict';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_COGNITO_SERVICE as blueprint} from '../src/cloud/aws-cognito-service.ts';
import {runMockServicePlans} from './mock-service-plans.mjs';
const cases=[];
for(const region of ['us-east-1','us-west-2','us-gov-west-1'])for(const registration of ['admin','self'])for(const mfa of ['ON','OFF']){
 const upper=registration==='self',password=upper?99:12,access=upper?1440:5,refresh=upper?3650:1;
 const callback=upper?'http://[::1]:3000/callback':'https://app.example.com/callback?route=%2Fapproved';
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application-auth',domain:'application-signin-123456789012',registration,mfa,password,access,refresh,callbacks:callback,logout:'https://app.example.com/logout'});
 assert.deepEqual(result.findings,[]);
 cases.push({id:region+'-'+registration+'-'+mfa,files:result.files,tests:`mock_provider "aws" { override_during = plan }
run "public_code_sign_in" {
 command = plan
 assert {
  condition = aws_cognito_user_pool.configured.user_pool_tier == "LITE" && aws_cognito_user_pool.configured.deletion_protection == "ACTIVE" && aws_cognito_user_pool.configured.mfa_configuration == "${mfa}"
  error_message = "Pool tier, protection and selected MFA must remain exact."
 }
 assert {
  condition = aws_cognito_user_pool.configured.admin_create_user_config[0].allow_admin_create_user_only == ${registration==='admin'} && aws_cognito_user_pool.configured.password_policy[0].minimum_length == ${password}
  error_message = "Registration and password selections changed."
 }
 assert {
  condition = aws_cognito_user_pool_domain.configured.managed_login_version == 1 && aws_cognito_user_pool_client.configured.generate_secret == false && aws_cognito_user_pool_client.configured.allowed_oauth_flows == toset(["code"])
  error_message = "Require classic UI and secretless code-only client."
 }
 assert {
  condition = aws_cognito_user_pool_client.configured.callback_urls == toset([${JSON.stringify(callback)}]) && aws_cognito_user_pool_client.configured.default_redirect_uri == ${JSON.stringify(callback)} && aws_cognito_user_pool_client.configured.logout_urls == toset(["https://app.example.com/logout"])
  error_message = "Approved callback and logout URIs changed."
 }
 assert {
  condition = aws_cognito_user_pool_client.configured.access_token_validity == ${access} && aws_cognito_user_pool_client.configured.id_token_validity == ${access} && aws_cognito_user_pool_client.configured.refresh_token_validity == ${refresh} && aws_cognito_user_pool_client.configured.token_validity_units[0].access_token == "minutes" && aws_cognito_user_pool_client.configured.token_validity_units[0].refresh_token == "days"
  error_message = "Token values or units changed."
 }
}
`});
}
runMockServicePlans('cognito-web',cases);
