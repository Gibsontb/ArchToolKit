/**
 * From method to path (addendum A.6.1): which generated script family moves
 * each item.
 *
 *   resolveMovePath(workload, plan, decision) → the server's path, its
 *       alternatives, the valid overrides and the findings;
 *   resolveDbPath(database, plan, decision)   → the same for a database;
 *   movePathFor / dbPathFor                   → just the path;
 *   checkPathOverride                         → whether an override is valid, and why not;
 *   pathFindings                              → the warnings a chosen path carries
 *       (no automatic fallback, a retired or renamed tool, HCX underlay).
 *
 * Every resolution also carries the provider-style `ExecutionMethod`
 * (`METHOD_OF_PATH`), so the UI can show the tool in the provider's words.
 *
 * The server table is A.6.1's, first match wins, for vSphere sources; other
 * sources take their default from the source × target matrix (A.3.4,
 * `matrix.ts`); pattern components take the pattern's path (A.4.2), new
 * services `deploy` (A.9.3), non-x86 sources `specialist` (A.4.8).
 *
 * Pure.
 */

import { error, info, warning, type Finding } from '../../../core/findings.ts';
import { hasRelocateBlocker } from '../decide/disposition.ts';
import { isIaasService } from '../design/compute.ts';
import { serviceStatus, shouldWarn } from '../methodology.ts';
import {
  DB_MOVE_PATH_OPTIONS, DB_SERVICE_LABELS, defaultExecution, labelOf, METHOD_OF_PATH, MOVE_PATH_OPTIONS, OS_LABELS,
  SOURCE_PLATFORM_OPTIONS,
} from '../options.ts';
import { osKind } from '../os.ts';
import type {
  App, Bandwidth, Database, DbMovePath, DbServiceId, ExecutionMethod, ExecutionSettings, ItemDecision, ItemId, MovePath, Plan,
  PlanDecision, SourcePlatform, Workload,
} from '../types.ts';
import type { ExecPath } from './contract.ts';
import { EXEC_TARGET_LABELS, execTargetOf, matrixCell, NON_X86_SOURCES, type ExecTarget } from './matrix.ts';

export interface PathResolution<P extends ExecPath> {
  readonly item: ItemId;
  readonly kind: 'workload' | 'database';
  /** undefined: the item is not moved (retained) or has no target. */
  readonly path?: P;
  /** The provider-style execution method of `path`. */
  readonly method?: ExecutionMethod;
  /** Servers: the matrix column. */
  readonly target?: ExecTarget;
  /** Databases: the target service. */
  readonly service?: DbServiceId;
  readonly source?: SourcePlatform;
  /** The path the rules chose, before any override. */
  readonly default?: P;
  readonly alternatives: readonly P[];
  /** Every path an override may choose (the default included). */
  readonly valid: readonly P[];
  readonly overridden: boolean;
  /** An override that was refused, and why; the default applies. */
  readonly refused?: { readonly path: string; readonly reason: string };
  readonly why: string;
  readonly findings: readonly Finding[];
}

export const pathLabel = (path: ExecPath): string => (isMovePath(path) ? labelOf(MOVE_PATH_OPTIONS, path) : labelOf(DB_MOVE_PATH_OPTIONS, path));
export const isMovePath = (p: string): p is MovePath => MOVE_PATH_OPTIONS.some((o) => o.value === p);
export const isDbMovePath = (p: string): p is DbMovePath => DB_MOVE_PATH_OPTIONS.some((o) => o.value === p);

// ---------------------------------------------------------------------------
// Facts the warnings rest on
// ---------------------------------------------------------------------------

export interface FallbackFact {
  readonly text: string;
  readonly remediation: string;
  readonly source: string;
  readonly verification: 'V-DOC' | 'I';
}
/**
 * Paths whose tool gives no automatic way back once cut over (methodology
 * research 6(e) 16): the rollback is manual, or the source is gone.
 */
