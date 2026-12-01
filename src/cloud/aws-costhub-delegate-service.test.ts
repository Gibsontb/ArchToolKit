import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_COSTHUB_DELEGATE_SERVICE as b} from './aws-costhub-delegate-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',organization:'o-abcdefghij',delegate:'210987654321',approved:'true'};
test('Cost Hub delegate registers one existing member through explicit SDK execution with no implicit enrollment/removal',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='cost-optimization-hub')?.terraform.includes(b));
 const result=b.build(values);assert.deepEqual(result.findings,[]);assert.equal(JSON.parse(result.files['DELEGATE-CONFIG.json']!).delegate,values.delegate);
 assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec/);assert.match(result.files['DELEGATE.py']!,/register_delegated_administrator\(AccountId=c\['delegate'\],ServicePrincipal=SERVICE\)/);
 assert.doesNotMatch(result.files['DELEGATE.py']!,/\.deregister_|\.update_enrollment_status\(|\.enable_aws_service_access\(|\.update_preferences\(|\.create_/);
});
test('Cost Hub delegate requires exact distinct member, organization, boundary and access approval',()=>{
 for(const bad of [{account:'123'},{organization:'o-short'},{delegate:'123'},{delegate:values.account},{approved:'false'},{aws_region:'us-west-2'},{aws_region:'us-gov-west-1'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
