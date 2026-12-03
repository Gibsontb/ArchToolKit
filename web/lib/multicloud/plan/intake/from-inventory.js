/**
 * The VMware inventory (RVTools, PowerCLI, vCenter) as planner rows: one
 * workload per VM in scope, databases suggested from names and notes, and one
 * app row per app name. Facts the rules need later (power state, RDMs,
 * multi-writer disks, passthrough, firmware, addresses, the move checks) ride
 * along on `Workload.facts`.
 *
 * `scopeInventory` moved here from `multicloud/estate-answers.ts`, and
 * `movableDisks` is this module's own (terraform/estate.ts keeps a private
 * copy; neither imports the other).
 */

import { info, warning,              } from '../../../core/findings.js';
import { isWorkload, scopedKey, inventoryVmSourceUid,                                               } from '../../../vmware/inventory.js';
import { assessVm } from '../../../vmware/vm-readiness.js';
import { classifyVm, guestOsRaw } from '../os.js';
import { ENV_OPTIONS, optionValue } from '../options.js';
                                                                                   
import { intakeFromServers, isoDay,                                                          } from './adapter.js';

// ---------------------------------------------------------------------------
// Scope
// ---------------------------------------------------------------------------

/** A folder path without its leading slash, so '/DC1/Apps' and 'DC1/Apps' match. */
const folderPath = (f                    )         => (f ?? '').replace(/^\/+/, '').replace(/\/+$/, '');
const clusterScope = (vcenter        , cluster        )         => `cluster:${encodeURIComponent(vcenter.toLowerCase())}:${encodeURIComponent(cluster)}`;
function scopedCluster(scope        )                                                   {
  const match = /^cluster:([^:]*):(.*)$/.exec(scope);
  if (!match) return undefined;
  try { return { vcenter: decodeURIComponent(match[1] ), cluster: decodeURIComponent(match[2] ) }; } catch { return undefined; }
}

/**
 * The part of the estate in scope. `scope` is '' (all of it), a cluster name,
 * or a folder prefix ('/DC1/Apps' takes '/DC1/Apps' and everything under it).
 * A cluster name wins when a folder has the same name.
 */
export function scopeInventory(inventory           , scope         )            {
  const s = (scope ?? '').trim();
  if (!s) return inventory;
  const exact = scopedCluster(s);
  if (exact) {
    const matches = (row                                                          ) => (row.vcenter ?? '').toLowerCase() === exact.vcenter && row.cluster === exact.cluster;
    return { ...inventory, vms: inventory.vms.filter(matches), hosts: inventory.hosts.filter(matches), clusters: inventory.clusters.filter(c => matches({ ...c, cluster: c.name })) };
  }
  if (inventory.vms.some((v) => v.cluster === s) || inventory.clusters.some((c) => c.name === s)) {
    return {
      ...inventory,
      vms: inventory.vms.filter((v) => v.cluster === s),
      hosts: inventory.hosts.filter((h) => h.cluster === s),
      clusters: inventory.clusters.filter((c) => c.name === s),
    };
  }
  const prefix = folderPath(s).toLowerCase();
  const vms = inventory.vms.filter((v) => {
    const f = folderPath(v.folder).toLowerCase();
    return f === prefix || f.startsWith(`${prefix}/`);
  });
  const clusters = new Set(vms.filter(v => !!v.cluster).map(v => scopedKey(v.vcenter, v.cluster )));
  return {
    ...inventory,
    vms,
    hosts: inventory.hosts.filter((h) => h.cluster !== undefined && clusters.has(scopedKey(h.vcenter, h.cluster))),
    clusters: inventory.clusters.filter((c) => clusters.has(scopedKey(c.vcenter, c.name))),
  };
}

