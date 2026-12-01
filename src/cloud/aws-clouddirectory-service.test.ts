import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,isVisible} from '../kit/blueprint.ts';
import {AWS_CLOUDDIRECTORY_SERVICE as b} from './aws-clouddirectory-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',service_existing_customer:true,approved:'true'};
test('Cloud Directory source discovery preserves the existing-customer guard and does not create a destination or read application data',()=>{
 const row=addServicesFor('aws').find(s=>s.id==='amazon-cloud-directory')!;assert.ok(row.terraform.includes(b));assert.equal(row.availability?.status,'existing-customers-only');
 assert.equal(b.inputs.filter(i=>i.id==='service_existing_customer').length,1);
 for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const content of ['identity','names'])for(const states of ['ENABLED','DISABLED','DELETED','ENABLED,DISABLED,DELETED']){
  const r=b.build({...values,aws_region,content,states,names_approved:'true'});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['DIRECTORY-CONFIG.json']!);assert.equal(c.namesApproved,content==='names');assert.equal(c.existingCustomer,true);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['DIRECTORIES.py']!,/\.create_|\.delete_|\.disable_|\.get_schema_|\.list_object/);
  assert.match(r.files['SERVICE-SETUP.md']!,/major AND minor/);
 }
});
test('source access, state selection and retained directory names require their respective explicit choices',()=>{
 for(const bad of [{service_existing_customer:false},{account:'123'},{approved:'false'},{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{states:''},{states:'enabled'},{content:'other'},{content:'names',names_approved:'false'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 const input=b.inputs.find(i=>i.id==='names_approved')!;assert.equal(isVisible(input,{content:'identity'}),false);assert.equal(isVisible(input,{content:'names'}),true);
});
