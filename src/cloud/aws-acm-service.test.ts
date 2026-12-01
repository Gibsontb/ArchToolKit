import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_ACM_SERVICE } from './aws-acm-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_ACM_SERVICE), aws_region: 'us-east-1', domain: '*.example.com', alternatives: 'example.com,api.example.com,example.com', zone: 'Z123456789' };

test('ACM wires DNS issuance, groups wildcard/apex records and waits for validation', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'aws-certificate-manager')?.terraform[0], AWS_ACM_SERVICE);
  const result = AWS_ACM_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  const code = result.files['main.tf']!;
  assert.match(code, /validation_method\s+= "DNS"/);
  assert.match(code, /private_zone\s+= false/);
  assert.match(code, /for_each\s+= toset\(\["example.com","api.example.com"\]\)/);
  assert.match(code, /option.resource_record_value if trimprefix/);
  assert.match(code, /trimprefix\(option.domain_name, "\*\."\)/);
  assert.match(code, /allow_overwrite\s+= false/);
  assert.match(code, /create_before_destroy\s+= true/);
  assert.match(code, /resource "aws_acm_certificate_validation"/);
  assert.match(result.files['outputs.tf']!, /validated_certificate_arn/);
});

test('ACM blocks malformed saved values and regions before exporting',()=>{
 for(const extra of [{aws_region:'unknown'},{domain:true},{alternatives:42},{zone:true},{algorithm:false},{domain:'127.0.0.1'},{alternatives:Array.from({length:10},(_,i)=>'host'+i+'.example.com').join(',')}]){
 const result=AWS_ACM_SERVICE.build({...values,...extra} as typeof values);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});
 }
});

test('ACM normalizes requested names into stable deduplicated DNS resource keys',()=>{
 const result=AWS_ACM_SERVICE.build({...values,domain:'  *.EXAMPLE.COM ',alternatives:'EXAMPLE.COM,example.com,API.Example.com'});assert.deepEqual(result.findings,[]);const code=result.files['main.tf']!;assert.match(code,/for_each\s+= toset\(\["example.com","api.example.com"\]\)/);assert.match(code,/!self.private_zone/);assert.doesNotMatch(code,/for_each\s+=.*domain_validation_options/);assert.match(result.files['SERVICE-SETUP.md']!,/certificate transparency/);
});

test('ACM rejects invalid primary/SAN domains, hosted zones and algorithms', () => {
  const result = AWS_ACM_SERVICE.build({ ...values, domain: '*.*.example.com', alternatives: '127.0.0.1', zone: 'example.com', algorithm: 'invalid' });
  for (const path of ['domain', 'alternatives', 'zone', 'algorithm']) assert.ok(result.findings.some(finding => finding.path === path), path);
});