/** The Sources screen's scope choices: every cluster, then every folder prefix, sorted. */
export function scopeChoices(inventory           )                                                                                                                           {
  const clusters = new Set        ();
  const centers = new Map                     ();
  const folders = new Set        ();
  for (const vm of inventory.vms) {
    if (!isWorkload(vm)) continue;
    if (vm.cluster) {
      clusters.add(vm.cluster);
      const values = centers.get(vm.cluster) ?? new Set        ();
      values.add((vm.vcenter ?? '').toLowerCase());
      centers.set(vm.cluster, values);
    }
    const parts = folderPath(vm.folder).split('/').filter(Boolean);
    for (let i = 1; i <= parts.length; i += 1) folders.add(`/${parts.slice(0, i).join('/')}`);
  }
  const names = [...clusters].sort();
  const clusterOptions = names.flatMap(name => [...centers.get(name) ].sort().map(vc => ({ value: centers.get(name) .size > 1 ? clusterScope(vc, name) : name, label: `Cluster ${name}${centers.get(name) .size > 1 ? ` — ${vc || 'vCenter not recorded'}` : ''}` })));
  return { clusters: names, clusterOptions, folders: [...folders].sort() };
}

// ---------------------------------------------------------------------------
// Attributes
// ---------------------------------------------------------------------------

/** Every custom attribute key the estate's workloads carry, sorted. */
export function attributeKeys(inventory           )           {
  const keys = new Set        ();
  for (const vm of inventory.vms) if (isWorkload(vm)) for (const k of Object.keys(vm.customAttributes ?? {})) keys.add(k);
  return [...keys].sort();
}

/**
 * The Sources screen's attribute defaults: the first key that looks like an
 * app, environment or owner, else the pseudo-attribute ('folder-leaf',
 * 'name-pattern') or blank.
 */
export function defaultAttributes(inventory           )                                                                                                    {
  const keys = attributeKeys(inventory);
  return {
    appAttribute: keys.find((k) => /app|application|service/i.test(k)) ?? 'folder-leaf',
    envAttribute: keys.find((k) => /env|environment|tier/i.test(k)) ?? 'name-pattern',
    ownerAttribute: keys.find((k) => /owner|contact/i.test(k)) ?? '',
  };
}

/** Environment name patterns (the ENVIRONMENTS regexes of estate-answers.ts, mapped to `Env`). */
const ENV_PATTERNS                                      = [
  ['prod', /(^|[^a-z])(prd|prod|production)([^a-z]|$)/i],
  ['preprod', /(^|[^a-z])(stg|stage|staging|preprod|pre-prod)([^a-z]|$)/i],
  ['dev', /(^|[^a-z])(dev|development)([^a-z]|$)/i],
  ['test', /(^|[^a-z])(tst|test|qa|uat|tdv)([^a-z]|$)/i],
  ['dr', /(^|[^a-z])(dr|drt|recovery)([^a-z]|$)/i],
];

/** An environment from free text: an option value or label, else a name pattern. Undefined when neither. */
export function envFromText(text        )                  {
  const t = text.trim();
  if (!t) return undefined;
  return optionValue(ENV_OPTIONS, t) ?? ENV_PATTERNS.find(([, re]) => re.test(t))?.[0];
}

const folderLeaf = (vm             )         => folderPath(vm.folder).split('/').filter(Boolean).pop() ?? '';

function attribute(vm             , key        )         {
  const attrs = vm.customAttributes ?? {};
  if (key in attrs) return (attrs[key] ?? '').trim();
  const lower = key.toLowerCase();
  const found = Object.keys(attrs).find((k) => k.toLowerCase() === lower);
  return found ? (attrs[found] ?? '').trim() : '';
}

function appOf(vm             , source        )         {
  if (source === '') return '';
  if (source === 'folder-leaf') return folderLeaf(vm);
  if (source === 'vapp') return (vm.vApp ?? '').trim();
  return attribute(vm, source);
}

/** Env from the attribute when it reads as one, else the name and folder patterns; undefined when nothing matches. */
function envOf(vm             , source        )                                 {
  if (source !== '' && source !== 'name-pattern') {
    const value = attribute(vm, source);
    const env = envFromText(value);
    if (env) return { env };
    if (value) return { unread: value };
  }
  if (source === '') return {};
  const env = envFromText(vm.name) ?? envFromText(vm.folder ?? '') ?? envFromText(vm.resourcePool ?? '');
  return env ? { env } : {};
}

// ---------------------------------------------------------------------------
// Disks and facts
// ---------------------------------------------------------------------------

