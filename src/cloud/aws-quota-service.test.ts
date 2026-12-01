import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_QUOTA_SERVICE as blueprint,EC2_QUOTA_PROFILES} from './aws-quota-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',desired:'256',approved:'true'};
test('Quota target preserves each documented vCPU family/purchasing code across four commercial control regions',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='service-quotas')?.terraform[0],blueprint);
  assert.equal(Object.keys(EC2_QUOTA_PROFILES).length,18);
  assert.equal(new Set(Object.values(EC2_QUOTA_PROFILES).map(p=>p.code)).size,18);
  assert.equal(EC2_QUOTA_PROFILES['ondemand-inf'].code,'L-1945791B');
  assert.equal(EC2_QUOTA_PROFILES['spot-inf'].code,'L-B5D1601B');
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const profile of Object.keys(EC2_QUOTA_PROFILES)as (keyof typeof EC2_QUOTA_PROFILES)[]){
    const result=blueprint.build({...values,aws_region,profile});assert.deepEqual(result.findings,[]);
    const config=JSON.parse(result.files['QUOTA-CONFIG.json']!);assert.equal(config.code,EC2_QUOTA_PROFILES[profile].code);assert.equal(config.desired,256);
    assert.match(result.files['main.tf']!,new RegExp('quota_code\\s+= "'+config.code+'"'));
    assert.ok(result.files['INSPECT.py']!.includes('"'+profile+'":"'+config.code+'"'));
    assert.match(result.files['main.tf']!,/data "aws_servicequotas_service_quota"/);assert.match(result.files['main.tf']!,/adjustable.*global_quota/);assert.match(result.files['main.tf']!,/>= data\.aws_servicequotas_service_quota\.current\.value/);assert.match(result.files['main.tf']!,/prevent_destroy\s+= true/);assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= false/);
    assert.doesNotMatch(result.files['main.tf']!,/aws_instance|aws_ec2_capacity_reservation|local-exec|aws_iam/);
    assert.doesNotMatch(result.files['INSPECT.py']!,/\.request_service_quota_increase\(|\.run_instances\(|\.create_case\(/);
  }
});
test('Quota requests require explicit owner, regional profile and valid whole-vCPU target',()=>{
  const approval=blueprint.inputs.find(input=>input.id==='approved');assert.ok(approval && 'hint' in approval);assert.match(approval.label,/service-linked role/);assert.match(approval.hint!,/AWSServiceRoleForServiceQuotas/);
  const guide=Object.values(blueprint.build(values).files).find(content=>content.includes('# Regional EC2 family quota target'))!;
  assert.match(guide,/iam:CreateServiceLinkedRole restricted to servicequotas\.amazonaws\.com/);assert.match(guide,/inspector does not inspect that role or prove effective IAM permissions/);
  for(const bad of [{desired:''},{desired:'0'},{desired:'1.5'},{desired:'1000000001'},{profile:'gpu'},{account:'123'},{aws_region:'us-gov-west-1'},{aws_region:'eu-west-1'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
