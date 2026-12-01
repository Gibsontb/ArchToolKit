/** Read a local RVTools workbook once through the production importer; emit aggregate sizing only. */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { importRvToolsWorkbook } from '../src/vmware/rvtools.ts';
import { computeTotals, isWorkload } from '../src/vmware/inventory.ts';
import { inventoryDestinationQuantities, destinationVirtualDisk } from '../src/vmware/estate-cost.ts';
const [file, output] = process.argv.slice(2);
if (!file || !output) throw Error('Usage: node tools/audit-rvtools-cost.mjs INPUT.xlsx OUTPUT.json');
const bytes = new Uint8Array(await readFile(file));
const { inventory } = await importRvToolsWorkbook(bytes, { label: 'Local source workbook' });
const sources = {};
for (const vm of inventory.vms.filter(isWorkload)) {
  const disk = destinationVirtualDisk(vm, 'provisioned');
  const key = disk?.source ?? 'Missing capacity';
  const group = sources[key] ??= { count: 0, gib: 0 };
  group.count++; group.gib += disk?.gib ?? 0;
}
const result = {
  sha256: createHash('sha256').update(bytes).digest('hex'),
  bytes: bytes.length,
  totals: computeTotals(inventory),
  allWorkloads: inventoryDestinationQuantities(inventory.vms, 'all', 'provisioned'),
  runningWorkloads: inventoryDestinationQuantities(inventory.vms, 'running', 'provisioned'),
  usedWorkloads: inventoryDestinationQuantities(inventory.vms, 'all', 'used'),
  configuredDiskSources: sources,
  units: { source: 'RVTools MiB', importer: 'GiB = MiB / 1024', tib: 'GiB / 1024', decimalTB: 'GiB * 2**30 / 10**12' },
};
await writeFile(output, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