/** "Hard disk 1" is the boot disk whatever controller it sits on; device keys sort SCSI before NVMe and SATA. */
const diskOrdinal = (d        )         => Number(/(\d+)\s*$/.exec(d.label)?.[1] ?? Number(d.key ?? 0));

/**
 * The disks that move with the VM, in GiB, boot disk first: VMDKs only (an RDM
 * is a LUN, not a file). With no disk detail, one disk of the allocated size
 * less the RDMs.
 */
export function movableDisks(vm             )                                                                              {
  const disks = [...(vm.disks ?? [])].sort((a, b) => diskOrdinal(a) - diskOrdinal(b));
  const sizes = disks.filter((d) => !d.raw).map((d) => Math.max(1, Math.ceil(d.capacityGib)));
  const raw = disks.filter((d) => d.raw);
  if (sizes.length === 0) {
    const whole = Math.ceil(Math.max(vm.totalDiskGib ?? 0, vm.provisionedGib - (vm.rdmGib ?? 0)));
    if (whole > 0) sizes.push(whole);
  }
  const rdmGib = raw.length > 0 ? raw.reduce((s, d) => s + d.capacityGib, 0) : (vm.rdmGib ?? 0);
  return { sizes, rdm: raw.length, rdmGib };
}

const tenth = (x        )         => Math.round(x * 10) / 10;

/**
 * Used GiB per movable disk, aligned with `movableDisks(vm).sizes` (boot
 * first), or undefined when the inventory cannot say per disk:
 *
 *  - guest partitions (RVTools vPartition) that name their disk: the sum of
 *    each disk's partitions; a disk no partition names counts as full, so
 *    nothing is shrunk on a guess;
 *  - one movable disk: its partitions' total, else the VM's consumed storage
 *    (`usedGib`, which also counts swap and snapshots, so it errs high);
 *  - several disks and nothing per disk: undefined (a total is not split by guesswork).
 *
 * Never more than the disk's own size.
 */
export function usedPerDisk(vm             )                       {
  const { sizes } = movableDisks(vm);
  if (sizes.length === 0) return undefined;
  const disks = [...(vm.disks ?? [])].sort((a, b) => diskOrdinal(a) - diskOrdinal(b)).filter((d) => !d.raw);
  const parts = vm.partitions ?? [];
  const byKey = new Map                ();
  for (const p of parts) if (p.diskKey !== undefined) byKey.set(p.diskKey, (byKey.get(p.diskKey) ?? 0) + p.consumedGib);
  if (disks.length === sizes.length && disks.some((d) => d.key !== undefined && byKey.has(d.key))) {
    return disks.map((d, i) => {
      const size = sizes[i] ?? 0;
      const used = d.key !== undefined ? byKey.get(d.key) : undefined;
      return used === undefined ? size : tenth(Math.min(used, size));
    });
  }
  if (sizes.length === 1) {
    const size = sizes[0] ?? 0;
    if (parts.length > 0) return [tenth(Math.min(parts.reduce((t, p) => t + p.consumedGib, 0), size))];
    if (vm.usedGib !== undefined) return [tenth(Math.min(Math.max(0, vm.usedGib - (vm.rdmGib ?? 0)), size))];
  }
  return undefined;
}

/**
 * The inventory's one reading of a running VM's demand (`days` 0): CPU as
 * the MHz in use over the MHz it could use, memory as the guest's active
 * memory. One sample covers no window, so `coverage` is 0 and the sizing
 * falls back to the allocated size (addendum A.3.6); the figures are shown,
 * not sized on. Undefined for a VM that is not running, or with neither figure.
 */
export function pointInTimeUtilisation(vm             )                          {
  if (vm.powerState !== 'poweredOn') return undefined;
  const used = vm.cpu?.overallMhz;
  const max = vm.cpu?.maxMhz;
  const cpu = used !== undefined && max !== undefined && max > 0 ? tenth(Math.min(100, (used / max) * 100)) : undefined;
  const active = vm.activeMemoryGib ?? vm.memory?.activeGib;
  const mem = active !== undefined ? tenth(active) : undefined;
  if (cpu === undefined && mem === undefined) return undefined;
  return {
    days: 0,
    samples: 1,
    coverage: 0,
    ...(cpu !== undefined ? { cpuP95Pct: cpu } : {}),
    ...(mem !== undefined ? { memP95Gib: mem } : {}),
  };
}

