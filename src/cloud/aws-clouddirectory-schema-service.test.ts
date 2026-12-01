import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_CLOUDDIRECTORY_SCHEMA_SERVICE as b} from './aws-clouddirectory-schema-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const account='123456789012',schema='arn:aws:clouddirectory:us-east-1:'+account+':directory/Directory_1/schema/org/1';
const values={...defaultValues(b),aws_region:'us-east-1',account,schema,service_existing_customer:true,approved:'true'};
test('applied schema snapshot selects an exact source family and exports only identity Terraform plus SDK capture',()=>{
 assert.ok(addServicesFor('aws').find(s=>s.id==='amazon-cloud-directory')?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
  const r=b.build({...values,aws_region,schema:schema.replace('us-east-1',aws_region)});assert.deepEqual(r.findings,[]);assert.equal(JSON.parse(r.files['SCHEMA-CONFIG.json']!).existingCustomer,true);
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(r.files['SCHEMA-SNAPSHOT.py']!,/\.create_|\.delete_|\.update_|\.upgrade_|\.list_object/);
  assert.match(r.files['SERVICE-SETUP.md']!,/not a transaction/);
 }
});
test('schema snapshots require source eligibility, exact major ARN and explicit content approval',()=>{
 for(const bad of [{service_existing_customer:false},{approved:'false'},{aws_region:'us-west-1'},{account:'123'},{schema:schema+'/minor'},{schema:schema.replace(account,'000000000000')},{schema:schema.replace('us-east-1','us-east-2')},{schema:schema.replace('directory/Directory_1/schema/','schema/published/')},{schema:schema.replace('/org/','/bad name/')},{schema:schema.replace('/1','/12345678901')}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
