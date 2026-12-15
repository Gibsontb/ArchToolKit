import {test} from 'node:test';import assert from 'node:assert/strict';
import {emptyInventory,inventoryVmSourceUid,computeTotals} from './inventory.ts';import {importCollectorJson} from './powercli.ts';
import {mgnBindingFixture} from '../testing/mgn-binding-fixture.ts';import {reconcileMgnBindingBatch} from './aws-mgn-binding.ts';

test('canonical inventory JSON roundtrip retains explicit scoped and BIOS identities independently with quantities and state',()=>{
 const original={...emptyInventory(),vms:[
  {name:'same-name',uuid:'same-instance',vcenter:'vc-a',vmId:'vm-7',smbiosUuid:'11111111-2222-3333-4444-555555555555',powerState:'poweredOn',vcpu:2,memoryGib:8,provisionedGib:100,usedGib:40},
  {name:'same-name',uuid:'same-instance',vcenter:'vc-b',vmId:'vm-7',smbiosUuid:'66666666-7777-8888-9999-aaaaaaaaaaaa',powerState:'poweredOff',vcpu:4,memoryGib:16,provisionedGib:200,usedGib:80},
 ]};
 const restored=importCollectorJson(JSON.stringify(original)).inventory;
 assert.equal(restored.vms.length,2);assert.equal(new Set(restored.vms.map(inventoryVmSourceUid)).size,2);
 for(let i=0;i<2;i++){const before=original.vms[i]!,after=restored.vms[i]!;for(const key of ['name','uuid','vcenter','vmId','smbiosUuid','powerState','vcpu','memoryGib','provisionedGib','usedGib']as const)assert.equal(after[key],before[key]);}
});

test('generic UUID never supplies a missing BIOS identity and non-string metadata is not coerced',()=>{
 const {inventory}=importCollectorJson(JSON.stringify({vms:[{name:'uuid-only',uuid:'11111111-2222-3333-4444-555555555555',powerState:'suspended',vcpu:1,memoryGib:2,provisionedGib:3},{name:'wrong-types',uuid:'other',vcenter:5,vmId:true,smbiosUuid:7}]}));
 assert.equal(inventory.vms[0]!.smbiosUuid,undefined);assert.equal(inventory.vms[0]!.powerState,'suspended');
 assert.equal(inventory.vms[1]!.vcenter,undefined);assert.equal(inventory.vms[1]!.vmId,undefined);assert.equal(inventory.vms[1]!.smbiosUuid,undefined);
});

test('MGN linkage works after explicit identity restore and known raw/shared disks remain blocked',async()=>{
 const f=await mgnBindingFixture(),restored=importCollectorJson(JSON.stringify(f.inventory)).inventory;
 assert.equal((await reconcileMgnBindingBatch(f.inputs,restored,f.context,f.account,1)).bindings.length,2);
 for(const disk of [{label:'RDM',capacityGib:10,raw:true,rawLunId:'naa.synthetic'},{label:'shared',capacityGib:10,raw:false,sharing:'sharingMultiWriter'},{label:'shared-bus',capacityGib:10,raw:false,sharedBus:'virtualSharing'}]){
  const inventory={...f.inventory,vms:f.inventory.vms.map((vm,i)=>i?vm:{...vm,rdmGib:disk.raw?10:0,disks:[disk]})};
  const result=importCollectorJson(JSON.stringify(inventory));assert.ok(!result.findings.some(x=>x.severity==='error'));assert.deepEqual(result.inventory.vms[0]!.disks?.[0],{...disk,key:undefined,uuid:undefined,rawCompatibilityMode:undefined,rawLunId:'rawLunId'in disk?disk.rawLunId:undefined,sharing:'sharing'in disk?disk.sharing:undefined,sharedBus:'sharedBus'in disk?disk.sharedBus:undefined});
  await assert.rejects(reconcileMgnBindingBatch(f.inputs,result.inventory,f.context,f.account,1),/RDM\/shared\/cluster/);
 }
});

test('RDM-once accounting and template/placeholder exclusions survive the minimal canonical restore',()=>{
 const original={...emptyInventory(),vms:[0,1].map(i=>({name:'same',vcenter:'vc',uuid:'instance-'+i,vmId:'vm-'+i,smbiosUuid:'bios-'+i,powerState:'poweredOn' as const,vcpu:2,memoryGib:8,provisionedGib:100,rdmGib:20,disks:[{label:'raw',key:'2000',uuid:'disk-'+i,capacityGib:20,raw:true,rawLunId:'naa.shared',rawCompatibilityMode:'physicalMode',sharing:'sharingNone',sharedBus:'noSharing'}],template:i===1,srmPlaceholder:false}))};
 const restored=importCollectorJson(JSON.stringify(original)).inventory;
 assert.equal(computeTotals(original).rdmGib,20);assert.equal(computeTotals(restored).rdmGib,20);assert.equal(restored.vms[1]!.template,true);assert.equal(restored.vms[0]!.srmPlaceholder,false);
});

test('malformed supplied safety data rejects the import instead of disappearing into a safe VM',()=>{
 const base={name:'unsafe',uuid:'id',smbiosUuid:'explicit',vcenter:'vc',vcpu:2,memoryGib:8,provisionedGib:10,powerState:'poweredOn'};
 for(const patch of [{rdmGib:'10'},{rdmGib:-1},{disks:null},{disks:[null]},{disks:[{label:'d',capacityGib:10,raw:'false'}]},{disks:[{label:'d',capacityGib:'10',raw:true}]},{disks:[{label:'d',capacityGib:10,raw:false,sharing:7}]},{rdmGib:10,disks:[]},{template:'false'},{srmPlaceholder:0}]){
  const result=importCollectorJson(JSON.stringify({vms:[{...base,...patch}]}));assert.equal(result.inventory.vms.length,0);assert.ok(result.findings.some(f=>f.code==='inventory.collector.invalid-vm-storage-safety'));
 }
});
