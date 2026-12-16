/**
 * The imported estate, kept whole, for every page.
 *
 * Import once and every tool reads the same estate: sizing fills itself in,
 * the VCF design takes its hosts and networks, the Terraform and Ansible
 * generators offer its names and build from its VMs, and the multicloud
 * decision reads its workloads. That needs the whole inventory, not just the
 * names in `estate.ts` — and a seventeen-thousand-VM estate with its disks and
 * partitions is over a hundred megabytes, far past what sessionStorage holds.
 * IndexedDB holds it.
 *
 * It lives in this browser only: nothing is sent anywhere, and "Forget this
 * estate" on any page deletes it. It outlives the tab, deliberately — someone
 * working a design over a week should not re-import every morning — which is
 * why forgetting it is always one click away and every page says whose estate
 * it is holding.
 *
 * Every call is safe to make where IndexedDB is missing (tests, locked-down
 * browsers): it resolves to "nothing stored" rather than throwing.
 */

import type { Finding } from '../core/findings.ts';
import type { Inventory } from '../vmware/inventory.ts';
import { saveEstate, clearEstate } from './estate.ts';
import {readEstate,writeEstate} from './estate-storage.ts';

/** The shape this module writes; bumped only when the stored estate changes. */
const VERSION = 1;

export interface StoredInventoryFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface StoredEstate {
  readonly version: number;
  readonly savedAt: string;
  /** The file it came from, as the person would recognise it. */
  readonly origin: string;
  readonly inventory: Inventory;
  readonly findings: readonly Finding[];
  readonly sourceFiles?: readonly StoredInventoryFile[];
}

export interface EstateSummary {
  readonly origin: string;
  readonly savedAt: string;
  readonly vms: number;
  readonly hosts: number;
  readonly clusters: number;
  readonly vcenters: number;
}


let cached: StoredEstate | null | undefined;
let pendingRead: Promise<StoredEstate | null> | undefined;
let mutations:Promise<void>=Promise.resolve();
function mutate<T>(work:()=>Promise<T>):Promise<T>{const result=mutations.then(work);mutations=result.then(()=>{},()=>{});return result;}

/** Keep an estate for every page. Resolves false when the browser will not. */
export async function storeInventory(
  inventory: Inventory,
  findings: readonly Finding[],
  origin: string,
  sourceFiles?: readonly StoredInventoryFile[],
): Promise<boolean> {
  const entry: StoredEstate = { version: VERSION, savedAt: new Date().toISOString(), origin, inventory, findings, ...(sourceFiles?.length ? { sourceFiles } : {}) };
  // The names go to sessionStorage as well, for the generators' dropdowns,
  // which read them synchronously while a form is being built.
  return mutate(async()=>{const ok=await writeEstate(entry);if(ok){cached=entry;saveEstate(inventory);}return ok;});
}

/** The stored estate, or null. Read once per page and then held. */
export async function loadInventory(): Promise<StoredEstate | null> {
  if (cached !== undefined) return cached;
  if (!pendingRead) {
    pendingRead = readEstate().then((entry) => {
      // An import or forget may have completed while the initial read was in flight.
      if (cached !== undefined) return cached;
      cached = entry && entry.version === VERSION ? entry : null;
      if (cached) saveEstate(cached.inventory);
      return cached;
    }).finally(() => { pendingRead = undefined; });
  }
  return pendingRead;
}

/** Fresh persisted evidence read. Does not mutate the per-page cache or import anything. */
export async function readStoredInventoryFresh():Promise<StoredEstate|null>{
 const entry=await readEstate();
 return entry&&entry.version===VERSION?entry:null;
}

export async function forgetInventory(): Promise<boolean> {
  return mutate(async()=>{const ok=await writeEstate(null);if(ok){cached=null;clearEstate();}return ok;});
}

export function summarise(entry: StoredEstate): EstateSummary {
  const inv = entry.inventory;
  const vcenters = new Set([
    ...(inv.vcenters ?? []).map((v) => v.name.toLowerCase()),
    ...inv.hosts.map((h) => (h.vcenter ?? '').toLowerCase()).filter(Boolean),
  ]);
  return {
    origin: entry.origin,
    savedAt: entry.savedAt,
    vms: inv.vms.filter((v) => !v.template && !v.srmPlaceholder).length,
    hosts: inv.hosts.length,
    clusters: inv.clusters.length,
    vcenters: vcenters.size,
  };
}

/**
 * The estate as already loaded on this page, synchronously.
 *
 * Generators build their files synchronously, so they read the estate the page
 * loaded at mount rather than going back to IndexedDB. Null before a load, or
 * when nothing is stored.
 */
export function currentEstate(): StoredEstate | null {
  return cached ?? null;
}

/** Test seam: hold an estate as though a page had loaded it. */
export function setCurrentEstate(entry: StoredEstate | null): void {
  cached = entry;
}

/** Test seam: forget the per-page cache. */
export function resetEstateCache(): void {
  cached = undefined;
}