function factsOf(vm             , collectedAt                    )                {
  const { rdmGib } = movableDisks(vm);
  const disksUsedGib = usedPerDisk(vm);
  const utilisation = pointInTimeUtilisation(vm);
  const shared = (vm.disks ?? []).some((d) => /multiwriter/i.test(d.sharing ?? '') || (d.sharedBus !== undefined && !/nosharing/i.test(d.sharedBus)));
  const ips = vm.ipAddresses && vm.ipAddresses.length > 0 ? vm.ipAddresses : vm.ipAddress ? [vm.ipAddress] : [];
  const active = vm.activeMemoryGib ?? vm.memory?.activeGib;
  const firmware = /efi/i.test(vm.firmware ?? '') ? 'efi' : /bios/i.test(vm.firmware ?? '') ? 'bios' : undefined;
  const raw = guestOsRaw(vm);
  return {
    powerState: vm.powerState,
    ...(rdmGib > 0 ? { rdmGib } : {}),
    ...(shared ? { sharedDisks: true } : {}),
    // RVTools' DirectPath column only says DirectPath is allowed; the fixed-passthrough flag is what counts.
    ...(vm.passthroughHotplug ? { passthrough: true } : {}),
    ...(active !== undefined ? { activeMemoryGib: active } : {}),
    ...(firmware ? { firmware } : {}),
    ...(ips.length > 0 ? { ipAddresses: [...ips] } : {}),
    readiness: assessVm(vm, collectedAt).map((f) => ({ id: f.check.id, severity: f.check.severity })),
    ...(raw ? { guestOsRaw: raw } : {}),
    ...(disksUsedGib ? { disksUsedGib } : {}),
    ...(utilisation ? { utilisation } : {}),
  };
}

/**
 * VM-to-VM affinity rules as dependency hints: each member of a "keep
 * together" rule depends on the others. Anti-affinity and VM-host rules say
 * nothing about dependencies and are left out.
 */
