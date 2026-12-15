import {test} from 'node:test';import assert from 'node:assert/strict';
import {mgnBindingFixture} from '../../../testing/mgn-binding-fixture.ts';import {readYaml} from '../../../core/yaml-read.ts';
import {inventoryModel,dynamicInventory,sourcesInventory,awsAnsibleIdentity,conditionalGroups,renderHostVars,type Cond} from './inventory.ts';import {ansibleFiles} from './ansible.ts';
import type {ComputeTarget,TargetDesign,WavePlan} from '../types.ts';import {executionKit} from '../execute/kit.ts';import {itemResourceName} from '../execute/contract.ts';
const record=(value:unknown)=>value as Record<string,unknown>;
function matches(c:Cond,tags:Record<string,string>):boolean{if(c.op==='true')return true;if(c.op==='in'){assert.equal(c.on,'tag');return c.values.includes(tags[c.tag!]??'');}return c.op==='and'?c.of.every(x=>matches(x,tags)):c.of.some(x=>matches(x,tags));}
async function fixture(){const f=await mgnBindingFixture(),plan={...f.context.plan,workloads:f.context.plan.workloads.map((w,i)=>({...w,app:i?'beta':'alpha',facts:{...w.facts,ipAddresses:[`192.0.2.${10+i}`]}}))};const compute:ComputeTarget[]=plan.workloads.map(w=>({workload:w.id,size:'m5.large',vcpu:2,ramGib:8,image:{kind:'replicated',note:'MGN'},disks:[{gib:10,type:'gp3'}],network:'app',tier:'app',zone:'us-east-1a',licenceHandling:'LI',backupTier:'bronze',method:'replicate'}));const design:TargetDesign={...f.context.design,platforms:[{...f.context.design.platforms[0]!,compute}]};const waves:WavePlan={settings:plan.waveSettings,findings:[],waves:[{n:1,groups:['a']},{n:2,groups:['b']}],groups:plan.workloads.map((w,i)=>({id:i?'b':'a',items:[w.id],wave:i+1,why:'different reviewed wave',method:'replicate'}))};return{plan,decision:f.context.decision,design,waves};}
test('AWS duplicate display names keep stable per-item, phase and wave groups and explicit source addresses',async()=>{
 const f=await fixture(),model=inventoryModel(f.plan,f.decision,f.design,{waves:f.waves});assert.equal(new Set(model.hosts.map(h=>h.name)).size,2);assert.equal(new Set(model.sources.map(h=>h.name)).size,2);assert.ok(model.hosts.every(h=>h.workload==='same-name'));
 const config=record(readYaml(dynamicInventory(model,f.design.platforms[0]!).text).documents[0]);assert.deepEqual(config.hostnames,['instance-id']);assert.equal(config.cache,false);assert.equal(config.filters,undefined);assert.deepEqual(config.keyed_groups,[]);
 const groups=conditionalGroups(model,'aws'),source=record(record(record(readYaml(sourcesInventory(model)!).documents[0]).all).hosts);
 for(const [i,w]of f.plan.workloads.entries()){const identity=awsAnsibleIdentity(f.plan.id,w.id),token=itemResourceName(f.plan.id,w.id).replaceAll('-','_');assert.equal(identity.source,'src_'+token);const vars=record(source[identity.source]);assert.equal(vars.ansible_host,`192.0.2.${10+i}`);assert.equal(vars.atk_item,w.id);assert.equal(vars.atk_source,true);assert.equal(vars.atk_source_address_missing,false);const tags={atk_item:w.id,atk_phase:'cutover',Name:'same-name',atk_app:'WRONG',atk_wave:'999'};assert.equal(matches(groups[`wave_${i+1}`]!,tags),true);assert.equal(matches(groups[`wave_${2-i}`]!,tags),false);assert.equal(matches(groups[`app_${w.app}`]!,tags),true);assert.equal(matches(groups[identity.target]!,tags),true);assert.equal(matches(groups[identity.target]!,{...tags,atk_phase:'test'}),false);assert.equal(matches(groups[identity.test]!,{...tags,atk_phase:'test'}),true);assert.equal(matches(groups[identity.target]!,{...tags,atk_item:''}),false);}
 const kit=executionKit(f.plan,f.decision,f.design,f.waves);for(const item of kit.manifest.items){const data=JSON.parse(kit.files[`paths/aws-mgn/launch/${item.resource}.cutover.json`]!);const tags=data.TagSpecifications.find((x:{ResourceType:string})=>x.ResourceType==='instance').Tags;assert.ok(tags.some((t:{Key:string;Value:string})=>t.Key==='atk_item'&&t.Value===item.id));}
 const noAddress={...f.plan,workloads:f.plan.workloads.map(w=>({...w,facts:{...w.facts,ipAddresses:[]}}))};const missing=inventoryModel(noAddress,f.decision,f.design,{waves:f.waves}),missingSource=record(record(record(readYaml(sourcesInventory(missing)!).documents[0]).all).hosts);for(const s of missing.sources){const vars=record(missingSource[s.name]);assert.equal(vars.ansible_host,undefined);assert.equal(vars.atk_source_address_missing,true);}
});
test('AWS item filters chunk a full 16,794-item fixture below the published 200-total-value request limit',async()=>{
 const f=await fixture(),small=inventoryModel(f.plan,f.decision,f.design,{waves:f.waves});const model={...small,hosts:Array.from({length:16794},(_,i)=>({...small.hosts[0]!,id:'workload-'+i,name:'target-'+i,groups:['linux','wave_1'],wave:1})),sources:[]};
 const config=record(readYaml(dynamicInventory(model,f.design.platforms[0]!).text).documents[0]),filters=config.include_filters as Record<string,string[]>[];assert.equal(filters.length,168);assert.equal(filters.reduce((n,f)=>n+f['tag:atk_item']!.length,0),16794);for(const filter of filters){assert.deepEqual(filter['tag:atk_plan'],[model.planTag]);assert.ok(Object.values(filter).reduce((n,v)=>n+v.length,0)<=200);assert.ok(filter['tag:atk_item']!.length<=100);}assert.equal(config.filters,undefined);
});

