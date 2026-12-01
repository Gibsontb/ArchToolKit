import {test} from 'node:test';import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';import {AWS_KEYSPACES_CDC_SERVICE as b} from './aws-keyspaces-cdc-service.ts';import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',keyspace:'application',table:'records',approved:'true'};
test('first CDC stream exports a separate SDK change without adopting or mutating the Terraform table',()=>{
 assert.ok(addServicesFor('aws').find(row=>row.id==='amazon-keyspaces-for-apache-cassandra')?.terraform.includes(b));
 for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const view of ['KEYS_ONLY','NEW_IMAGE','OLD_IMAGE','NEW_AND_OLD_IMAGES']){
  const r=b.build({...values,aws_region,view});assert.deepEqual(r.findings,[]);assert.equal(JSON.parse(r.files['CDC-CONFIG.json']!).view,view);assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec/);assert.match(r.files['CDC.py']!,/propagateTags.*NONE/);assert.doesNotMatch(r.files['CDC.py']!,/\.get_records\(|\.delete_table\(|\.create_table\(/);
 }
});
test('CDC generation rejects unapproved, ambiguous and unsupported inputs without files',()=>{
 for(const bad of [{approved:'false'},{account:'123'},{aws_region:'us-gov-west-1'},{keyspace:'system_schema'},{table:'wrong name'},{table:'a'.repeat(49)},{view:'ALL'}]){const r=b.build({...values,...bad});assert.ok(r.findings.length);assert.deepEqual(r.files,{});}
});
