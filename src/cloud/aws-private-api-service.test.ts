import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_PRIVATE_API_SERVICE } from './aws-private-api-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_PRIVATE_API_SERVICE), aws_region: 'us-east-1', name: 'application-private-api', function: 'arn:aws:lambda:us-east-1:123456789012:function:application', endpoints: 'vpce-0123456789abcdef0', roles: 'arn:aws:iam::123456789012:role/Application' };
test('Private REST Lambda API applies IAM plus explicit endpoint and principal deny boundaries', () => {
  assert.ok(addServicesFor('aws').find(row => row.id === 'amazon-api-gateway')?.terraform.includes(AWS_PRIVATE_API_SERVICE));
  const result = AWS_PRIVATE_API_SERVICE.build(values), main = result.files['main.tf']!;
  assert.deepEqual(result.findings, []);
  assert.match(main, /types\s+= \["PRIVATE"\]/);
  assert.match(main, /authorization\s+= "AWS_IAM"/);
  assert.match(main, /aws:SourceVpce/);
  assert.match(main, /aws:PrincipalArn/);
  assert.match(main, /ArnNotEquals/);
  assert.equal((main.match(/Effect = "Deny"/g) ?? []).length, 2);
  assert.match(main, /private_dns_enabled/);
  assert.match(main, /type\s+= "AWS_PROXY"/);
  assert.match(result.files['outputs.tf']!, /caller_policy_json/);
  assert.match(result.files['outputs.tf']!, /prod\/GET\/service/);
});
test('Private REST API pins Lambda qualifier and redeploys integration/policy changes', () => {
  const result = AWS_PRIVATE_API_SERVICE.build({ ...values, alias: 'release', method: 'POST', path: 'orders', access_log: 'arn:aws:logs:us-east-1:123456789012:log-group:/application/api-access' });
  assert.deepEqual(result.findings, []);
  const main = result.files['main.tf']!;
  assert.match(main, /qualified_invoke_arn/);
  assert.match(main, /qualifier\s+= "release"/);
  assert.match(main, /sha1\(jsonencode/);
  assert.match(main, /aws_api_gateway_rest_api_policy.configured.policy/);
  assert.match(main, /extendedRequestId/);
  assert.match(main, /data_trace_enabled\s+= false/);
});
test('Private REST API rejects unbounded identities, public endpoint IDs and malformed routing', () => {
  for (const [key, value] of Object.entries({ roles: '*', endpoints: 'public', function: 'arn:aws:lambda:us-west-2:123456789012:function:application', path: '{proxy+}', method: 'ANY', stage: 'bad/stage', rate: 0, burst: 0, alias: '$LATEST', access_log: 'invalid' })) assert.ok(AWS_PRIVATE_API_SERVICE.build({ ...values, [key]: value }).findings.some(finding => finding.path === key), key);
});

test('Private REST API blocks malformed imports without throwing or emitting files',()=>{
 for(const extra of [{aws_region:'['},{rate:true},{burst:true},{roles:42},{alias:true},{alias:'0'},{alias:'01'},{roles:'arn:aws:iam::123456789012:role/path/'},{roles:'arn:aws:iam::123456789012:role/'+ 'a'.repeat(65)},{function:true}]){
 const result=AWS_PRIVATE_API_SERVICE.build({...values,...extra} as typeof values);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});
 }
});

test('Private REST API retains cross-account callers and stage-scoped qualified invocation',()=>{
 const result=AWS_PRIVATE_API_SERVICE.build({...values,roles:'arn:aws:iam::234567890123:role/path/Application',alias:'12',rate:1.5,stage:'pilot'});assert.deepEqual(result.findings,[]);const code=result.files['main.tf']!;assert.match(code,/source_account\s+= data.aws_caller_identity.current.account_id/);assert.match(code,/execution_arn}\/pilot\/GET\/service/);assert.match(code,/account_id == "123456789012"/);assert.match(code,/234567890123:role\/path\/Application/);assert.match(code,/throttling_rate_limit\s+= 1.5/);
});
