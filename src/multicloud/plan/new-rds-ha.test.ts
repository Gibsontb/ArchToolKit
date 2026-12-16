import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newPostgresFixture} from '../../testing/aws-new-postgres.ts';
import {editRow} from './intake/merge.ts';
import {planModel} from '../../ui/multicloud/plan-model.ts';
import {wavePlanFor} from '../../ui/multicloud/wave-model.ts';
import {assembleMigrationProject,PROJECT_PARTS} from '../../ui/multicloud/project.ts';
import type {DbEngine,DbHa,DbVersionId} from './types.ts';
test('managed PostgreSQL/MySQL HA uses actual Multi-AZ roots and keeps metadata equal to selected environment roots',async()=>{
 const f=await newPostgresFixture();
 for(const[engine,version,ha]of [['postgres','pg-16','pg-streaming'],['mysql','mysql-8.4','mysql-group-replication']] satisfies [DbEngine,DbVersionId,DbHa][]){
  const plan={...f.plan,databases:f.plan.databases.map(d=>editRow(d,{engine,version,ha,pinService:'aws-rds'}))},m=planModel(plan),out=assembleMigrationProject({plan,decision:m.decision,design:m.design,waves:wavePlanFor(plan,m.decision)},{parts:PROJECT_PARTS.filter(p=>p.id!=='app-slices').map(p=>p.id)});
  assert.deepEqual(out.findings.filter(f=>f.severity==='error'),[]);
  const entries=Object.entries(out.files),scope=JSON.parse(entries.find(([n])=>n.endsWith('/manifest/deployment-scope.json'))![1]);assert.deepEqual(scope.terraformRoots,scope.environments.map((r:{dir:string})=>r.dir));assert.deepEqual([...scope.terraformRoots].sort(),['apps/aws/dev','apps/aws/prod']);
  for(const env of ['dev','prod']){const actual=scope.environments.find((r:{env:string})=>r.env===env).databases[0];assert.equal(actual.id,plan.databases[0]!.id);assert.equal(actual.requestedHa,ha);assert.equal(actual.multiAz,env==='prod');assert.equal(actual.managedAvailability,env==='prod'?'RDS_MULTI_AZ_STANDBY':'SINGLE_AZ');assert.equal(actual.availabilityVerified,false);assert.equal(actual.nativeGroupReplicationConfigured,false);assert.equal(actual.readReplicaConfigured,false);const tf=entries.find(([n])=>n.endsWith('/apps/aws/'+env+'/01-databases.tf'))![1];assert.match(tf,env==='prod'?/multi_az\s*=\s*true/:/multi_az\s*=\s*false/);assert.match(tf,/publicly_accessible\s*=\s*false/);assert.match(tf,/manage_master_user_password\s*=\s*true/);assert.match(tf,/storage_encrypted\s*=\s*true/);assert.match(tf,/backup_retention_period\s*=\s*[1-9]/);assert.match(tf,engine==='postgres'?/rds.force_ssl/:/require_secure_transport/);}
  assert.equal(scope.sourceMigration,false);assert.equal(scope.guestAutomation,false);
  assert.ok(!entries.some(([n])=>/pending\.(sh|ps1)$|images\/|collect-|ansible\/site.yml/.test(n)));
 }
});