function affinityPeers(vms                        )                                  {
  const groups = new Map                       ();
  for (const vm of vms) {
    const kinds = vm.clusterRules ?? [];
    const rules = vm.clusterRuleNames ?? [];
    rules.forEach((rule, i) => {
      const kind = kinds[i] ?? kinds[0] ?? '';
      if (!/affinity/i.test(kind) || /anti/i.test(kind) || /host/i.test(kind)) return;
      const key = `${(vm.vcenter ?? '').toLowerCase()}|${vm.cluster ?? ''}|${rule}`;
      groups.set(key, [...(groups.get(key) ?? []), vm]);
    });
  }
  const out = new Map                            ();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    for (const vm of members) {
      const peers = members.filter((m) => m !== vm);
      out.set(vm, [...new Set([...(out.get(vm) ?? []), ...peers])]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The adapter
// ---------------------------------------------------------------------------

                                         
                                                                                  
                          
                                      
                                                                                                   
                                 
                                                                                      
                                 
                                                           
                                   
                                                                                        
                       
 

/** The plan's saved Sources settings as options. */
export function inventoryOptions(settings                )                         {
  return {
    scope: settings.scope,
    includePoweredOff: settings.includePoweredOff,
    appAttribute: settings.appAttribute,
    envAttribute: settings.envAttribute,
    ownerAttribute: settings.ownerAttribute,
  };
}

/** One server record per VM (the shared mapping takes it from there). */
export function serverFromVm(
  vm             ,
  attrs                                                                                                   ,
  collectedAt         ,
  dependsOn                    = [],
)                                               {
  const { sizes, rdmGib } = movableDisks(vm);
  const { env, unread } = envOf(vm, attrs.envAttribute);
  const app = appOf(vm, attrs.appAttribute);
  const owner = attrs.ownerAttribute ? attribute(vm, attrs.ownerAttribute) : '';
  const record               = {
    name: vm.name,
    ...(app ? { app } : {}),
    ...(env ? { env } : {}),
    ...(owner ? { owner } : {}),
    os: classifyVm(vm),
    vcpu: vm.vcpu,
    memoryGib: vm.memoryGib,
    disksGib: sizes,
    provisionedGib: Math.max(0, vm.provisionedGib - rdmGib),
    powerState: vm.powerState,
    ...(vm.annotation ? { annotation: vm.annotation } : {}),
    ...(vm.customAttributes ? { attributes: vm.customAttributes } : {}),
    dependsOn,
    sourceKey: scopedKey(vm.vcenter, vm.name),
    ...(inventoryVmSourceUid(vm)?{sourceUid:inventoryVmSourceUid(vm) }:{}),
    facts: factsOf(vm, collectedAt),
    ...(vm.guestOsTools || vm.guestOs ? { guestOs: vm.guestOsTools ?? vm.guestOs ?? '' } : {}),
  };
  return unread ? { record, envUnread: unread } : { record };
}

/**
 * The estate as rows. One workload per `isWorkload` VM in scope (powered-off
 * ones only when asked), inferred databases, app rows, and the import's
 * findings.
 */
export function workloadsFromInventory(inv           , opts                        )               {
  const scoped = scopeInventory(inv, opts.scope);
  const defaults = defaultAttributes(inv);
  const attrs = {
    appAttribute: opts.appAttribute ?? defaults.appAttribute,
    envAttribute: opts.envAttribute ?? defaults.envAttribute,
    ownerAttribute: opts.ownerAttribute ?? defaults.ownerAttribute,
  };
  const collectedAt = inv.source.collectedAt;
  const findings            = [];

  const workloadVms = scoped.vms.filter(isWorkload);
  const off = workloadVms.filter((v) => v.powerState === 'poweredOff');
  const vms = opts.includePoweredOff ? workloadVms : workloadVms.filter((v) => v.powerState !== 'poweredOff');

  if ((opts.scope ?? '').trim() && workloadVms.length === 0) {
    findings.push(warning('plan.sources.scope-empty', `No VMs are in the scope “${opts.scope}”.`, {
      remediation: 'Pick a cluster or folder from the list, or the whole estate.',
    }));
  }

  const peers = affinityPeers(vms);
  const unreadEnv           = [];
  const records = vms.map((vm) => {
    const peerVms=peers.get(vm)??[],uids=peerVms.flatMap(peer=>inventoryVmSourceUid(peer)?[inventoryVmSourceUid(peer) ]:[]);
    const { record, envUnread } = serverFromVm(vm, attrs, collectedAt, peerVms.filter(peer=>!inventoryVmSourceUid(peer)).map(peer=>peer.name).sort());
    if (envUnread) unreadEnv.push(`${vm.name} (“${envUnread}”)`);
    return {...record,...(uids.length?{dependsOnSourceUids:uids}:{})};
  });

  const result = intakeFromServers(records, { source: 'estate', noun: 'VM', on: opts.on ?? isoDay(collectedAt) });

  if (!opts.includePoweredOff && off.length > 0) {
    findings.push(info('plan.sources.powered-off-skipped', `${off.length} powered-off VM${off.length === 1 ? ' was' : 's were'} left out; they are candidates to retire.`, {
      remediation: 'Set “Include powered-off VMs” to Yes to plan them too.',
    }));
  }
  if (unreadEnv.length > 0) {
    const shown = unreadEnv.slice(0, 5).join(', ');
    findings.push(warning('plan.sources.env-unread', `The environment attribute did not read as an environment on ${unreadEnv.length} VM(s), so they are marked prod: ${shown}${unreadEnv.length > 5 ? ' …' : ''}.`, {
      remediation: 'Set Env on the Workloads screen.',
    }));
  }
  const withAffinity = [...peers.keys()].length;
  if (withAffinity > 0) {
    findings.push(info('plan.sources.affinity-hints', `${withAffinity} VM(s) are in DRS keep-together rules; their “Depends on” is filled from those rules as a hint.`));
  }
  return { ...result, findings: [...findings, ...result.findings] };
}

export const VMWARE_ADAPTER                                                   = {
  id: 'vmware',
  label: 'VMware estate (RVTools, PowerCLI or vCenter)',
  itemSource: 'estate',
  parse: workloadsFromInventory,
};
