import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,isVisible} from '../kit/blueprint.ts';
import {AWS_COSTHUB_ENROLLMENT_SERVICE as b} from './aws-costhub-enrollment-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',scope:'standalone',role:'service-managed',approved:'true'};
test('Cost Hub enrollment exports explicit account/organization and IAM scope with SDK-only writes',()=>{
 assert.equal(addServicesFor('aws').find(s=>s.id==='cost-optimization-hub')?.terraform[0],b);
 for(const scope of ['standalone','member','management-account','organization'])for(const role of ['existing','service-managed']){
  const result=b.build({...values,scope,role,organization:'o-abcdefghij',organization_approved:'true'});assert.deepEqual(result.findings,[]);const c=JSON.parse(result.files['ENROLLMENT-CONFIG.json']!);
  assert.equal(c.organization,scope==='standalone'?null:'o-abcdefghij');assert.equal(c.organizationApproved,scope==='organization');
  assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec|aws_costoptimizationhub_enrollment_status/);
  assert.match(result.files['ENROLL.py']!,/update_enrollment_status\(status='Active',includeMemberAccounts=whole\)/);
  assert.doesNotMatch(result.files['ENROLL.py']!,/\.create_service_linked_role\(|\.enable_aws_service_access\(|\.update_preferences\(|\.delete_|\.purchase_/);
 }
});
test('Enrollment requires explicit context/approvals and shows only applicable organization controls',()=>{
 for(const bad of [{scope:''},{role:''},{account:'123'},{aws_region:'us-west-2'},{aws_region:'us-gov-west-1'},{approved:'false'},{scope:'member',organization:''},{scope:'organization',organization:'o-abcdefghij',organization_approved:'false'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 const org=b.inputs.find(i=>i.id==='organization')!,approval=b.inputs.find(i=>i.id==='organization_approved')!;
 assert.equal(isVisible(org,{scope:'standalone'}),false);assert.equal(isVisible(org,{scope:'member'}),true);assert.equal(isVisible(approval,{scope:'member'}),false);assert.equal(isVisible(approval,{scope:'organization'}),true);
});