test('AWS per-item settings have inventory-source precedence without masking actual discovery identity',async()=>{
 const f=await fixture(),plan={...f.plan,workloads:f.plan.workloads.map(w=>({...w,licence:'rhel-byos' as const,os:'rhel-9' as const}))};
 const result=ansibleFiles(plan,f.decision,f.design,{waves:f.waves}),skeleton=record(record(readYaml(result.files['ansible/inventory/hosts.yml']!).documents[0]).all),children=record(skeleton.children);
 for(const w of plan.workloads){const identity=awsAnsibleIdentity(plan.id,w.id);for(const group of [identity.target,identity.test]){
  assert.equal(record(record(children[group]).vars).ansible_group_priority,100);
  const values=record(readYaml(result.files[`ansible/inventory/group_vars/${group}.yml`]!).documents[0]);assert.equal(values.linux_baseline_licence,'byos');
  for(const forbidden of ['atk_item','atk_plan','ec2_tags','instance_id','atk_phase','atk_source','ansible_host','ansible_aws_ssm_instance_id','ansible_group_priority'])assert.equal(Object.hasOwn(values,forbidden),false);
 }}
 const alias=awsAnsibleIdentity(plan.id,plan.workloads[0]!.id).target;
 for(const key of ['atk_item','atk_plan','ec2_tags','instance_id','ansible_host'])assert.throws(()=>renderHostVars(new Map([[alias,{header:[],vars:{[key]:'planned fallback'}}]]),new Set([alias])),/cannot override discovered identity/);
});

test('AWS generated dependencies support ec2_tags and document the separate controller SDK prerequisites',async()=>{
 const f=await fixture(),result=ansibleFiles(f.plan,f.decision,f.design,{waves:f.waves});
 const requirements=record(readYaml(result.files['ansible/requirements.yml']!).documents[0]);
 const aws=(requirements.collections as Record<string,string>[]).find(c=>c.name==='amazon.aws')!;assert.ok(aws);
 const floor=/^>=(\d+)\.(\d+)\.(\d+)/.exec(aws.version!);assert.ok(floor);assert.ok(Number(floor[1])>11||Number(floor[1])===11&&Number(floor[2])>=2);
 const readme=result.files['ansible/README.md']!;assert.match(readme,/boto3>=1\.35\.0/);assert.match(readme,/botocore>=1\.35\.0/);assert.match(readme,/ansible-core >=2\.17\.0/);assert.match(readme,/same controller Python/);assert.match(readme,/Galaxy collection installation does not install/);
});
