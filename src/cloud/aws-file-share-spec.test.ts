import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileShareSpecification} from './aws-file-share-spec.ts';
import {defaultFileShareFixture} from '../testing/aws-default-file-share.ts';
import {setAppField,updateComponent} from '../ui/application-migration/app-model.ts';
import {commercialDefaultFileShareParts,defaultFileShareEnvironmentStacks,defaultFileShareTargets} from '../multicloud/plan/aws-default-file-share.ts';
import {planModel} from '../ui/multicloud/plan-model.ts';
import {planToStacks,withPlanBlueprints} from '../multicloud/plan/generate/terraform.ts';
import {buildStack} from '../terraform/stack.ts';
import {findTerraformBlueprint} from '../terraform/blueprints/index.ts';
import {FILE_SHARE_PROFILE_ID,resolveDefaultFileShareProfile,fileShareProfileValues} from './aws-new-file-share-profile.ts';
import {defaultValues} from '../kit/blueprint.ts';
test('exact SSD capacity respects API bounds; criticality chooses availability without changing throughput or percentages',()=>{
 for(const capacity of [32,4096,65536])assert.equal(fileShareSpecification({capacity_gib:String(capacity)},'tier1')?.capacityGiB,capacity);
 for(const capacity of ['31','65537','1e3','4096.5',' 4096',true])assert.equal(fileShareSpecification({capacity_gib:capacity},'tier1'),undefined);
 assert.deepEqual(fileShareSpecification({},'tier2'),{capacityGiB:2048,throughputMBps:128,deploymentType:'SINGLE_AZ_2',multiAz:false});
 const profile=resolveDefaultFileShareProfile(FILE_SHARE_PROFILE_ID,findTerraformBlueprint)!,values=fileShareProfileValues({...defaultValues(profile),app:'SYNTHETIC capacity',component:'file',capacity_gib:'4096',criticality:'tier1',landing_zone_source:'variables'},'prod','prod'),built=profile.build(values,'this'),tf=built.files['main.tf']!;
 assert.deepEqual(built.findings,[]);assert.match(tf,/storage_capacity\s*=\s*4096/);assert.match(tf,/deployment_type\s*=\s*"MULTI_AZ_1"/);assert.match(tf,/preferred_subnet_id\s*=\s*try\(/);assert.match(tf,/data "aws_availability_zones"/);assert.match(tf,/length\(data.aws_availability_zones.file.names\) >= 3/);assert.match(tf,/availability_zone_id/);assert.match(tf,/subnet.vpc_id/);assert.doesNotMatch(tf,/secret_version|secret_string\s*=/);
});
test('normal owner criticality and capacity produce same declared capacity in both environments and need two app AZs',()=>{
 const f=defaultFileShareFixture(),app=f.plan.apps[0]!,c=f.plan.appPlans![0]!.variants.aws![0]!;
 let plan=updateComponent(f.plan,app.id,'aws',c.id,{settings:{capacity_gib:'4096'}});plan=setAppField(plan,app.id,'criticality','tier1');assert.ok(commercialDefaultFileShareParts(plan));const m=planModel(plan),base=planToStacks(plan,m.decision,m.design,{scope:'apps',landingZone:'shared'}),result=defaultFileShareEnvironmentStacks(plan,base,{environments:['dev','prod'],nonprodPct:25},m.design),files:Record<string,string>={};
 for(const root of result.stacks){const built=buildStack(root.items,withPlanBlueprints(),{target:'aws',requiredVersion:root.requiredVersion});assert.deepEqual(built.findings.filter(f=>f.severity==='error'),[]);for(const[n,text]of Object.entries(built.files))files['apps/'+root.folder+'/'+n]=text;}
 const targets=defaultFileShareTargets(plan,result.stacks.map(r=>({...r,dir:'apps/'+r.folder})),files);assert.equal(targets.length,2);assert.ok(targets.every(t=>t.actualSpecification.capacityGiB===4096&&t.actualSpecification.deploymentType==='MULTI_AZ_1'&&t.actualSpecification.recoveryObjectivesVerified===false));
 const bad={...m.design,platforms:m.design.platforms.map(p=>({...p,networks:p.networks.map(n=>({...n,subnets:n.subnets.map(s=>({...s,zone:'a'}))}))}))};assert.throws(()=>defaultFileShareEnvironmentStacks(plan,base,{environments:['dev','prod'],nonprodPct:25},bad),/distinct Availability Zones/);
});