export const NO_AUTO_FALLBACK: Readonly<Partial<Record<ExecPath, FallbackFact>>> = Object.freeze({
  'aws-mgn': {
    text: 'AWS Transform MGN has no failback: once cut over, the way back is a manual restart of the source.',
    remediation: 'Keep the source stopped, not deleted, until the keep-days end; where a failback path is needed, use AWS Elastic Disaster Recovery for the move instead.',
    source: 'https://docs.aws.amazon.com/mgn/latest/ug/General-Questions-FAQ.html',
    verification: 'V-DOC',
  },
  'hcx-rav': {
    text: 'HCX Replication Assisted vMotion removes the source VM at switchover, so there is no retained copy to fall back to.',
    remediation: 'Plan a reverse migration as the rollback, or use HCX Bulk Migration, which keeps the source renamed and powered off.',
    source: 'https://techdocs.broadcom.com/us/en/vmware-cis/vcf/vcf-9-0-and-later/9-0/workload-mobility/vmware-hcx-user-guide-vcf-9-0/migrating-virtual-machines-with-vmware-hcx/understanding-vmware-hcx-replication-assisted-vmotion.html',
    verification: 'I',
  },
  'gcp-m2vm': {
    text: 'Migrate to Virtual Machines rollback is not automated, and data written on the Compute Engine instance is not pushed back to the source.',
    remediation: 'Agree the point of no return with the app owner; after it, a rollback loses the target’s writes unless the app replays them.',
    source: 'https://docs.cloud.google.com/migrate/virtual-machines/docs/5.0/discover/lifecycle',
    verification: 'V-DOC',
  },
  'oracle-zdm-physical': {
    text: 'Zero Downtime Migration does not handle reverse role switches: the fallback to the source standby is manual.',
    remediation: 'Keep the fallback with TGT_RETAIN_DB_UNIQUE_NAME through the observation period and rehearse the manual switchover back.',
    source: 'https://docs.oracle.com/en/database/oracle/zero-downtime-migration/21.5/zdmug/introduction-to-zero-downtime-migration.html',
    verification: 'V-DOC',
  },
  'oracle-zdm-logical': {
    text: 'Zero Downtime Migration (logical) has no automatic reverse replication: a fallback after switchover is set up by hand.',
    remediation: 'Configure reverse replication before cutover, or accept that a rollback loses the target’s writes.',
    source: 'https://docs.oracle.com/en/database/oracle/zero-downtime-migration/21.5/zdmug/introduction-to-zero-downtime-migration.html',
    verification: 'I',
  },
});

/** The `SERVICE_STATUS` rows (methodology.ts) an execution method's tool is tracked under. */
export const METHOD_STATUS_IDS: Readonly<Partial<Record<ExecutionMethod, readonly string[]>>> = Object.freeze({
  'aws-transform-mgn': ['aws-mgn'],
});

/** Broadcom's HCX network underlay minimums (Mbps): below them "HCX operations … are not supported". */
export const HCX_UNDERLAY: Readonly<Partial<Record<MovePath, { readonly mbps: number; readonly mbpsWanOpt?: number; readonly lossPct: number; readonly latencyMs: number }>>> = Object.freeze({
  'hcx-vmotion': { mbps: 250, mbpsWanOpt: 150, lossPct: 0.1, latencyMs: 150 },
  'hcx-rav': { mbps: 250, mbpsWanOpt: 150, lossPct: 0.1, latencyMs: 150 },
  'hcx-bulk': { mbps: 50, lossPct: 1, latencyMs: 150 },
  'hcx-cold': { mbps: 50, lossPct: 1, latencyMs: 150 },
  'hcx-osam': { mbps: 50, lossPct: 1, latencyMs: 150 },
});
export const HCX_UNDERLAY_SOURCE = 'https://techdocs.broadcom.com/us/en/vmware-cis/hcx/vmware-hcx/4-11/vmware-hcx-user-guide-4-11/preparing-for-hcx-installations/network-underlay-minimum-requirements.html';
const BANDWIDTH_MBPS: Readonly<Record<Bandwidth, number>> = { '50m': 50, '100m': 100, '200m': 200, '500m': 500, '1g': 1000, '2g': 2000, '5g': 5000, '10g': 10000, '100g': 100000 };

/**
 * What a chosen path warns about: no automatic fallback; the tool is
 * retired, closed to new customers or out of support (`shouldWarn`), or
 * renamed; HCX paths below Broadcom's underlay minimums, or needing a
 * network extension that is not configured.
 */
export interface StatusLookup {
  readonly serviceStatus: typeof serviceStatus;
  readonly shouldWarn: typeof shouldWarn;
}
const METHODOLOGY: StatusLookup = { serviceStatus, shouldWarn };

