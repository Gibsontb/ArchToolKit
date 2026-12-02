import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_DSQL_SERVICE as blueprint} from './aws-dsql-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'reviewed-database',account:'123456789012',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:'subnet-12345678,subnet-abcdef12',clients:'sg-12345678',role:'arn:aws:iam::123456789012:role/application'};
test('DSQL creates protected customer-key single-Region cluster and actual cell-service endpoint without implicit SQL/policy grants',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-aurora-dsql')?.terraform[0],blueprint);
  const result=blueprint.build(values);assert.deepEqual(result.findings,[]);
  assert.match(result.files['main.tf']!,/deletion_protection_enabled\s+= true/);assert.match(result.files['main.tf']!,/aws_dsql_cluster.configured.vpc_endpoint_service_name/);
  assert.match(result.files['main.tf']!,/private_dns_enabled\s+= true/);assert.match(result.files['main.tf']!,/from_port\s+= 5432/);
  assert.doesNotMatch(result.files['main.tf']!,/resource "aws_iam_role_policy"|multi_region_properties|0\.0\.0\.0\/0|local-exec/);
  assert.match(result.files['main.tf']!,/resource "aws_dsql_cluster_policy" "network_boundary"/);
  assert.match(result.files['main.tf']!,/bypass_policy_lockout_safety_check\s+= false/);
  assert.match(result.files['versions.tf']!,/>= 6\.74\.0, < 7\.0\.0/);
  assert.match(result.files['main.tf']!,/Resource = aws_dsql_cluster\.configured\.arn/);
  assert.match(result.files['main.tf']!,/"aws:SourceVpce" = aws_vpc_endpoint\.connection\.id/);
  assert.doesNotMatch(result.files['main.tf']!,/kind = "raw"/);
  assert.match(result.files['AUTHORIZE-REVIEW.sql']!,/AWS IAM GRANT app_user TO 'arn:aws:iam::123456789012:role\/application'/);
  assert.doesNotMatch(result.files['INSPECT.py']!,/put_cluster_policy\(|generate_db_connect|psycopg|execute\(/);
  assert.match(result.files['CHECK-CONNECTION.py']!,/confirm-approved-connect/);assert.match(result.files['CHECK-CONNECTION.py']!,/sslmode='verify-full'/);
  assert.doesNotMatch(result.files['CHECK-CONNECTION.py']!,/generate_db_connect_admin_auth_token|CREATE |INSERT |UPDATE |DELETE /);
});
test('DSQL rejects unavailable region, wrong owner key/role and unsafe SQL/network identifiers',()=>{
  for(const [key,value]of Object.entries({aws_region:'us-west-1',name:'bad name',account:'bad',kms:'alias/aws',subnets:'subnet-12345678,subnet-12345678',clients:'0.0.0.0/0',role:'arn:aws:iam::000000000000:role/application',db_role:'admin',schema:'x;DROP SCHEMA public'}))assert.ok(blueprint.build({...values,[key]:value}).findings.some(f=>f.path===key),key);
  for(const aws_region of ['us-east-2','us-west-2'])assert.deepEqual(blueprint.build({...values,aws_region,kms:values.kms.replace('us-east-1',aws_region)}).findings,[]);
});

test('DSQL blocks every artifact for malformed saved values and noncanonical key or role identifiers',()=>{
  for(const field of ['aws_region','name','account','kms','subnets','clients','role','db_role','schema'])for(const value of [[],{},true,123,null]){
    const result=blueprint.build({...values,[field]:value} as never);
    assert.ok(result.findings.some(f=>f.path===field),field);
    assert.deepEqual(result.files,{},field);
  }
  for(const override of [
    {kms:values.kms.toUpperCase()},
    {kms:values.kms.replace('4bcd-8bcd','abcd-abcd')},
    {role:'arn:aws:iam::123456789012:role/'+'a'.repeat(65)},
    {role:'arn:aws:iam::123456789012:role/'+'a'.repeat(512)+'/application'},
    {role:values.role+'/'},
  ])assert.deepEqual(blueprint.build({...values,...override}).files,{});
  assert.deepEqual(blueprint.build({...values,role:'arn:aws:iam::123456789012:role/team/'+'a'.repeat(64)}).findings,[]);
});
