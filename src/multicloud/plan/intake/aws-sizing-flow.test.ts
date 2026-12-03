import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workbook} from '../../../testing/xlsx-fixture.ts';
import {importRvToolsWorkbook} from '../../../vmware/rvtools.ts';
import {inventoryDestinationQuantities} from '../../../vmware/estate-cost.ts';
import {workloadsFromInventory} from './from-inventory.ts';
import {applyIntake} from '../../../ui/multicloud/sources-model.ts';
import {emptyPlan} from '../store.ts';
import {withUserNetworks} from '../../../testing/network-rows.ts';
import {planModel} from '../../../ui/multicloud/plan-model.ts';
import {planToStacks,terraformFiles} from '../generate/terraform.ts';
import {parseGrid,VM_COLUMN_NAMES} from '../../../terraform/blueprints/migration/common.ts';

// Invented workbook with independently known totals, not a customer's export.
const header=['VM','Powerstate','Template','SRM Placeholder','CPUs','Memory','Active Memory','Provisioned MiB','In Use MiB','OS according to the VMware Tools','VM UUID','VI SDK Server'];
const rows=[
 ['web-a','poweredOn','False','False',2,8192,1024,102400,51200,'Ubuntu Linux (64-bit)','uuid-a','vc-a'],
 ['web-b','poweredOn','False','False',4,16384,2048,204800,102400,'Ubuntu Linux (64-bit)','uuid-b','vc-a'],
 ['off','poweredOff','False','False',8,32768,0,409600,204800,'Ubuntu Linux (64-bit)','uuid-off','vc-a'],
 ['template','poweredOff','True','False',16,65536,0,819200,409600,'Ubuntu Linux (64-bit)','uuid-template','vc-a'],
];

test('RVTools scope and MiB units survive repeated intake into actual AWS instance and disk configuration',async()=>{
 const {inventory}=await importRvToolsWorkbook(await workbook({vInfo:[header,...rows]}));
 assert.deepEqual(inventoryDestinationQuantities(inventory.vms,'running'),{vcpu:6,ram:24,disk:300,count:2,shared:0});
 assert.deepEqual(inventoryDestinationQuantities(inventory.vms,'all'),{vcpu:14,ram:56,disk:700,count:3,shared:0});
 const intake=workloadsFromInventory(inventory,{includePoweredOff:false});
 let base=emptyPlan('Imported AWS sizing','2026-12-02T00:00:00Z');
 base={...base,requirements:{...base.requirements,allowed:['aws'],maxPlatforms:1,regions:{aws:{primary:'us-east-1'}},sizeBy:'allocated'}};
 let plan=applyIntake(base,intake,'merge').plan;
 plan=applyIntake(plan,intake,'merge').plan;
 plan=withUserNetworks({...plan,workloads:plan.workloads.map(w=>({...w,pin:'aws',os:'ubuntu-22.04'}))},['aws']);
 assert.equal(plan.workloads.length,2);assert.equal(plan.databases.length,0);
 assert.deepEqual(plan.workloads.map(w=>[w.name,w.vcpu,w.ramGib,w.disksGib]),[['web-a',2,8,[100]],['web-b',4,16,[200]]]);
 const model=planModel(plan);assert.equal(model.failure,undefined);
 const compute=model.design.platforms.find(p=>p.platform==='aws')!.compute;
 assert.deepEqual(compute.map(c=>[c.size,c.vcpu,c.ramGib,c.disks.map(d=>d.gib)]),[['m7i.large',2,8,[100]],['m7i.xlarge',4,16,[200]]]);
 // Active memory is one RVTools reading, not an automatic replacement of allocated RAM.
 assert.deepEqual(plan.workloads.map(w=>w.facts?.utilisation?.days),[0,0]);
 const stack=planToStacks(plan,model.decision,model.design).perPlatform.aws!;
 const item=stack.items.find(i=>i.blueprintId==='aws_mig_compute')!;assert.ok(item);
 const grid=parseGrid(String(item.values.vms),VM_COLUMN_NAMES);
 assert.equal(grid.length,2);assert.equal(String(item.values.vms).match(/gp3:100/g)?.length,1);assert.equal(String(item.values.vms).match(/gp3:200/g)?.length,1);
 assert.ok(String(item.values.vms).includes('m7i.large'));assert.ok(String(item.values.vms).includes('m7i.xlarge'));
 const generated=terraformFiles(plan,model.decision,model.design);
 const hcl=generated.files['terraform/aws/03-compute.tf'];assert.ok(hcl);assert.ok(hcl.includes('m7i.large'));assert.ok(hcl.includes('m7i.xlarge'));
 assert.ok(!hcl.includes('uuid-off'));assert.ok(!hcl.includes('uuid-template'));
});

test('shared raw LUN is counted once for cost capacity and remains an explicit migration exception, not duplicate EBS',async()=>{
 const diskHeader=['VM','Powerstate','Template','SRM Placeholder','Disk','Disk Key','Capacity MiB','Raw','Raw LUN ID','VM UUID','VI SDK Server'];
 const disks=[
  ['web-a','poweredOn','False','False','Hard disk 1',2000,102400,'False','','uuid-a','vc-a'],
  ['web-b','poweredOn','False','False','Hard disk 1',2000,204800,'False','','uuid-b','vc-a'],
  ['web-a','poweredOn','False','False','Hard disk 2',2001,1048576,'True','naa.shared-lun','uuid-a','vc-a'],
  ['web-b','poweredOn','False','False','Hard disk 2',2001,1048576,'True','naa.shared-lun','uuid-b','vc-a'],
 ];
 const {inventory}=await importRvToolsWorkbook(await workbook({vInfo:[header,...rows.slice(0,2)],vDisk:[diskHeader,...disks]}));
 const quantities=inventoryDestinationQuantities(inventory.vms,'running');assert.deepEqual(quantities,{vcpu:6,ram:24,disk:1324,count:2,shared:1024});
 const intake=workloadsFromInventory(inventory,{includePoweredOff:false});assert.deepEqual(intake.workloads.map(w=>w.disksGib),[[100],[200]]);
 assert.deepEqual(intake.workloads.map(w=>w.facts?.rdmGib),[1024,1024]);assert.ok(intake.findings.some(f=>f.code==='plan.sources.rdm'));
});