export function pathFindings(path: ExecPath, plan: Plan, item?: ItemId, status: StatusLookup = METHODOLOGY): Finding[] {
  const out: Finding[] = [];
  const at = item ? { path: item } : {};
  const fb = NO_AUTO_FALLBACK[path];
  if (fb) {
    out.push(warning('exec.path.no-fallback', `${fb.text}${fb.verification === 'I' ? ' (unverified on the vendor page)' : ''}`, { ...at, remediation: fb.remediation, source: fb.source }));
  }
  const method = METHOD_OF_PATH[path];
  for (const id of [method, ...(METHOD_STATUS_IDS[method] ?? [])]) {
    const s = status.serviceStatus(id);
    if (!s) continue;
    if (status.shouldWarn(id)) {
      out.push(warning('exec.path.tool-retired', `${s.name} is ${s.status.replace(/-/g, ' ')}${s.since ? ` since ${s.since}` : ''}: ${s.note}`, {
        ...at, source: s.source, ...(s.replacement ? { remediation: `Use ${s.replacement}.` } : {}),
      }));
    } else if (s.status === 'renamed' && s.replacement) {
      out.push(info('exec.path.tool-renamed', `${s.name} is now ${s.replacement}; the kit uses the current name.`, { ...at, source: s.source }));
    }
  }
  if (path.startsWith('hcx-')) {
    const hcx = HCX_UNDERLAY[path as MovePath];
    const sites = plan.requirements.sites;
    if (hcx && sites.length) {
      const mbps = Math.min(...sites.map((s) => BANDWIDTH_MBPS[s.bandwidth]));
      if (mbps < (hcx.mbpsWanOpt ?? hcx.mbps)) {
        out.push(warning('exec.hcx.underlay', `${pathLabel(path)} needs at least ${hcx.mbpsWanOpt ?? hcx.mbps} Mbps between the sites (${hcx.lossPct}% loss, ${hcx.latencyMs} ms at most); the slowest site link is ${mbps} Mbps.`, { ...at, source: HCX_UNDERLAY_SOURCE, remediation: 'Raise the link, or use HCX Bulk Migration.' }));
      } else if (hcx.mbpsWanOpt && mbps < hcx.mbps) {
        out.push(info('exec.hcx.underlay-wan-opt', `${pathLabel(path)} at ${mbps} Mbps needs HCX WAN Optimization (${hcx.mbpsWanOpt} Mbps with it, ${hcx.mbps} without); WAN Optimization is in VCF 9.1, not 9.0.`, { ...at, source: HCX_UNDERLAY_SOURCE }));
      }
    }
    if ((path === 'hcx-vmotion' || path === 'hcx-rav') && !(plan.execution?.hcx?.extend.length)) {
      out.push(warning('exec.hcx.needs-extension', `${pathLabel(path)} needs the item's network extended, and no port group is extended in the HCX settings.`, { ...at, remediation: 'Tick the port groups to extend under Execute › Settings › HCX, or use HCX Bulk Migration.' }));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Servers
// ---------------------------------------------------------------------------

interface Candidates<P extends ExecPath> {
  readonly default?: P;
  readonly alternatives: readonly P[];
  /** Paths that would otherwise be offered, and why they are not valid here. */
  readonly invalid: ReadonlyMap<string, string>;
  readonly why: string;
  readonly findings: readonly Finding[];
  readonly target?: ExecTarget;
  readonly service?: DbServiceId;
  /** Why any other path is not valid, when the item itself rules it out. */
  readonly reasonFor?: (path: string) => string | undefined;
}

const TOOL_PATHS: readonly MovePath[] = ['aws-mgn', 'azure-migrate', 'azure-migrate-hyperv', 'azure-migrate-agent', 'gcp-m2vm', 'gcp-image-import', 'oci-ocm', 'hcx-osam', 'vcf-converter'];
const POWERED_ON_PATHS: readonly MovePath[] = ['hcx-rav', 'hcx-vmotion', 'xvc-vmotion'];
const LEGACY_TYPES = new Set(['aix', 'ibm-i', 'solaris-sparc', 'hp-ux', 'mainframe']);

export function originOf(w: Workload): SourcePlatform {
  return w.origin ?? w.sourceRef?.platform ?? 'vsphere';
}

function appOf(plan: Plan, w: Workload): App | undefined {
  return plan.apps.find((a) => a.name === w.app);
}

function settingsOf(plan: Plan): Pick<ExecutionSettings, 'pathOverrides' | 'vcfImportClusters'> {
  return { pathOverrides: plan.execution?.pathOverrides ?? {}, vcfImportClusters: plan.execution?.vcfImportClusters ?? [] };
}

/** Why a server path is not valid for this workload (whatever the matrix says), or undefined. */
function serverInvalidReason(path: MovePath, w: Workload, plan: Plan, target: ExecTarget | undefined): string | undefined {
  if (path === 'aws-mgn' && hasRelocateBlocker(w)) return 'RDM, shared disk or passthrough source metadata requires a separate reviewed architecture, data migration and recovery runbook; AWS MGN execution is withheld';
  const kind = osKind(w.os);
  if (TOOL_PATHS.includes(path) && kind === 'other' && w.os !== 'unknown') {
    return `the guest OS (${OS_LABELS[w.os]}) is not one ${pathLabel(path)} supports`;
  }
  if (POWERED_ON_PATHS.includes(path) && w.facts?.powerState === 'poweredOff') return `${pathLabel(path)} needs a powered-on VM`;
  if (path === 'xvc-vmotion' && target !== 'vcf') return 'Cross-vCenter vMotion needs both vCenters under your control (VCF on-premises), 7.0 U1c or later';
  if (path === 'vcf-import') {
    const cluster = w.sourceRef?.cluster;
    if (target !== 'vcf') return 'VCF Import converges a cluster in place, so the target must be VCF on-premises';
    if (!cluster || !settingsOf(plan).vcfImportClusters.includes(cluster)) return 'the source cluster is not converged as a whole (add it to the VCF Import clusters)';
  }
  if ((path === 'sap-hsr' || path === 'sap-backup-restore') && w.workloadType !== 'sap-hana') return 'SAP HANA paths are for SAP HANA servers';
  return undefined;
}

function patternPath(w: Workload, app: App | undefined): MovePath | undefined {
  const type = w.workloadType;
  const pattern = app?.pattern;
  if (type === 'sap-hana') return 'sap-hsr';
  if (type === 'k8s-node' || type === 'openshift-node' || ((pattern === 'kubernetes' || pattern === 'openshift') && w.role !== 'db')) return 'k8s-velero';
  if (type?.startsWith('appliance-') || pattern?.startsWith('appliance-')) return 'appliance-rebuild';
  return undefined;
}

function saasPath(w: Workload, app: App | undefined): MovePath | undefined {
  if (w.workloadType === 'exchange' || app?.pattern === 'exchange') return 'saas-exchange';
  if (w.workloadType === 'sharepoint' || app?.pattern === 'sharepoint') return 'saas-sharepoint';
  return undefined;
}

function serverCandidates(w: Workload, plan: Plan, d: ItemDecision | undefined): Candidates<MovePath> {
  const none = (why: string, findings: Finding[] = []): Candidates<MovePath> => ({ alternatives: [], invalid: new Map(), why, findings });
  const one = (p: MovePath, why: string, alternatives: readonly MovePath[] = [], extra: Partial<Candidates<MovePath>> = {}): Candidates<MovePath> =>
    ({ default: p, alternatives, invalid: new Map(), why, findings: [], ...extra });
  if (!d) return none('not in the decision');
  const app = appOf(plan, w);
  const origin = originOf(w);

  // Check current facts independently of disposition and persisted path overrides.
  // Older decisions can still say replicate after an explicit application rehost route.
  const awsIntent = d.chosen?.platform === 'aws' || w.pin === 'aws' || (plan.requirements.allowed.length === 1 && plan.requirements.allowed[0] === 'aws') || plan.execution?.pathOverrides[w.id] === 'aws-mgn';
  if (hasRelocateBlocker(w) && awsIntent && (d.method === 'replicate' || d.method === 'relocate-hcx' || d.disposition === 'rehost')) {
    return none('Requested migration route recorded; RDM/shared-device architecture and recovery work must be resolved manually before execution', [error('exec.path.source-storage-blocked', `${w.name}: AWS MGN is not runnable for the current RDM, shared disk or passthrough source metadata. A shared-storage ledger does not remove this blocker.`, {path:w.id,remediation:'Resolve the actual source storage design and refresh inventory evidence; do not force a legacy aws-mgn path override.'})]);
  }

  if (d.method === 'none') {
    if (d.disposition === 'retire') return one('retire', 'retired');
    if (d.disposition === 'repurchase') {
      const saas = saasPath(w, app);
      return saas ? one(saas, 'replaced by the SaaS service: the content moves with the provider’s tooling', ['retire']) : one('retire', 'replaced by a bought product or service; the server is retired after the switch');
    }
    return none('retained: not moved');
  }
  if (d.disposition === 'new' || w.synthetic) return one('deploy', 'a new service: built and deployed, not moved');

  const platform = d.chosen?.platform;
  if (!platform) {
    return none('no target platform', [warning('exec.path.no-target', `${w.name} has no target platform, so it has no move path.`, { path: w.id, remediation: 'Resolve the eliminations in the decision, or pin a platform.' })]);
  }
  const target = execTargetOf(d.method, platform);
  const findings: Finding[] = [];

  if (d.method === 'rebuild') return one('rebuild', 'rebuilt from an image, configured, and its data copied', [], { target });
  if (d.method === 'managed-db') return one('with-db', 'the server is not moved: its database moves to a managed service', [], { target });

  // Non-x86 and legacy platforms: no replication tool exists.
  if (NON_X86_SOURCES.includes(origin) || (w.workloadType && LEGACY_TYPES.has(w.workloadType))) {
    return one('specialist', `no replication tool moves ${labelOf(SOURCE_PLATFORM_OPTIONS, origin)}: assessment, target recommendation and runbook`, ['rebuild'], { target });
  }

  const pattern = patternPath(w, app);
  const cell = matrixCell(origin, target);
  let def: MovePath;
  let alternatives: MovePath[];
  let why: string;
  if (pattern) {
    def = pattern;
    alternatives = pattern === 'sap-hsr' ? ['sap-backup-restore', cell.default, ...cell.alternatives] : [cell.default];
    why = `a component of a ${pattern === 'sap-hsr' ? 'SAP HANA' : pattern === 'k8s-velero' ? 'Kubernetes' : 'network appliance'} pattern`;
  } else if (origin === 'vsphere' && (target === 'vcf' || target === 'vmware-cloud')) {
    const cluster = w.sourceRef?.cluster;
    const critical = app?.latencyToOnPrem === 'critical' || w.criticality === 'tier0';
    const off = w.facts?.powerState === 'poweredOff';
    const xvc: MovePath[] = target === 'vcf' ? ['xvc-vmotion'] : [];
    if (target === 'vcf' && cluster && settingsOf(plan).vcfImportClusters.includes(cluster)) {
      def = 'vcf-import';
      alternatives = [];
      why = `its source cluster (${cluster}) is converged into VCF as a whole`;
    } else if (off) {
      def = 'hcx-cold';
      alternatives = ['hcx-bulk'];
      why = 'powered off: HCX Cold Migration';
    } else if (critical) {
      def = 'hcx-rav';
      alternatives = ['hcx-vmotion', 'hcx-bulk', ...xvc];
      why = app?.latencyToOnPrem === 'critical' ? 'its app is latency-critical: a live switchover' : 'tier 0: a live switchover';
    } else {
      def = 'hcx-bulk';
      alternatives = ['hcx-rav', 'hcx-vmotion', ...xvc];
      why = 'vSphere to VMware: HCX Bulk Migration, switched over in the window';
    }
  } else {
    def = cell.default;
    alternatives = [...cell.alternatives];
    why = `${labelOf(SOURCE_PLATFORM_OPTIONS, origin)} to ${EXEC_TARGET_LABELS[target]}${cell.note ? `: ${cell.note}` : ''}`;
    if (def === 'rebuild' && (d.method === 'replicate' || d.method === 'relocate-hcx')) {
      const oci = target === 'oci';
      findings.push(info(oci ? 'exec.oci.source-unsupported' : 'exec.path.no-replication-tool',
        `${w.name}: no replication tool moves ${labelOf(SOURCE_PLATFORM_OPTIONS, origin)} to ${EXEC_TARGET_LABELS[target]}, so it is rebuilt.`,
        { path: w.id, ...(cell.source ? { source: cell.source } : {}) }));
    }
    if (cell.verification === 'I') findings.push(info('exec.path.unverified', `${w.name}: ${pathLabel(def)} from ${labelOf(SOURCE_PLATFORM_OPTIONS, origin)} is unconfirmed on the vendor page.`, { path: w.id, ...(cell.source ? { source: cell.source } : {}) }));
  }
  if (!alternatives.includes('rebuild') && def !== 'rebuild') alternatives.push('rebuild');

  const invalid = new Map<string, string>();
  for (const p of [def, ...alternatives]) {
    const reason = serverInvalidReason(p, w, plan, target);
    if (reason) invalid.set(p, reason);
  }
  if (invalid.has(def)) {
    const next = alternatives.find((p) => !invalid.has(p)) ?? 'rebuild';
    findings.push(info('exec.path.default-invalid', `${w.name}: ${pathLabel(def)} does not apply (${invalid.get(def)}), so ${pathLabel(next)} is used.`, { path: w.id }));
    why = `${why}; ${pathLabel(def)} does not apply`;
    def = next;
  }
  return {
    default: def, alternatives: dedupe(alternatives.filter((p) => p !== def)), invalid, why, findings, target,
    reasonFor: (p) => (isMovePath(p) ? serverInvalidReason(p, w, plan, target) : undefined),
  };
}

// ---------------------------------------------------------------------------
// Databases
// ---------------------------------------------------------------------------

const ORACLE_PHYSICAL: readonly DbServiceId[] = ['oci-basedb', 'oci-exacs', 'aws-odb-exadata', 'azure-odb-exadata', 'google-odb-exadata', 'google-odb-basedb'];
const ORACLE_LOGICAL: readonly DbServiceId[] = ['oci-adb', 'aws-odb-adb', 'azure-odb-adb', 'google-odb-adb'];
const MI_LINK_VERSIONS = new Set(['sql-2016', 'sql-2017', 'sql-2019', 'sql-2022', 'sql-2025']);
const MI_LINK_SOURCE = 'https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/managed-instance-link-feature-overview';

type Native = { readonly default: DbMovePath; readonly alternatives: readonly DbMovePath[]; readonly why: string; readonly findings?: readonly Finding[] };

/** The engine's own path to a service, when its VM does not carry it (A.6.1 database table, A.4.9). */
function nativeDbPath(db: Database, service: DbServiceId, iaas: boolean): Native | undefined {
  const s = service;
  const on = (...ids: DbServiceId[]): boolean => ids.includes(s);
  switch (db.engine) {
    case 'oracle':
      if (ORACLE_PHYSICAL.includes(s)) return { default: 'oracle-zdm-physical', alternatives: ['oracle-dataguard', 'oracle-rman'], why: 'Oracle to a Base Database / Exadata service: ZDM physical' };
      if (ORACLE_LOGICAL.includes(s)) return { default: 'oracle-zdm-logical', alternatives: ['oci-dms', 'oracle-datapump'], why: 'Oracle to Autonomous Database: ZDM logical' };
      if (on('aws-rds', 'aws-rds-custom')) return { default: 'aws-dms', alternatives: ['oracle-datapump'], why: 'Oracle to Amazon RDS: AWS DMS with a Data Pump full load' };
      if (iaas) return { default: 'oracle-dataguard', alternatives: ['oracle-rman', 'oracle-datapump'], why: 'Oracle on a rebuilt VM: a Data Guard standby, then switchover' };
      return undefined;
    case 'sqlserver':
      if (on('azure-sqlmi')) {
        if (MI_LINK_VERSIONS.has(db.version)) {
          const f = db.version === 'sql-2016' ? [info('exec.db.mi-link-sp3', `${db.name}: the Managed Instance link needs SQL Server 2016 SP3 or later; check the service pack.`, { path: db.id, source: MI_LINK_SOURCE })] : [];
          return { default: 'sql-mi-link', alternatives: ['sql-mi-lrs'], why: 'SQL Server to Managed Instance: the Managed Instance link', findings: f };
        }
        return { default: 'sql-mi-lrs', alternatives: [], why: 'SQL Server before 2016 to Managed Instance: Log Replay Service' };
      }
      if (on('azure-sqldb')) return { default: 'azure-dms', alternatives: [], why: 'SQL Server to Azure SQL Database: Azure DMS (offline)' };
      if (on('aws-rds', 'aws-rds-custom')) return { default: 'sql-rds-native', alternatives: ['aws-dms'], why: 'SQL Server to Amazon RDS: native backup, NORECOVERY and a log chain' };
      if (on('google-cloudsql')) return { default: 'gcp-dms', alternatives: [], why: 'SQL Server to Cloud SQL: Database Migration Service from backup files' };
      if (iaas) {
        return db.ha === 'sql-ag'
          ? { default: 'sql-ag-seeding', alternatives: ['sql-log-shipping', 'sql-backup-url'], why: 'SQL Server with an availability group, on a rebuilt VM: AG automatic seeding' }
          : { default: 'sql-log-shipping', alternatives: ['sql-ag-seeding', 'sql-backup-url'], why: 'SQL Server on a rebuilt VM: log shipping' };
      }
      return undefined;
    case 'postgres':
      if (on('aws-rds', 'aws-aurora')) return { default: 'aws-dms', alternatives: ['pg-logical'], why: 'PostgreSQL to Amazon RDS / Aurora: AWS DMS' };
      if (on('azure-pg-flex')) return { default: 'azure-pg-migration', alternatives: ['pg-logical'], why: 'PostgreSQL to Flexible Server: the Azure migration service' };
      if (on('google-cloudsql', 'google-alloydb')) return { default: 'gcp-dms', alternatives: ['pg-logical'], why: 'PostgreSQL to Cloud SQL / AlloyDB: Database Migration Service' };
      if (on('oci-pg') || iaas) return { default: 'pg-logical', alternatives: ['pg-dump'], why: 'PostgreSQL: logical replication' };
      return undefined;
    case 'mysql':
    case 'mariadb':
      if (on('google-cloudsql')) {
        return db.engine === 'mysql'
          ? { default: 'gcp-dms', alternatives: [], why: 'MySQL to Cloud SQL: Database Migration Service' }
          : { default: 'mysql-dump', alternatives: [], why: 'MariaDB to Cloud SQL for MySQL: dump and load (Cloud SQL has no MariaDB)' };
      }
      if (on('oci-mysql-heatwave')) {
        return db.engine === 'mysql'
          ? { default: 'oci-dms', alternatives: ['mysql-replication'], why: 'MySQL to HeatWave: OCI Database Migration' }
          : { default: 'mysql-dump', alternatives: ['mysql-replication'], why: 'MariaDB to HeatWave MySQL: dump and load' };
      }
      if (on('aws-rds', 'aws-aurora')) return { default: 'mysql-replication', alternatives: ['aws-dms', 'mysql-dump'], why: `${db.engine === 'mysql' ? 'MySQL' : 'MariaDB'} to Amazon RDS / Aurora: binlog replication` };
      if (on('azure-mysql-flex') || iaas) return { default: 'mysql-replication', alternatives: ['mysql-dump'], why: `${db.engine === 'mysql' ? 'MySQL' : 'MariaDB'}: binlog replication` };
      return undefined;
    case 'db2':
      if (on('aws-rds-db2')) return { default: 'db2-backup-restore', alternatives: [], why: 'Db2 to Amazon RDS for Db2: online backup and logs' };
      if (iaas) return { default: 'db2-hadr', alternatives: ['db2-backup-restore'], why: 'Db2 on a rebuilt VM: HADR' };
      return undefined;
    case 'sybase-ase':
      return iaas ? { default: 'ase-dump-load', alternatives: [], why: 'SAP ASE: dump and load' } : undefined;
    case 'informix':
      return iaas ? { default: 'informix-backup-restore', alternatives: [], why: 'Informix: onbar / ontape backup and restore' } : undefined;
    case 'mongodb':
      if (on('aws-docdb')) return { default: 'aws-dms', alternatives: [], why: 'MongoDB to DocumentDB: AWS DMS' };
      if (on('azure-documentdb', 'oci-adb-mongo') || iaas) return { default: 'mongo-mongosync', alternatives: [], why: 'MongoDB: mongosync' };
      return undefined;
    case 'redis':
      if (iaas) return { default: 'redis-replicaof', alternatives: ['redis-rdb-import'], why: 'Redis on a VM: REPLICAOF' };
      if (on('aws-elasticache', 'aws-memorydb', 'azure-managed-redis', 'google-memorystore', 'oci-cache')) return { default: 'redis-rdb-import', alternatives: [], why: 'Redis to a managed cache: RDB import' };
      return undefined;
    case 'cassandra':
      if (on('aws-keyspaces')) return { default: 'cassandra-zdm-proxy', alternatives: [], why: 'Cassandra to Keyspaces: ZDM proxy (dual write)' };
      if (on('azure-cassandra-mi') || iaas) return { default: 'cassandra-ring-join', alternatives: iaas ? ['cassandra-zdm-proxy'] : [], why: 'Cassandra: join the ring, then decommission' };
      return undefined;
    case 'elasticsearch':
      if (on('aws-opensearch', 'oci-opensearch') || iaas) return { default: 'es-snapshot-restore', alternatives: ['es-reindex-remote'], why: 'Elasticsearch / OpenSearch: snapshot and restore' };
      return undefined;
    default:
      return undefined;
  }
}

function dbCandidates(db: Database, plan: Plan, decision: PlanDecision): Candidates<DbMovePath> {
  const none = (why: string, findings: Finding[] = []): Candidates<DbMovePath> => ({ alternatives: [], invalid: new Map(), why, findings });
  const d = decision.items[db.id];
  if (!d) return none('not in the decision');
  if (d.method === 'none') return none(d.disposition === 'retire' ? 'retired with its servers' : 'not moved');
  const service = d.chosen?.service;
  if (!service) {
    return none('no target service', [warning('exec.path.no-target', `${db.name} has no target service, so it has no move path.`, { path: db.id, remediation: 'Resolve the eliminations in the decision, or pin a service.' })]);
  }
  if(d.disposition==='new')return{default:'deploy',alternatives:[],invalid:new Map(),why:'A new database service: provision an empty target, not migrate a source.',findings:[],service};
  const iaas = isIaasService(service);
  const hosts = plan.workloads.filter((w) => db.hosts.includes(w.name));
  const hostsMove = hosts.length > 0 && hosts.every((h) => {
    const m = decision.items[h.id]?.method;
    return m === 'replicate' || m === 'relocate-hcx';
  });
  const native = nativeDbPath(db, service, iaas);
  const invalid = new Map<string, string>();
  if (!hostsMove) invalid.set('with-vm', hosts.length ? 'its servers are rebuilt, so the database does not move inside them' : 'no host server is known for it');
  if (iaas && hostsMove) {
    const alternatives = native ? [native.default, ...native.alternatives] : [];
    return { default: 'with-vm', alternatives, invalid, why: 'IaaS on a server that is itself replicated or relocated: it moves inside its VM', findings: [], service };
  }
  if (db.engine === 'sap-hana') {
    return none('SAP HANA moves with its server on the SAP HANA path (sap-hsr)', [info('exec.db.sap-hana', `${db.name}: SAP HANA moves by HANA System Replication on its server's path.`, { path: db.id })]);
  }
  if (!native) {
    return none(`no path for ${db.engine} to ${DB_SERVICE_LABELS[service]}`, [warning('exec.db.no-path', `${db.name}: the kit has no path for ${db.engine} to ${DB_SERVICE_LABELS[service]}.`, { path: db.id, remediation: 'Move it by hand and record the transitions in the tracker, or choose another service.' })]);
  }
  return { default: native.default, alternatives: native.alternatives, invalid, why: native.why, findings: native.findings ?? [], service };
}

// ---------------------------------------------------------------------------
// Resolution and overrides
// ---------------------------------------------------------------------------

function dedupe<T>(xs: readonly T[]): T[] {
  return [...new Set(xs)];
}

function resolve<P extends ExecPath>(
  id: ItemId, kind: 'workload' | 'database', name: string, c: Candidates<P>, plan: Plan, isKind: (p: string) => p is P, source?: SourcePlatform,
): PathResolution<P> {
  const valid = c.default ? dedupe([c.default, ...c.alternatives]).filter((p) => !c.invalid.has(p)) : [];
  const findings: Finding[] = [...c.findings];
  let path = c.default;
  let overridden = false;
  let refused: PathResolution<P>['refused'];
  const override = plan.execution?.pathOverrides[id];
  if (override !== undefined && override !== c.default) {
    const reason = !isKind(override)
      ? `${override} is a ${kind === 'workload' ? 'database' : 'server'} path`
      : !c.default
        ? 'the item is not moved'
        : c.invalid.get(override) ?? (valid.includes(override) ? undefined : c.reasonFor?.(override) ?? `${pathLabel(override)} is not a path for this item (${c.why})`);
    if (reason === undefined && isKind(override)) {
      path = override;
      overridden = true;
    } else {
      refused = { path: override, reason: reason ?? 'not valid' };
      findings.push(warning('exec.path.override-refused', `${name}: the path override ${override} is refused: ${refused.reason}.`, {
        path: `execution.pathOverrides.${id}`, remediation: `Choose one of: ${valid.join(', ') || 'none'}.`,
      }));
    }
  }
  if (path) findings.push(...pathFindings(path, plan, id));
  return {
    item: id, kind, alternatives: c.alternatives, valid, overridden, why: overridden ? `overridden (default ${c.default}: ${c.why})` : c.why, findings,
    ...(path ? { path, method: METHOD_OF_PATH[path] } : {}),
    ...(c.default ? { default: c.default } : {}),
    ...(c.target ? { target: c.target } : {}),
    ...(c.service ? { service: c.service } : {}),
    ...(source ? { source } : {}),
    ...(refused ? { refused } : {}),
  };
}

/** A server's path with its alternatives, valid overrides and findings. */
export function resolveMovePath(w: Workload, plan: Plan, decision: PlanDecision): PathResolution<MovePath> {
  return resolve(w.id, 'workload', w.name, serverCandidates(w, plan, decision.items[w.id]), plan, isMovePath, originOf(w));
}

/** A database's path with its alternatives, valid overrides and findings. */
export function resolveDbPath(db: Database, plan: Plan, decision: PlanDecision): PathResolution<DbMovePath> {
  return resolve(db.id, 'database', db.name, dbCandidates(db, plan, decision), plan, isDbMovePath);
}

/** The server's move path (override applied when valid); undefined when it is not moved. */
export function movePathFor(w: Workload, plan: Plan, decision: PlanDecision): MovePath | undefined {
  return resolveMovePath(w, plan, decision).path;
}

/** The database's move path (override applied when valid); undefined when it is not moved. */
export function dbPathFor(db: Database, plan: Plan, decision: PlanDecision): DbMovePath | undefined {
  return resolveDbPath(db, plan, decision).path;
}

/** Whether `path` may be chosen for the item, and the reason when it may not (for the Path dropdown). */
export function checkPathOverride(
  item: Workload | Database, plan: Plan, decision: PlanDecision, path: ExecPath,
): { readonly ok: true } | { readonly ok: false; readonly reason: string } {
  const probe: Plan = { ...plan, execution: { ...(plan.execution ?? defaultExecution()), pathOverrides: { ...(plan.execution?.pathOverrides ?? {}), [item.id]: path } } };
  const r = 'engine' in item ? resolveDbPath(item, probe, decision) : resolveMovePath(item, probe, decision);
  if (r.path === path) return { ok: true };
  return { ok: false, reason: r.refused?.reason ?? 'not valid for this item' };
}


/** Every workload and database of the plan, resolved (retained items included, with no path). */
export function resolvePlanPaths(plan: Plan, decision: PlanDecision): {
  readonly workloads: readonly PathResolution<MovePath>[];
  readonly databases: readonly PathResolution<DbMovePath>[];
} {
  return {
    workloads: plan.workloads.map((w) => resolveMovePath(w, plan, decision)),
    databases: plan.databases.map((db) => resolveDbPath(db, plan, decision)),
  };
}
