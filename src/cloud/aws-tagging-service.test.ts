import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,isVisible} from '../kit/blueprint.ts';
import {AWS_TAGGING_SERVICE as b} from './aws-tagging-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('tag coverage reporting is shared by actual API/editor catalog entries while resource-group definitions stay available',()=>{
 for(const id of ['aws-resource-groups-tagging-api','tag-editor','taxonomy:resourcegroupstageditor'])assert.ok(addServicesFor('aws').find(s=>s.id===id)?.terraform.includes(b));
 assert.ok(addServicesFor('aws').find(s=>s.id==='taxonomy:resourcegroupstageditor')?.terraform.some(t=>t.id==='res_aws_resourcegroups_group'));
 for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const content of ['keys','values']){
  const result=b.build({...values,aws_region,content,types:'ec2:instance,s3:bucket',keys:'Environment,CostCenter',values_approved:'true'});assert.deepEqual(result.findings,[]);const c=JSON.parse(result.files['TAGGING-CONFIG.json']!);assert.deepEqual(c.keys,['CostCenter','Environment']);assert.equal(c.valuesApproved,content==='values');
  assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(result.files['TAGGING-REPORT.py']!,/\.tag_resources\(|\.untag_resources\(|\.start_report_creation\(|\.create_/);
 }
});
test('tag value retention and filters require explicit valid choices and approval',()=>{
 for(const bad of [{approved:'false'},{account:'123'},{aws_region:'us-gov-west-1'},{types:'ec2/instance'},{keys:'a'.repeat(129)},{content:'other'},{content:'values',values_approved:'false'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 const approval=b.inputs.find(i=>i.id==='values_approved')!;assert.equal(isVisible(approval,{content:'keys'}),false);assert.equal(isVisible(approval,{content:'values'}),true);
 assert.deepEqual(b.build({...values,values_approved:'false'}).findings,[]);
});
