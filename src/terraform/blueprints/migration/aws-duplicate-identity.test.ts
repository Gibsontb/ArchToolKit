import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../../../kit/blueprint.ts';
import {MIGRATION_TERRAFORM_AWS} from './aws.ts';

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
