import{test}from'node:test';import assert from'node:assert/strict';
import{awsAvailabilityForResource,AWS_BLUEPRINT_VARIANT_AVAILABILITY,AWS_SERVICE_AVAILABILITY}from'./aws-service-availability.ts';
test('Pools lifecycle is exact-resource scoped and leaves Personal and Applications available',()=>{
 for(const type of['aws_workspaces_pool','AWS::WorkSpaces::WorkspacesPool']){const a=awsAvailabilityForResource(type);assert.equal(a?.status,'existing-customers-only');assert.equal(a?.effective,'2026-07-31');assert.match(a!.message,/December31,2027/);assert.match(a!.message,/POOLS directory\/SAML/);}
 for(const type of['aws_workspaces_workspace','aws_workspaces_directory','aws_appstream_fleet','aws_appstream_stack','AWS::WorkSpaces::Workspace'])assert.equal(awsAvailabilityForResource(type),undefined,type);
 assert.equal(AWS_SERVICE_AVAILABILITY['amazon-workspaces'],undefined);
 assert.equal(AWS_SERVICE_AVAILABILITY['amazon-workspaces-applications'],undefined);
 const v=AWS_BLUEPRINT_VARIANT_AVAILABILITY.res_aws_workspaces_directory;assert.equal(v?.input,'r.workspace_type');assert.deepEqual(v?.values,['POOLS']);
});
