import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_AUTOSCALING_SERVICE } from './aws-autoscaling-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_AUTOSCALING_SERVICE), aws_region: 'us-east-1', name: 'application', template: 'lt-0123456789abcdef0', subnets: 'subnet-0123456789abcdef0,subnet-0123456789abcdef1' };

test('EC2 Auto Scaling exports pinned launch-template scaling with rolling recovery', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-ec2-auto-scaling')?.terraform[0], AWS_AUTOSCALING_SERVICE);
  const result = AWS_AUTOSCALING_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  const code = result.files['main.tf']!;
  assert.match(code, /version\s+= "1"/);
  assert.match(code, /ASGAverageCPUUtilization/);
  assert.match(code, /ignore_changes\s+= \[desired_capacity\]/);
  assert.match(code, /auto_rollback\s+= true/);
  assert.match(code, /max_healthy_percentage\s+= 190/);
  const min=Number(/min_healthy_percentage\s+= (\d+)/.exec(code)![1]),max=Number(/max_healthy_percentage\s+= (\d+)/.exec(code)![1]);
  assert.ok(min>=0&&min<=100&&max>=100&&max<=200&&max-min<=100,'AWS refresh healthy bounds must differ by at most 100 percentage points');
  const manual = AWS_AUTOSCALING_SERVICE.build({ ...values, tracking: false, minimum: 0, desired: 0 });
  assert.deepEqual(manual.findings, []);
  assert.doesNotMatch(manual.files['main.tf']!, /aws_autoscaling_policy|ignore_changes/);
});

test('EC2 Auto Scaling checks capacity order, target groups and CPU scale-from-zero', () => {
  const invalid = AWS_AUTOSCALING_SERVICE.build({ ...values, health: 'ELB', minimum: 0, desired: 5, maximum: 4, version: '' });
  for (const path of ['targets', 'minimum', 'desired', 'version']) assert.ok(invalid.findings.some(finding => finding.path === path), path);
  assert.deepEqual(invalid.files,{});
  const target = AWS_AUTOSCALING_SERVICE.build({ ...values, health: 'ELB', targets: 'arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/app/0123456789abcdef' });
  assert.deepEqual(target.findings, []);
  assert.match(target.files['main.tf']!, /target_type == "instance"/);
});

test('Auto Scaling refuses malformed saved capacity and tracking values without deployable files',()=>{
  for(const key of ['version','minimum','desired','maximum','warmup','cpu'])for(const value of [true,false,null,undefined,' ',NaN,Infinity,1.5]){
    const result=AWS_AUTOSCALING_SERVICE.build({...values,[key]:value} as any);
    assert.ok(result.findings.some(finding=>finding.path===key),key+' '+String(value));
    assert.deepEqual(result.files,{});
  }
  for(const changed of [{tracking:'maybe'},{aws_region:'unknown'},{template:'$Latest'},{health:'UNKNOWN'},{targets:'arn:aws:elasticloadbalancing:eu-west-1:123456789012:targetgroup/app/0123456789abcdef'}]){
    const result=AWS_AUTOSCALING_SERVICE.build({...values,...changed});assert.ok(result.findings.length);assert.deepEqual(result.files,{});
  }
  const result=AWS_AUTOSCALING_SERVICE.build({...values,tracking:false,minimum:'0',desired:'0',maximum:'1',warmup:'0',cpu:'unused'});
  assert.deepEqual(result.findings,[]);assert.doesNotMatch(result.files['main.tf']!,/aws_autoscaling_policy/);
  assert.match(result.files['SERVICE-SETUP.md']!,/SSM parameter AMI alias/);
});
