import {it}from'node:test';import assert from'node:assert/strict';
import{importRvTools,importRvToolsWorkbook}from'./rvtools.ts';import{rdmCapacityGib}from'./inventory.ts';import{workbook}from'../testing/xlsx-fixture.ts';
const info=['VM','Powerstate','CPUs','Memory','Provisioned MiB','VM UUID','VM ID','VI SDK Server'];
const disk=['VM','Disk','Disk Key','Capacity MiB','Raw','Raw LUN ID','VM UUID','VM ID','VI SDK Server'];
const rows=[['same-name','poweredOn',2,8192,122880,'uuid-a','vm-1','vc-a'],['same-name','poweredOn',4,16384,122880,'uuid-b','vm-2','vc-a'],['retain-host','poweredOn',2,8192,225280,'uuid-c','vm-3','vc-a']];
it('supported XLSX retains same-name/same-vCenter distinct UUIDs and both shared-LUN attachments',async()=>{
 const raw=await workbook({vInfo:[info,...rows],vDisk:[disk,['same-name','RDM',2001,102400,'True','naa.shared','uuid-a','vm-1','vc-a'],['same-name','RDM',2001,102400,'True','naa.shared','uuid-b','vm-2','vc-a'],['retain-host','RDM',2001,204800,'True','naa.retained','uuid-c','vm-3','vc-a']]});const result=await importRvToolsWorkbook(raw);
 assert.equal(result.inventory.vms.length,3);assert.deepEqual(result.inventory.vms.map(v=>v.uuid),['uuid-a','uuid-b','uuid-c']);assert.deepEqual(result.inventory.vms.map(v=>v.vcpu),[2,4,2]);assert.equal(result.inventory.vms.flatMap(v=>v.disks??[]).filter(d=>d.rawLunId==='naa.shared').length,2);assert.equal(rdmCapacityGib(result.inventory.vms),300);
});
it('mixed UUID/MoRef detail tabs join through explicit matching fields rather than ambiguous names',()=>{
 const result=importRvTools({sheets:{vInfo:[info.join(','),...rows.slice(0,2).map(r=>r.join(','))].join('\n'),vDisk:'VM,Disk,Capacity MiB,Raw,VM ID,VI SDK Server\nsame-name,Disk A,10240,False,vm-1,vc-a\nsame-name,Disk B,20480,False,vm-2,vc-a'}});
 assert.equal(result.inventory.vms.length,2);assert.deepEqual(result.inventory.vms.map(v=>v.disks?.map(d=>d.capacityGib)),[[10],[20]]);
});
it('legacy no-ID unique-name details remain supported and later UUID aliases upgrade one record',()=>{
 const noId=importRvTools({sheets:{vInfo:'VM,CPUs,Memory,VI SDK Server\nlegacy,2,8192,vc-a',vDisk:'VM,Disk,Capacity MiB,VI SDK Server\nlegacy,Disk,10240,vc-a'}});assert.equal(noId.inventory.vms.length,1);assert.equal(noId.inventory.vms[0]!.disks?.[0]!.capacityGib,10);
 const upgraded=importRvTools({sheets:{vInfo:'VM,CPUs,Memory,VI SDK Server\nlegacy,2,8192,vc-a',vDisk:'VM,Disk,Capacity MiB,VM UUID,VI SDK Server\nlegacy,Disk,10240,later-uuid,vc-a',vPartition:'VM,Disk,Capacity MiB,VM UUID,VI SDK Server\nlegacy,C:,5120,later-uuid,vc-a'}});assert.equal(upgraded.inventory.vms.length,1);assert.equal(upgraded.inventory.vms[0]!.uuid,'later-uuid');assert.equal(upgraded.inventory.vms[0]!.vcpu,2);assert.equal(upgraded.inventory.vms[0]!.partitions?.length,1);
});
it('ambiguous no-ID secondary rows reject the import rather than publish partial storage or a phantom VM',async()=>{
 const sheets={vInfo:[info,...rows.slice(0,2)],vDisk:[['VM','Disk','Capacity MiB','Raw','Raw LUN ID','VI SDK Server'],['same-name','RDM',102400,'True','naa.shared','vc-a']]};
 const bytes=await workbook(sheets);await assert.rejects(()=>importRvToolsWorkbook(bytes),/ambiguous same-name VM detail row/);
});
it('unbridged identity types and conflicting explicit aliases fail instead of guessing by name',()=>{
 assert.throws(()=>importRvTools({sheets:{vInfo:'VM,CPUs,Memory,VM ID,VI SDK Server\nlegacy,2,8192,vm-1,vc-a',vDisk:'VM,Disk,Capacity MiB,VM UUID,VI SDK Server\nlegacy,Disk,10240,unbridged-uuid,vc-a'}}),/cannot join different identity types/);
 assert.throws(()=>importRvTools({sheets:{vInfo:[info.join(','),rows[0]!.join(',')].join('\n'),vDisk:'VM,Disk,Capacity MiB,VM UUID,VM ID,VI SDK Server\nsame-name,Disk,10240,uuid-a,vm-999,vc-a'}}),/conflicting explicit VM identit/);
});
it('scoped UUID and MoRef aliases join renamed rows independently of display names',()=>{
 const result=importRvTools({sheets:{vInfo:'VM,VM UUID,VM ID,VI SDK Server,CPUs,Memory\nold-name,uuid-a,vm-1,vc-a,2,8192',vDisk:'VM,VM ID,VI SDK Server,Disk,Capacity MiB\nnew-name,vm-1,vc-a,disk,10240',vPartition:'VM,VM UUID,VI SDK Server,Disk,Capacity MiB\nthird-name,uuid-a,vc-a,C:,5120'}});assert.equal(result.inventory.vms.length,1);assert.equal(result.inventory.vms[0]!.uuid,'uuid-a');assert.equal(result.inventory.vms[0]!.vmId,'vm-1');assert.equal(result.inventory.vms[0]!.disks?.length,1);assert.equal(result.inventory.vms[0]!.partitions?.length,1);
 const upgraded=importRvTools({sheets:{vInfo:'VM,VM ID,VI SDK Server,CPUs,Memory\nlegacy,vm-1,vc-a,2,8192',vDisk:'VM,VM UUID,VM ID,VI SDK Server,Disk,Capacity MiB\nrenamed,uuid-a,vm-1,vc-a,disk,10240',vPartition:'VM,VM UUID,VI SDK Server,Disk,Capacity MiB\nthird-name,uuid-a,vc-a,C:,5120'}});assert.equal(upgraded.inventory.vms.length,1);assert.equal(upgraded.inventory.vms[0]!.uuid,'uuid-a');assert.equal(upgraded.inventory.vms[0]!.partitions?.length,1);
});
it('cross-record UUID/MoRef alias conflicts reject publication',()=>{
 assert.throws(()=>importRvTools({sheets:{vInfo:[info.join(','),...rows.slice(0,2).map(r=>r.join(','))].join('\n'),vDisk:'VM,VM UUID,VM ID,VI SDK Server,Disk,Capacity MiB\nrenamed,uuid-a,vm-2,vc-a,disk,10240'}}),/conflicting explicit VM identity aliases/);
});
it('cloned BIOS UUIDs never merge distinct explicit instance UUIDs or MoRefs',()=>{
 const result=importRvTools({sheets:{vInfo:'VM,VM UUID,SMBIOS UUID,VM ID,VI SDK Server,CPUs,Memory\nsame-name,instance-a,cloned-bios,vm-1,vc-a,2,8192\nsame-name,instance-b,cloned-bios,vm-2,vc-a,4,16384',vDisk:'VM,VM UUID,SMBIOS UUID,VI SDK Server,Disk,Capacity MiB\nsame-name,instance-a,cloned-bios,vc-a,disk-a,10240\nsame-name,instance-b,cloned-bios,vc-a,disk-b,20480'}});assert.equal(result.inventory.vms.length,2);assert.deepEqual(result.inventory.vms.map(v=>v.uuid),['instance-a','instance-b']);assert.ok(result.inventory.vms.every(v=>v.smbiosUuid==='cloned-bios'));assert.deepEqual(result.inventory.vms.map(v=>v.disks?.[0]!.capacityGib),[10,20]);
});
it('separate authoritative vInfo rows cannot silently merge a missing-ID same-name VM',()=>{
 for(const csv of ['VM,CPUs,Memory,VI SDK Server\nsame-name,2,8192,vc-a\nsame-name,4,16384,vc-a','VM,CPUs,Memory,VM UUID,VI SDK Server\nsame-name,2,8192,known,vc-a\nsame-name,4,16384,,vc-a','VM,CPUs,Memory,VM UUID,VI SDK Server\nsame-name,2,8192,,vc-a\nsame-name,4,16384,known,vc-a'])assert.throws(()=>importRvTools({sheets:{vInfo:csv}}),/ambiguous same-name vInfo/);
});
