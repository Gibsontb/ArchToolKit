import { test } from 'node:test';
import assert from 'node:assert/strict';
import { awsProjectTerraformDirs } from './project-execution-targets.ts';
test('combined AWS execution routes original stable identities to canonical prod, never altered nonprod copies',()=>{
  const stacks=[{platform:'aws',env:'test',dir:'apps/aws/test'},{platform:'aws',env:'prod',dir:'apps/aws/prod'}];
  const files={'apps/aws/prod/01-compute.tf':'locals { mig_vms = {} }\natk_item = "w-0"\natk_item = "w-1"','apps/aws/test/01-compute.tf':'locals { mig_vms = {} }'};
  assert.deepEqual(awsProjectTerraformDirs(['w-0','w-1'],stacks,files),{'w-0':'apps/aws/prod','w-1':'apps/aws/prod'});
  assert.throws(()=>awsProjectTerraformDirs(['w-0'],stacks.slice(0,1),files),/canonical prod/);
  assert.throws(()=>awsProjectTerraformDirs(['unknown'],stacks,files),/absent/);
  assert.throws(()=>awsProjectTerraformDirs(['w-0'],stacks,{}),/compute module/);
  assert.deepEqual(awsProjectTerraformDirs([],[],{}),{});
});
