/**
 * Reconcile the tracker with a newer estate import (addendum A.8.6): what the
 * estate says now against where the tracker says each item is.
 *
 * | Finding | Condition |
 * |---|---|
 * | `track.reconcile.source-still-on` (error) | at or after `cut-over`, and the source VM is powered on |
 * | `track.reconcile.decom-still-present` | `decommissioned`, and the VM is still in the inventory |
 * | `track.reconcile.missing-source` | before `cut-over`, and the VM is not in the inventory |
 * | `track.reconcile.new-vm` | a workload VM in the estate that is not in the plan (suggests Add to plan) |
 * | `track.reconcile.hosts-free` | a host with no VMs whose planned VMs were all decommissioned (suggests a DecomRecord host entry) |
 *
 * A workload uses its UUID/managed-object identity when present. Legacy scoped
 * names and unsourced display names match only when unambiguous; a missing
 * modern identity never falls back to another VM with the same name. Explicit
 * non-vSphere origins are excluded. Each finding's `path` is the item id (the VM or host name for the
 * last two).
 */

import type { Finding } from '../../../core/findings.ts';
import { currentEstate } from '../../../kit/estate-store.ts';
import { isWorkload, scopedKey,inventoryVmSourceUid, type Inventory, type InventoryVm } from '../../../vmware/inventory.ts';
import { ITEM_STATE_RANK } from '../options.ts';
import type { Plan, Tracker, Workload } from '../types.ts';

/** Reconcile against `inventory`, or the estate the page has loaded (`currentEstate()`); [] when there is neither. */
export function reconcileEstate(tracker: Tracker, plan: Plan, inventory: Inventory | undefined = currentEstate()?.inventory): Finding[] {
  if (!inventory) return [];
  const byKey = new Map<string, InventoryVm|undefined>();
  const byName = new Map<string, InventoryVm|undefined>();
  const byUid = new Map<string, InventoryVm|undefined>();
  for (const vm of inventory.vms) {
    if (!isWorkload(vm)) continue;
    const key=scopedKey(vm.vcenter,vm.name),name=vm.name.toLowerCase(),uid=inventoryVmSourceUid(vm);
    byKey.set(key,byKey.has(key)?undefined:vm);byName.set(name,byName.has(name)?undefined:vm);if(uid)byUid.set(uid,byUid.has(uid)?undefined:vm);
  }
  const find = (w: Workload): InventoryVm | undefined =>
    w.sourceUid?byUid.get(w.sourceUid):w.sourceKey?byKey.get(w.sourceKey):byName.get(w.name.toLowerCase());
  const fromEstate = (w: Workload): boolean => (!w.origin||w.origin==='vsphere')&&(!!w.sourceUid||!!w.sourceKey||w.source==='estate');

  const out: Finding[] = [];
  const matched = new Set<InventoryVm>();
  for (const w of plan.workloads) {
    if(!fromEstate(w))continue;
    const vm = find(w);
    if (vm) matched.add(vm);
    const s = tracker.items[w.id];
    if (!s || s.removed || !fromEstate(w)) continue;
    const rank = ITEM_STATE_RANK[s.state];
    if (s.state === 'decommissioned') {
      if (vm) {
        out.push({
          code: 'track.reconcile.decom-still-present', severity: 'warning', path: w.id,
          message: `${w.name} is decommissioned in the tracker but is still in the estate (${vm.powerState}).`,
          remediation: 'Delete the source VM, or correct the tracker with a manual transition.',
        });
      }
    } else if (rank >= ITEM_STATE_RANK['cut-over']) {
      if (vm?.powerState === 'poweredOn') {
        out.push({
          code: 'track.reconcile.source-still-on', severity: 'error', path: w.id,
          message: `${w.name} is ${s.state} in the tracker, but its source VM is powered on.`,
          remediation: 'Power the source off (it is the rollback point, kept powered off), or roll the item back if the target is not serving.',
        });
      }
    } else if (!vm && s.path !== 'retire') {
      out.push({
        code: 'track.reconcile.missing-source', severity: 'warning', path: w.id,
        message: `${w.name} is ${s.state} in the tracker, but its VM is not in the newer estate.`,
        remediation: 'Find out whether it was moved, renamed or deleted outside the plan.',
      });
    }
  }

  for (const vm of inventory.vms) {
    if (!isWorkload(vm) || matched.has(vm)) continue;
    out.push({
      code: 'track.reconcile.new-vm', severity: 'info', path: vm.name,
      message: `${vm.name} is in the estate but not in the plan.`,
      remediation: 'Add to plan, or record why it stays.',
    });
  }

  const occupied = new Set(inventory.vms.filter((v) => v.host).map((v) => (v.host as string).toLowerCase()));
  const planned = new Map<string, Workload[]>();
  for (const w of plan.workloads) {
    const host = w.sourceRef?.host;
    if (host) planned.set(host.toLowerCase(), [...(planned.get(host.toLowerCase()) ?? []), w]);
  }
  for (const h of inventory.hosts) {
    const key = h.name.toLowerCase();
    const was = planned.get(key) ?? [];
    if (occupied.has(key) || !was.length) continue;
    if (was.every((w) => tracker.items[w.id]?.state === 'decommissioned')) {
      out.push({
        code: 'track.reconcile.hosts-free', severity: 'info', path: h.name,
        message: `${h.name} has no VMs left; its ${was.length} planned VM${was.length === 1 ? ' was' : 's were'} decommissioned.`,
        remediation: 'Record the freed host on the decommission record.',
      });
    }
  }
  return out;
}
