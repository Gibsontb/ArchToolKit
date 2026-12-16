import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AWS_MIGRATION_HUB_HOME_SERVICE as b } from './aws-migrationhub-home-service.ts';
import { AWS_SERVICE_AVAILABILITY as availability } from './aws-service-availability.ts';
import { addServicesFor } from './add-service-catalog.ts';
const base={service_existing_customer:true,aws_region:'us-east-1',account:'123456789012',reviewed:'true'};
test('prepares exact empty home-region request with declaration not authorization',()=>{
 assert.equal(addServicesFor('aws').find(row=>row.id==='aws-migration-hub-config')?.terraform[0],b);
 const out=b.build(base);assert.deepEqual(out.findings,[]);assert.deepEqual(JSON.parse(out.files['GET-HOME-REGION-REQUEST.json']!),{});
 const config=JSON.parse(out.files['HOME-REGION-CONFIG.json']!);assert.equal(config.region,config.expectedHomeRegion);assert.equal(config.existingCustomerDeclared,true);assert.equal(config.authorizationGranted,false);assert.equal(config.independentlyVerified,false);assert.equal(config.executeBefore,'2027-03-31');assert.ok(!Object.keys(out.files).some(n=>n.endsWith('.tf')));
 for(const change of [{service_existing_customer:false},{reviewed:'false'},{aws_region:'us-gov-east-1'},{account:'do-not-echo'}]){const bad=b.build({...base,...change});assert.deepEqual(bad.files,{});assert.ok(!JSON.stringify(bad).includes('do-not-echo'));}
});
test('retirement metadata names only the explicit Migration Hub/Discovery scope',()=>{
 for(const id of ['aws-migration-hub','aws-migration-hub-config','aws-application-discovery-service']){assert.equal(availability[id]?.retirement,'2027-03-31');assert.equal(availability[id]?.checked,'2026-12-16');assert.match(availability[id]!.reference,/getting-started.md/);}
 for(const id of ['aws-migration-hub-orchestrator','aws-migration-hub-refactor-spaces','migration-hub-strategy-recommendations'])assert.equal(availability[id]?.retirement,undefined);
 for(const id of ['aws-application-migration-service','aws-database-migration-service','aws-transform'])assert.equal(availability[id],undefined);
});
