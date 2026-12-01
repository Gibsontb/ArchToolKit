import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_HEALTH_SERVICE as b} from './aws-health-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',account:'123456789012',approved:'true'};
test('Health reports select multiple statuses/categories and export read-only SDK reporting without fake infrastructure',()=>{
 assert.equal(addServicesFor('aws').find(s=>s.id==='aws-health')?.terraform[0],b);
 for(const aws_region of ['us-east-1','us-east-2'])for(const statuses of ['open','upcoming','closed','open,upcoming,closed'])for(const categories of ['issue','scheduledChange','accountNotification','issue,scheduledChange,accountNotification']){
  const result=b.build({...values,aws_region,statuses,categories,services:'EC2,RDS'});assert.deepEqual(result.findings,[]);const c=JSON.parse(result.files['HEALTH-CONFIG.json']!);assert.equal(c.region,aws_region);assert.equal(c.statuses.length,statuses.split(',').length);assert.deepEqual(c.services,['EC2','RDS']);
  assert.doesNotMatch(result.files['main.tf']!,/resource\s+"|local-exec/);assert.doesNotMatch(result.files['HEALTH-REPORT.py']!,/\.describe_event_details\(|\.describe_affected_entities\(|\.enable_|\.update_|\.create_/);
 }
});
test('Health blocks unknown/unsupported enum values, unapproved boundaries and invalid filters',()=>{
 for(const bad of [{account:'123'},{approved:'false'},{aws_region:'us-gov-west-1'},{aws_region:'us-west-2'},{statuses:''},{statuses:'investigating'},{categories:''},{categories:'investigation'},{services:'Amazon EC2'},{services:'EC2/RDS'},{services:'A'.repeat(31)}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 assert.deepEqual(b.build({...values,services:'CodeBuild'}).findings,[]);
});
