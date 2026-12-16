import {test} from 'node:test';
import assert from 'node:assert/strict';
import {estateParts,restoreEstateParts} from './estate-storage.ts';
import {emptyInventory} from '../vmware/inventory.ts';
import type {StoredEstate} from './estate-store.ts';

test('estate chunks round-trip every row, nested fact, finding and original binary byte without oversized backing buffers',()=>{
 const bytes=new Uint8Array(8*1024*1024+19);bytes[0]=17;bytes[bytes.length-1]=29;
 const inventory={...emptyInventory({label:'Original source',tabs:{vInfo:751,vDisk:1502}}),vms:Array.from({length:751},(_,i)=>({name:'VM '+i,vcpu:i,memoryGib:1.25,disks:[{path:'[DS] 原始/disk '+i,raw:i%2===0}],customAttributes:{unknown:undefined,owner:'Retained'}}))} as unknown as StoredEstate['inventory'];
 const entry:StoredEstate={version:1,savedAt:'2026-12-15T12:00:00.000Z',origin:'Original workbook.xlsx',inventory,findings:[{severity:'warning',code:'fixture',message:'Retained finding'}],sourceFiles:[{name:'Original workbook.xlsx',bytes}]};
 const packed=estateParts(entry),stored=new Map([...packed.chunks].map(([key,value])=>[key,structuredClone(value)]));
 assert.equal(packed.manifest.arrays.vms?.keys.length,4);
 for(const value of stored.values())if(value instanceof Uint8Array){assert.ok(value.length<=8*1024*1024);assert.equal(value.buffer.byteLength,value.length);}else assert.ok(value.length<=250);
 assert.deepEqual(restoreEstateParts(structuredClone(packed.manifest),stored),entry);
 const missing=new Map(stored);missing.delete(packed.manifest.arrays.vms!.keys[0]!);
 assert.throws(()=>restoreEstateParts(packed.manifest,missing),/Incomplete/);
});
