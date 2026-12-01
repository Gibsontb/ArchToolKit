import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_RBIN_SERVICE as blueprint} from './aws-rbin-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-recovery',account:'123456789012',tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'};
test('Recycle Bin qualifies snapshot/AMI tag and locked regional scope in six US regions without workload mutation',()=>{
  assert.equal(addServicesFor('aws').find(s=>s.id==='amazon-recycle-bin')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const resource_type of ['EBS_SNAPSHOT','EC2_IMAGE'])for(const scope of ['tag','region_locked']){
    const r=blueprint.build({...values,aws_region,resource_type,scope});assert.deepEqual(r.findings,[]);const main=r.files['main.tf']!;
    assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= true/);assert.match(r.files['providers.tf']!,/allowed_account_ids/);assert.match(main,/prevent_destroy\s+= true/);assert.match(main,new RegExp('resource_type\\s+= "'+resource_type+'"'));assert.match(main,/Name = "migration-recovery"/);
    assert.equal(main.includes('resource_tags {'),scope==='tag');assert.equal(main.includes('lock_configuration {'),scope==='region_locked');
    assert.match(main,new RegExp('arn:'+(aws_region.startsWith('us-gov-')?'aws-us-gov':'aws')+':rbin:'+aws_region));
    assert.doesNotMatch(main,/aws_ebs_snapshot|aws_ami|local-exec|exclude_resource_tags/);
    assert.doesNotMatch(r.files['INSPECT.py']!,/delete_rule\(|unlock_rule\(|delete_snapshot\(|restore_snapshot_from_recycle_bin\(/);
  }
});
test('Invalid scope, retention, account, approval and tag inputs block Recycle Bin export; hidden scope inputs are irrelevant',()=>{
  for(const bad of [{days:'0'},{days:'366'},{days:'1.5'},{resource_type:'EBS_VOLUME'},{scope:'all'},{account:'123'},{approved:'false'},{tag_key:'aws:managed'},{tag_value:''},{scope:'region_locked',unlock_days:'6'},{scope:'region_locked',unlock_days:'31'},{aws_region:'eu-west-1'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
  assert.deepEqual(blueprint.build({...values,scope:'region_locked',tag_key:'',tag_value:''}).findings,[]);
  assert.deepEqual(blueprint.build({...values,scope:'tag',unlock_days:'unused'}).findings,[]);
});
