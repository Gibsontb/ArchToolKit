import{test}from'node:test';
import assert from'node:assert/strict';
import{apiOwnerVariables,apiRestBlocks}from'./aws-new-api-rest-blocks.ts';
import{apiLoggingPreflight,API_LOGGING_PREREQUISITE_GUIDE}from'./aws-new-api-logging-prerequisite.ts';
import{renderFile}from'../terraform/hcl.ts';

test('REST pairing requires owner choices, scopes invocation and never owns regional Account',()=>{
 const blocks=apiRestBlocks('application','prod','var.landing_zone','{}'),text=renderFile(blocks),vars=blocks.filter(b=>b.type==='variable');
 assert.equal(vars.length,5);for(const block of vars)assert.equal(block.attributes?.some(a=>a.name==='default'),false);
 for(const name of Object.values(apiOwnerVariables('application')))assert.ok(vars.some(b=>b.labels?.[0]===name));
 assert.match(text,/AWS_IAM/);assert.match(text,/sigv4/);assert.match(text,/security=/);assert.match(text,/source_account/);assert.match(text,/\/prod\/\$\{var.application_api_method\}/);
 assert.match(text,/aws_api_gateway_rest_api_policy/);assert.match(text,/ArnNotEquals/);assert.match(text,/TLS_1_2/);assert.match(text,/data_trace_enabled\s*= false/);assert.match(text,/sampled_requests_enabled\s*= false/);
 assert.doesNotMatch(text,/aws_api_gateway_account|apigatewayv2|authorization = "NONE"|sample\.zip/);
 assert.match(text,/aws_api_gateway_stage.api.arn/);assert.match(text,/aws_lambda_function.function.invoke_arn/);
});
test('regional logging preflight is read-only, optional bootstrap explicitly separate',()=>{
 const source=apiLoggingPreflight();assert.match(source,/get_caller_identity/);assert.match(source,/get_account/);assert.doesNotMatch(source,/update_account|create_role|attach_role_policy/);
 assert.match(API_LOGGING_PREREQUISITE_GUIDE,/not an automatic CI step/);assert.match(API_LOGGING_PREREQUISITE_GUIDE,/not a compare-and-set/);assert.match(API_LOGGING_PREREQUISITE_GUIDE,/never import the same regional Account singleton into both environment states/);
});

