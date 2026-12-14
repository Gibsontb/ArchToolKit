import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../../../kit/blueprint.ts';
import {MIGRATION_TERRAFORM_AWS} from './aws.ts';
import {parseVms} from './common.ts';
import {itemResourceName} from '../../../multicloud/plan/execute/contract.ts';

test('AWS migration compute never silently drops a second source with the same target name',()=>{
 const blueprint=MIGRATION_TERRAFORM_AWS.find(item=>item.id==='aws_mig_compute')!;
 const row=(name:string)=>`${name} | ubuntu | ami:ami-0123456789abcdef0 | m7i.large | | gp3:100 | prod | app | a | li | silver | rebuild`;
 const result=blueprint.build({...defaultValues(blueprint),vms:row('same-name')+'\n'+row('same-name')},'test');
 assert.deepEqual(result.files,{});
 assert.ok(result.findings?.some(finding=>finding.code==='tf.mig.aws-duplicate-vm-name'&&finding.severity==='error'));
 const distinct=blueprint.build({...defaultValues(blueprint),vms:row('target-a')+'\n'+row('target-b')},'test');
 assert.ok(distinct.files['main.tf']?.includes('2 VM(s)'));
 assert.ok(!distinct.findings?.some(finding=>finding.code==='tf.mig.aws-duplicate-vm-name'));
});

test('AWS stable keys preserve duplicate guest names, all disks, tags and lifecycle protection',()=>{
 const blueprint=MIGRATION_TERRAFORM_AWS.find(item=>item.id==='aws_mig_compute')!;
 const row=(key:string,name='same-name')=>[name,'ubuntu','ami:ami-0123456789abcdef0','m7i.large','','gp3:100 gp3:200','prod','app','a','li','silver','rebuild','app','','prod','1','',key].join(' | ');
 const rows=[row('w:vc-a/vm-1'),row('w:vc-b/vm-1')];
 const build=(text:string)=>blueprint.build({...defaultValues(blueprint),vms:text},'test');
 const result=build(rows.join('\n'));
 assert.ok(!result.findings?.some(f=>f.severity==='error'));
 const tf=result.files['main.tf']!;
 assert.match(tf,/2 VM\(s\)/);
 for(const key of ['w:vc-a/vm-1','w:vc-b/vm-1']){
  assert.ok(tf.includes(JSON.stringify(key)));
  assert.ok(tf.includes(JSON.stringify(key+'/1')));
  assert.match(tf,new RegExp(`atk_item\\s*=\\s*${JSON.stringify(key)}`));
 }
 assert.equal((tf.match(/prevent_destroy\s*=\s*true/g)??[]).length,4);
 assert.match(tf,/Name = each.value.name/);
 assert.match(tf,/substr\(each.value.name, 0, 15\)/);
 assert.ok(result.files['AWS-RESOURCE-IDENTITY.md']?.includes('terraform state show'));
 const parsed=parseVms(rows.join('\n'),'gp3',[],'plan',true);
 const changed=parseVms([row('w:vc-b/vm-1','renamed'),rows[0]].join('\n'),'gp3',[],'plan',true);
 assert.deepEqual(parsed.map(vm=>vm.key).sort(),changed.map(vm=>vm.key).sort());
 assert.equal(changed[0]!.name,'renamed');
 const duplicate=build([rows[0],row('w:vc-a/vm-1','different-name')].join('\n'));
 assert.deepEqual(duplicate.files,{});
 assert.ok(duplicate.findings?.some(f=>f.code==='tf.mig.aws-duplicate-resource-key'));
 assert.notEqual(itemResourceName('plan','w:vc-a/vm-1'),itemResourceName('plan','w:vc-b/vm-1'));
 assert.equal(itemResourceName('plan','w:vc-a/vm-1'),itemResourceName('plan','w:vc-a/vm-1'));
});
