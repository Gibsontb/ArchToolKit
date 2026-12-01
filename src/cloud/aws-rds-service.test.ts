import {test} from 'node:test';import assert from 'node:assert/strict';import {AWS_RDS_SERVICE} from './aws-rds-service.ts';import {defaultValues} from '../kit/blueprint.ts';import {addServicesFor} from './add-service-catalog.ts';
const valid=()=>({...defaultValues(AWS_RDS_SERVICE),aws_region:'us-east-1',identifier:'app-database',subnet_ids:'subnet-1234abcd,subnet-abcd1234',security_group_ids:'sg-1234abcd'});
const build=(extra={})=>{const result=AWS_RDS_SERVICE.build({...valid(),...extra},'database');return {...result,findings:result.findings??[]};};
test('RDS service form builds a database with managed credentials and subnet constraints',()=>{
 assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-relational-database-service')?.terraform[0],AWS_RDS_SERVICE);
 const result=build();assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=Object.values(result.files).join('\n');
 for(const expected of ['manage_master_user_password = true','aws_db_subnet_group','subnet.availability_zone','publicly_accessible = false','storage_encrypted = true','skip_final_snapshot = false','deletion_protection = true','backup_retention_period = 7'])assert.ok(code.includes(expected),expected);
 assert.ok(!/^\s*password\s*=/m.test(code));assert.ok(result.files['SERVICE-SETUP.md']!.includes('snapshot restore'));
});
test('RDS setup rejects invalid dependencies, storage and identifiers',()=>{
 for(const [extra,path] of [[{subnet_ids:'subnet-1234abcd'},'subnet_ids'],[{security_group_ids:''},'security_group_ids'],[{identifier:'bad--id'},'identifier'],[{backup_days:0},'backup_days'],[{storage_gib:100,max_storage_gib:105},'max_storage_gib'],[{storage_type:'io1',iops:''},'iops'],[{username:'rdsadmin'},'username']] as const)assert.ok(build(extra).findings.some(f=>f.severity==='error'&&f.path===path),path);
});
test('RDS existing subnet group and MySQL HA selections flow into exported configuration',()=>{
 const result=build({engine:'mysql',subnet_mode:'existing',subnet_group:'existing-db-subnets',subnet_ids:'',multi_az:'true',instance_class:'db.m6i.large',engine_version:'8.0',storage_type:'io2',iops:3000,storage_gib:100,max_storage_gib:200});
 assert.equal(result.findings.filter(f=>f.severity==='error').length,0);const code=result.files['main.tf']!;assert.ok(code.includes('db_subnet_group_name = "existing-db-subnets"'));assert.ok(code.includes('multi_az = true'));assert.ok(code.includes('iops = 3000'));assert.ok(!code.includes('resource "aws_db_subnet_group"'));
});
test('RDS uses exact autoscaling arithmetic and validates saved flags, keys and windows',()=>{
 assert.equal(build({storage_gib:100,max_storage_gib:110}).findings.length,0);
 for(const extra of [{backup_days:true},{storage_gib:null},{max_storage_gib:false},{multi_az:'invalid'},{public_access:1},{deletion_protection:'invalid'},{subnet_mode:'invalid'},{kms_key:'arn:aws:kms:eu-west-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},{secret_kms_key:'invalid'},{backup_window:'01:00-01:10'},{backup_window:'23:30-00:30',maintenance_window:'mon:00:00-mon:00:45'},{storage_type:'io1',storage_gib:20,iops:1000},{storage_type:'io1',storage_gib:100,iops:10000},{storage_type:'io2',storage_gib:100,iops:1000,max_storage_gib:3000}]){const result=build(extra);assert.ok(result.findings.some(f=>f.severity==='error'),JSON.stringify(extra));assert.deepEqual(result.files,{});}
 const saved=build({multi_az:true,public_access:true,deletion_protection:false,backup_window:' 23:30-00:00 ',maintenance_window:'MON:00:00-MON:00:30',kms_key:' alias/database '});assert.equal(saved.findings.length,0);for(const text of ['multi_az = true','publicly_accessible = true','deletion_protection = false','maintenance_window = "mon:00:00-mon:00:30"','key_id = "alias/database"','kms_key_id = data.aws_kms_key.storage.arn'])assert.ok(saved.files['main.tf']!.includes(text),text);
});
test('RDS existing and new subnet groups include actual group/subnet VPC guards',()=>{
 const existing=build({subnet_mode:'existing',subnet_group:'application-subnets',subnet_ids:'ignored'});assert.equal(existing.findings.length,0);assert.match(existing.files['main.tf']!,/data "aws_db_subnet_group" "selected"/);assert.match(existing.files['main.tf']!,/self.status == "Complete"/);assert.match(existing.files['main.tf']!,/self.supported_network_types, "IPV4"/);
 for(const result of [existing,build()]){assert.match(result.files['main.tf']!,/data "aws_security_group" "selected"/);assert.match(result.files['main.tf']!,/group.vpc_id == subnet.vpc_id/);assert.match(result.files['main.tf']!,/!subnet.ipv6_native/);}
});
