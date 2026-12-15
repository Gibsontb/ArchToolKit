import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mgnBindingFixture} from '../../../testing/mgn-binding-fixture.ts';
import {buildManifest,renderItemsJson} from './manifest.ts';
import {resolvePlanPaths} from './paths.ts';
import {reviewAwsMigrationBoundary,type AwsMigrationBoundary} from '../aws-migration-boundary.ts';
import {wavePlanFor} from '../../../ui/multicloud/wave-model.ts';

test('Gov manifest retains the exact reviewed declaration without asserting authorization; commercial omits it',async()=>{
 const f=await mgnBindingFixture(),region='us-gov-west-1';
 const plan={...f.context.plan,requirements:{...f.context.plan.requirements,regions:{aws:{primary:region}}}};
 const design={...f.context.design,platforms:f.context.design.platforms.map(p=>({...p,region}))};
 const decision={decision:'APPROVED' as const,reference:'Synthetic owner decision'};
 const applicability={applicability:'NOT_APPLICABLE' as const,authorityRef:'Synthetic authority',reason:'Synthetic applicability decision'};
 const draft:AwsMigrationBoundary={v:1,workflow:'MGN_VM',partition:'aws-us-gov',account:f.account,region,classification:'CUI',
  boundaries:{source:'source',receiving:'receiver',controller:'controller',logs:'logs',backup:'backup'},authorityRef:'Synthetic authority',
  dataOwner:decision,transfer:{...decision,sourceBoundary:'source',destinationBoundary:'receiver'},retention:{...decision,schedule:'schedule',disposal:'disposal'},
  clientCrypto:applicability,approvedProduct:applicability,architecture:applicability,metadata:{exportControlled:false,reference:'Synthetic metadata decision',handling:'Approved local fixture'}};
 const record=reviewAwsMigrationBoundary(plan,design,draft,{role:'Synthetic owner',date:'2026-12-15',reference:'Synthetic current review'});
 const reviewed={...plan,awsMigrationBoundary:record},paths=resolvePlanPaths(reviewed,f.context.decision);
 const waves=wavePlanFor(reviewed,f.context.decision);
 const manifest=buildManifest(reviewed,f.context.decision,design,waves,[...paths.workloads,...paths.databases]);
 assert.deepEqual(manifest.awsMigrationBoundary,record);
 assert.notEqual(manifest.awsMigrationBoundary,record);
 assert.equal(manifest.awsMigrationBoundaryStatus?.authorizationGranted,false);
 assert.equal(manifest.awsMigrationBoundaryStatus?.independentlyVerified,false);
 assert.deepEqual(JSON.parse(renderItemsJson(manifest)).awsMigrationBoundary,record);
 const commercial=buildManifest(reviewed,f.context.decision,f.context.design,waves,[...paths.workloads,...paths.databases]);
 assert.ok(!Object.hasOwn(commercial,'awsMigrationBoundary'));
 assert.ok(!Object.hasOwn(commercial,'awsMigrationBoundaryStatus'));
 const original=buildManifest({...reviewed,awsMigrationBoundary:undefined},f.context.decision,f.context.design,waves,[...paths.workloads,...paths.databases]);
 assert.equal(renderItemsJson(commercial),renderItemsJson(original));
});
