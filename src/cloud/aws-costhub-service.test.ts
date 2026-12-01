import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_COSTHUB_SERVICE as b} from './aws-costhub-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',billing:'regular',mode:'BeforeDiscounts',visibility:'None',term:'highest',payment:'highest',approved:'true'};
test('Cost Hub exports all commitment choices with explicit SDK execution instead of incomplete Terraform preferences',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='cost-optimization-hub')?.terraform.includes(b));
 for(const mode of ['BeforeDiscounts','AfterDiscounts'])for(const visibility of ['None','All'])for(const term of ['highest','OneYear','ThreeYears'])for(const payment of ['highest','NoUpfront','PartialUpfront','AllUpfront']){
  const result=b.build({...values,mode,visibility,term,payment});assert.deepEqual(result.findings,[]);
  const c=JSON.parse(result.files['COSTHUB-CONFIG.json']!);assert.equal(c.desired.savingsEstimationMode,mode);assert.equal(c.desired.memberAccountDiscountVisibility,visibility);
  assert.deepEqual(c.desired.preferredCommitment,{...(term==='highest'?{}:{term}),...(payment==='highest'?{}:{paymentOption:payment})});
  assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec|aws_costoptimizationhub_preferences/);
  assert.match(result.files['PREFERENCES.py']!,/update_preferences\(\*\*c\['desired'\]\)/);
  assert.doesNotMatch(result.files['PREFERENCES.py']!,/\.update_enrollment_status\(|\.purchase_|\.create_service_linked_role\(/);
 }
});
test('Cost Hub blocks missing choices, unsupported boundaries, bill-source discounts and missing owner approval',()=>{
 for(const bad of [{billing:''},{mode:''},{visibility:''},{term:''},{payment:''},{aws_region:'us-gov-west-1'},{aws_region:'us-west-2'},{account:'123'},{approved:'false'},{billing:'bill-source',mode:'AfterDiscounts'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 assert.deepEqual(b.build({...values,billing:'bill-source'}).findings,[]);
});
