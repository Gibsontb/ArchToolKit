import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_COMPUTEOPTIMIZER_SERVICE as blueprint} from './aws-computeoptimizer-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',instance:'i-0123456789abcdef0',approved:'true'};
test('Compute Optimizer scopes baseline/paid-enhanced history to one existing standalone instance without enrollment/resize',()=>{
  assert.equal(addServicesFor('aws').find(s=>s.id==='aws-compute-optimizer')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const history of ['baseline','enhanced']){
    const r=blueprint.build({...values,aws_region,history});assert.deepEqual(r.findings,[]);const main=r.files['main.tf']!;
    assert.match(main,/resource_type\s+= "Ec2Instance"/);assert.match(main,/name\s+= "ResourceArn"/);assert.match(main,new RegExp('arn:aws:ec2:'+aws_region+':123456789012:instance/i-0123456789abcdef0'));
    assert.match(main,new RegExp('enhanced_infrastructure_metrics\\s+= "'+(history==='enhanced'?'Active':'Inactive')+'"'));assert.match(main,new RegExp('look_back_period\\s+= "DAYS_'+(history==='enhanced'?'93':'14')+'"'));
    assert.match(main,/aws:autoscaling:groupName/);assert.match(main,/prevent_destroy = true/);assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= false/);
    assert.doesNotMatch(main,/aws_computeoptimizer_enrollment_status|aws_iam_|resource "aws_instance"|local-exec|savings_estimation_mode|inferred_workload_types/);
    assert.doesNotMatch(r.files['INSPECT.py']!,/update_enrollment_status\(|put_recommendation_preferences\(|modify_instance_attribute\(|get_ec2_instance_recommendations\(/);
  }
});
test('Compute Optimizer rejects unqualified transport region, broad scope and missing owner approval',()=>{
  for(const bad of [{aws_region:'us-gov-west-1'},{aws_region:'eu-west-1'},{instance:'*'},{instance:'asg-production'},{account:'123'},{history:'all'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
