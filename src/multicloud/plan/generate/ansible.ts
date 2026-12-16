import{azureLinuxGuestIdentity,assertAzureLinuxGuestIdentityAllowed}from'../azure-linux-guest-identity.ts';
import{commercialNewRdsEfsParts}from'../aws-new-rds-efs.ts';
import{isCommercialNewSqlServer}from'../aws-new-sqlserver.ts';
import{commercialNewEfsParts}from'../aws-new-efs.ts';
import{commercialNewKafkaParts}from'../aws-new-kafka.ts';
import{commercialVdiPersonalParts}from'../aws-vdi-personal.ts';
import{commercialDefaultFileShareParts}from'../aws-default-file-share.ts';
import{commercialDefaultStaticParts}from'../aws-default-static-site.ts';
import{assertNewDefaultTemplateReleaseAllowed}from'../new-default-template-policy.ts';
import{commercialDefaultMessagingParts}from'../aws-default-messaging.ts';
import{commercialDefaultBatchParts}from'../aws-default-batch.ts';
import{commercialDefaultApiParts}from'../aws-default-api.ts';
import{commercialNewEventInfrastructure}from'../aws-new-event-infrastructure.ts';
import{commercialDefaultWebAppParts}from'../aws-default-webapp.ts';
import{commercialNewManagedContainerComposition}from'../aws-new-managed-container-composition.ts';
import{commercialNewLinuxRdsComposition,newLinuxRdsGuide}from'../aws-new-linux-rds-composition.ts';
import{assertNewManagedRdsCreationAllowed}from'../new-managed-rds-policy.ts';
import{isCommercialNewWindowsDeployment,newWindowsCreationFindings}from'../aws-new-windows-deployment.ts';
import {govWindowsTransport} from '../aws-gov-windows.ts';
import{newLinuxGuestIdentity,newLinuxDeploymentEnvironments}from'../aws-new-linux-deployment.ts';
import{isSourceFreeInfrastructure,infrastructureGuide,infrastructureGuideFile,isCommercialNewManagedRds,newPostgresEnvironments}from'../new-service-infrastructure.ts';
import { assertWizardHandoffExportAllowed } from '../intake/wizard-handoff-policy.ts';
import {assertDependencyExportAllowed} from '../dependencies.ts';
/**
 * Ansible composition: a decided, designed plan becomes one Ansible project
 * (base design 2.7.4, addendum A.12.3), built with the kit's `buildSite` from
 * the "From a migration plan" blueprints:
 *
 *   planToSite    the site items, in order, each with the host pattern it runs
 *                 on and the answers the plan gives it;
 *   ansibleFiles  those items built into `ansible/` (playbooks/, roles/,
 *                 site.yml), plus the inventories, group_vars, host_vars,
 *                 vault.yml.example, the README and the settings envelope the
 *                 Ansible page loads.
 *
 * Site order (NN is the playbook number):
 *
 *   00 reachable   10 Linux baseline   11 Windows baseline
 *   12 VMware Tools removal   13 cloud agents   14 source tools (when the kit has it)
 *   15 domain controllers   20 / 21 domain join
 *   30 Oracle  31 SQL Server (Windows)  32 SQL Server (Linux)  33 availability groups
 *   34 PostgreSQL  35 MySQL / MariaDB
 *   40 IIS  41 NGINX   45 app configuration components, in their order
 *   50 monitoring   60 validate
 *
 * An item is left out when its pattern matches no host. Plays that run
 * everywhere use `all:!sources`, so the source machines listed for the freeze
 * steps are never configured.
 *
 * The layout is the kit's `playbookDir` layout: playbooks/ with the
 * templates and files beside them, roles/ at the top (roles_path), and
 * group_vars/ and host_vars/ under inventory/, which Ansible reads for
 * playbooks in any folder.
 */

import { info, warning, type Finding } from '../../../core/findings.ts';
import { readYaml, type YamlData } from '../../../core/yaml-read.ts';
import type { Json } from '../../../editor/doc.ts';
import { findAnsibleBlueprint } from '../../../ansible/blueprints/index.ts';
import { collectionVersion } from '../../../ansible/module-blueprints.ts';
import { buildSite } from '../../../ansible/site.ts';
import { renderYaml, type YamlValue } from '../../../ansible/yaml.ts';
import type { Blueprint } from '../../../kit/blueprint.ts';
import { writeSettings } from '../../../kit/settings-file.ts';
import type { BlueprintLookup, StackItem } from '../../../kit/stack.ts';
import { PLATFORM_LABELS, slugName } from '../options.ts';
import type { AnsibleSettingsEnvelope, Plan, PlanDecision, Platform, SecurityBaseline, TargetDesign,Env } from '../types.ts';
import {
  awsAnsibleIdentity,componentGroup, DYNAMIC_FILES, DYNAMIC_PLUGINS, dynamicInventory, groupsInPattern, groupVars, hostsMatching, hostVarsFor, KNOWN_VAULT_NAMES,
  inventoryModel, onPremDcAddresses, renderHostVars, safeGroup, securityAgents, skeletonInventory, sourcesInventory, vaultExample, vaultNamesIn,
  vmwareInventory, type DynamicPlatform, type InventoryModel, type PlanInventoryOptions,
} from './inventory.ts';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface PlanToSiteOptions extends PlanInventoryOptions {
  readonly deploymentEnvironments?:readonly Env[];
  /** Where blueprints are found; `findAnsibleBlueprint` by default. */
  readonly lookup?: BlueprintLookup;
}

export interface PlanSite {
  readonly items: StackItem[];
  readonly stackName: string;
  /** The hosts and groups the items were matched against. */
  readonly model: InventoryModel;
  readonly findings: Finding[];
}

/** The folder the playbooks go in. */
export const PLAYBOOK_DIR = 'playbooks';
/** Where the project sits in the generated zip. */
export const ANSIBLE_ROOT = 'ansible';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Short cloud names, for item labels (and so playbook file names). */
const CLOUD_NAME: Readonly<Record<Platform, string>> = { aws: 'AWS', azure: 'Azure', google: 'Google Cloud', oci: 'OCI', vmware: 'VCF' };

const HARDENING: Readonly<Record<SecurityBaseline, string>> = { 'cis-l1': 'cis-l1', 'cis-l2': 'cis-l2', stig: 'stig', internal: 'none' };

/** Keep only the answers a blueprint declares (a lazily loaded one keeps all), as strings. */
function declared(bp: Blueprint, values: Readonly<Record<string, string>>): Record<string, string> {
  if (bp.inputs.length === 0) return { ...values };
  const ids = new Set(bp.inputs.map((i) => i.id));
  return Object.fromEntries(Object.entries(values).filter(([k]) => ids.has(k)));
}

/** The playbook number an item id carries (`mig:NN:<key>`). */
function numberOf(item: StackItem): number | undefined {
  const m = /^mig:(\d{2}):/.exec(item.id);
  return m ? Number(m[1]) : undefined;
}

/** A name of at most 15 characters (NetBIOS), for cluster and listener names. */
const netbios = (s: string): string => s.replace(/[^A-Za-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 15).replace(/-+$/, '');

// ---------------------------------------------------------------------------
// planToSite
// ---------------------------------------------------------------------------

/**
 * The site items for a plan, in order, with the values the Ansible page would
 * save for them. Nothing is built here.
 */
export function planToSite(plan: Plan, decision: PlanDecision, design: TargetDesign, options: PlanToSiteOptions = {}): PlanSite {
  assertNewDefaultTemplateReleaseAllowed(plan);
  assertWizardHandoffExportAllowed(plan,design);
 const windowsErrors=newWindowsCreationFindings(plan,design);if(windowsErrors.length)throw Error(windowsErrors.map(f=>f.message).join(' '));
  const lookup = options.lookup ?? findAnsibleBlueprint;
  const model = inventoryModel(plan, decision, design, options);
  const findings: Finding[] = [...model.findings];
  const items: StackItem[] = [];
  const everyone = [...model.hosts, ...model.sources];
  const req = plan.requirements;
  const hyperscalers = model.platforms.filter((p): p is DynamicPlatform => p !== 'vmware' && model.hosts.some((h) => h.groups.includes(`platform_${p}`)));
  const platform = hyperscalers[0] ?? 'vmware';
  const domain = req.identity.domain?.trim() ?? '';
  const guestIdentity=newLinuxGuestIdentity(plan);if(guestIdentity)findings.push(...guestIdentity.findings);
  const azureIdentity=azureLinuxGuestIdentity(plan,decision,design);if(azureIdentity)findings.push(...azureIdentity.findings);const excludedAzure=new Set(azureIdentity?.excludedWorkloadIds??[]);
  const linuxJoinHosts=azureIdentity?model.hosts.filter(h=>h.kind==='linux'&&!excludedAzure.has(h.id)&&(!guestIdentity||guestIdentity.joinWorkloadIds.includes(h.id))).map(h=>h.name).join(':'):guestIdentity?guestIdentity.joinWorkloadIds.map(id=>awsAnsibleIdentity(plan.id,id).target).join(':'):'os_kind_linux';
  const joins = req.identity.adStrategy !== 'none' && domain !== ''&&(!guestIdentity||guestIdentity.joinWorkloadIds.length>0)&&(!azureIdentity||!!linuxJoinHosts||model.hosts.some(h=>h.kind==='windows'));
  const domainValidationHosts=azureIdentity?model.hosts.filter(h=>!excludedAzure.has(h.id)&&(!guestIdentity||guestIdentity.joinWorkloadIds.includes(h.id))).map(h=>h.name).join(':'):linuxJoinHosts;
  const dcDns = onPremDcAddresses(plan, decision).join(',');

  /** Add an item when its blueprint exists and its pattern matches a host. */
  const add = (nn: number, key: string, blueprintId: string, label: string, values: Record<string, string>, optional = false): boolean => {
    const bp = lookup(blueprintId);
    if (!bp) {
      if (!optional) findings.push(warning('plan.ansible.blueprint-missing', `${label}: the Ansible kit has no ${blueprintId} blueprint, so it is not in the site.`));
      return false;
    }
    const hosts = values.hosts ?? 'all';
    if (hostsMatching(hosts, everyone).length === 0) return false;
    items.push({ id: `mig:${String(nn).padStart(2, '0')}:${key}`, blueprintId, label, values: declared(bp, values) });
    return true;
  };

  const everywhere = 'all:!sources';
  add(0, 'reachable', 'mig_reachable', 'Wait for the hosts', { hosts: everywhere, timeout: '600' });
  add(10, 'linux-baseline', 'mig_linux_baseline', 'Linux baseline', {
    hosts: 'os_kind_linux', platform, timezone: 'UTC', hardening: HARDENING[req.securityBaseline] ?? 'none', licence: 'li',
    update_packages: 'true', reboot: 'true', selinux: 'true', allowed_tcp_ports: '22',
  });
  add(11, 'windows-baseline', 'mig_windows_baseline', 'Windows baseline', {
    hosts: 'os_kind_windows', platform, timezone: 'UTC', hardening: HARDENING[req.securityBaseline] ?? 'none', licence: 'li',
    domain_join: joins ? 'true' : 'false', update: 'true', allowed_tcp_ports: '5986',
  });
  const agents = securityAgents(plan);
  const hasAgents = agents.edr.length + agents.scanner.length > 0;
  if (hyperscalers.length > 0) {
    const onClouds = hyperscalers.map((p) => `platform_${p}`).join(':');
    add(12, 'vmware-tools', 'mig_vmware_tools_removal', 'Remove VMware Tools', { hosts: `${onClouds}:&method_replicate`, platform });
    // The EDR and scanner agents go on every migrated host, VMware ones too.
    add(13, 'cloud-agents', 'mig_cloud_agents', hasAgents ? 'Cloud guest and security agents' : 'Cloud guest agents', { hosts: hasAgents ? everywhere : onClouds, platform });
  } else if (hasAgents) {
    add(13, 'cloud-agents', 'mig_cloud_agents', 'Security agents', { hosts: everywhere, platform });
  }
  // The source-platform tools a replication tool leaves behind (addendum A.3.5); added when the kit has the play.
  add(14, 'source-tools', 'mig_source_tools', 'Source platform tools', { hosts: 'method_replicate', platform }, true);

  // Domain controllers: one play per platform, since the AD site is the platform's.
  for (const pd of design.platforms) {
    if (pd.identity.strategy !== 'extend-dcs' || pd.platform === 'vmware' || !domain) continue;
    const subnets = pd.networks.flatMap((n) => [n.cidr, ...(n.ipv6Cidr ? [n.ipv6Cidr] : [])]);
    add(15, `dc-${pd.platform}`, 'mig_ad_dc_promote', `Domain controllers ${CLOUD_NAME[pd.platform]}`, {
      hosts: `role_ad_dc:&platform_${pd.platform}`, mode: 'extend', domain, site_name: `${pd.platform}-${pd.region}`,
      site_subnets: subnets.join(','), dns_servers: dcDns, kds_root_key: 'true',
    });
  }
  if (joins) {
    add(20, 'windows-join', 'mig_windows_domain_join', 'Join Windows to the domain', {
      hosts: 'os_kind_windows:!role_ad_dc', domain, ou: req.identity.computerOu?.trim() ?? '', dns_servers: dcDns,
    });
    if (req.identity.linuxJoin === 'realmd-sssd') {
      if(linuxJoinHosts)add(21, 'linux-join', 'mig_linux_domain_join', 'Join Linux to the domain', { hosts: linuxJoinHosts, domain, ou: req.identity.computerOu?.trim() ?? '' });
    }
  }

  // Databases on VMs: installed on rebuilt hosts; a replicated host brings its database with it.
  const engineDefault = (engine: string): string => {
    const hit = model.dbHosts.find((d) => d.db.engine === engine);
    return hit ? hit.db.version : '';
  };
  add(30, 'oracle', 'mig_oracle_db', 'Oracle Database', { hosts: 'db_oracle:!method_replicate', version: engineDefault('oracle') === 'oracle-26ai' ? '26ai' : '19c', edition: 'ee' });
  // gMSA service accounts need the domain; without one, SQL Server runs as its virtual accounts.
  add(31, 'mssql-windows', 'mig_mssql_windows', 'SQL Server on Windows', {
    hosts: 'db_sqlserver:&os_kind_windows:!method_replicate', ...(joins ? { domain, service_account_mode: 'gmsa' } : { service_account_mode: 'virtual' }),
  });
  add(32, 'mssql-linux', 'mig_mssql_linux', 'SQL Server on Linux', { hosts: 'db_sqlserver:&os_kind_linux:!method_replicate' });
  for (const ag of model.ags) {
    const slug = slugName(ag.db.name) || 'ag';
    const hosts = model.ags.length === 1 ? 'db_sqlserver_ag' : ag.group;
    const values: Record<string, string> = {
      hosts, platform: ag.platform === 'vmware' ? 'vmware' : ag.platform, ag_name: netbios(slug), database: ag.db.name,
      cluster_name: netbios(`${slug}-clu`), primary: ag.hosts[0]?.name ?? '', listener_name: netbios(`${slug}-lsn`),
    };
    if (add(33, `ag-${safeGroup(slug)}`, 'mig_mssql_ag', `SQL Server AG ${ag.db.name}`, values) && ag.platform !== 'azure') {
      findings.push(warning('plan.ansible.ag-addresses', `${ag.db.name}: the cluster and the listener need a static address in each subnet on ${PLATFORM_LABELS[ag.platform]}; set cluster_ips and listener_ips on the AG item before running.`));
    }
  }
  const clientCidrs = design.platforms.flatMap((pd) => pd.networks.flatMap((n) => [n.cidr, ...(n.ipv6Cidr ? [n.ipv6Cidr] : [])]));
  add(34, 'postgres', 'mig_postgres_server', 'PostgreSQL', { hosts: 'db_postgres:!method_replicate', client_cidrs: clientCidrs.join(','), replication_cidrs: clientCidrs.join(',') });
  add(35, 'mysql', 'mig_mysql_server', 'MySQL or MariaDB', { hosts: 'db_mysql:!method_replicate' });

  add(40, 'iis', 'install_iis', 'IIS web servers', { hosts: 'role_web:&os_kind_windows' });
  add(41, 'nginx', 'nginx_server', 'NGINX web servers', { hosts: 'role_web:&os_kind_linux:!app_planned' });

  // Configuration components of the planned apps, after the roles, in their order.
  for (const ap of plan.appPlans ?? []) {
    if (ap.status === 'draft') continue;
    const app = plan.apps.find((a) => a.id === ap.app);
    const p: Platform | undefined = ap.platform ?? ap.recommendation?.platform;
    if (!app || !p || !model.apps.includes(app.name)) continue;
    const configs = (ap.variants[p] ?? []).flatMap((c) => (c.kind === 'config' ? [c] : [])).sort((a, b) => a.order - b.order);
    for (const c of configs) {
      const group = componentGroup(app.name, c.id, c.name);
      const bp = lookup(c.blueprintId);
      if (!bp) {
        findings.push(warning('plan.ansible.config-unknown', `${app.name}: the ${c.name} configuration's blueprint ${c.blueprintId} is not one the Ansible page has, so it is not in the site.`));
        continue;
      }
      if (!add(45, `cfg-${safeGroup(c.id)}`, c.blueprintId, `${app.name} ${c.name}`, { ...c.values, hosts: group })) {
        findings.push(info('plan.ansible.config-no-hosts', `${app.name}: the ${c.name} configuration applies to no host on the target, so it is left out.`));
      }
    }
  }

  add(50, 'monitoring', 'mig_monitoring', 'Monitoring agents', { hosts: everywhere, platform, siem: req.siem === 'splunk' ? 'splunk' : 'none' });
  if (req.siem === 'splunk') {
    findings.push(info('plan.ansible.splunk', 'The Splunk Universal Forwarder installs from your repository: set the indexers and the package URLs on the monitoring item.'));
  }
  add(60, 'validate', 'mig_validate', 'Validate', { hosts: everywhere, domain: joins&&!guestIdentity&&!azureIdentity ? domain : '' });
  if((guestIdentity||azureIdentity)&&joins&&domainValidationHosts)add(61,'validate-ad','mig_validate','Validate explicit AD hosts',{hosts:domainValidationHosts,domain});

  const stackName = `${plan.name}: post-migration configuration`;
  if (items.length === 0) findings.push(info('plan.ansible.empty', 'No host is placed on a target, so there is nothing for Ansible to configure.'));
  return { items, stackName, model, findings };
}

// ---------------------------------------------------------------------------
// requirements.yml, README
// ---------------------------------------------------------------------------

function pinned(collection: string): { name: string; version?: string } {
  const version = collectionVersion(collection);
  const major = version ? Number(version.split('.')[0]) : NaN;
  return version && Number.isFinite(major) ? { name: collection, version: `>=${version},<${major + 1}.0.0` } : { name: collection };
}

/** requirements.yml with the inventory plugins' collections added (the dynamic configs need them). */
function withInventoryCollections(text: string | undefined, platforms: readonly DynamicPlatform[]): string {
  let doc: YamlData | undefined;
  try {
    doc = text ? readYaml(text).documents[0] : undefined;
  } catch {
    doc = undefined;
  }
  const map = doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : {};
  const collections: { name: string; version?: string }[] = [];
  for (const c of Array.isArray(map.collections) ? map.collections : []) {
    if (c && typeof c === 'object' && !Array.isArray(c) && typeof c.name === 'string') {
      collections.push({ name: c.name, ...(c.version !== undefined && c.version !== null ? { version: String(c.version) } : {}) });
    }
  }
  const needed = new Set(platforms.map((p) => DYNAMIC_PLUGINS[p].split('.').slice(0, 2).join('.')));
  for (const n of needed) if (!collections.some((c) => c.name === n)) collections.push(pinned(n));
  collections.sort((a, b) => a.name.localeCompare(b.name));
  const out: Record<string, YamlValue> = { collections };
  if (Array.isArray(map.roles) && map.roles.length > 0) out.roles = map.roles as unknown as YamlValue;
  return renderYaml(out, {
    header: [
      'Every collection and role this project uses: the playbooks\' and roles\' modules,',
      'the inventory plugins and the connection plugins.',
      'Install with:  ansible-galaxy install -r requirements.yml',
    ].join('\n'),
  });
}

const SDKS: Readonly<Record<DynamicPlatform, string>> = {
  aws: 'AWS controller: the emitted amazon.aws 11.x pin is at least 11.2 for ec2_tags (currently >=11.4.0,<12.0.0). Its metadata requires ansible-core >=2.17.0; use a maintained compatible core release and a Python version supported by that core. Install boto3>=1.35.0 and botocore>=1.35.0 into the same controller Python used by Ansible. Galaxy collection installation does not install those Python SDKs. Install the AWS CLI Session Manager plugin for Linux SSM connections. Run the controller in an approved supported Linux/WSL environment; the toolkit GUI can stay on Windows.',
  azure: 'Azure: the azure.azcollection requirements (`pip install -r ~/.ansible/collections/ansible_collections/azure/azcollection/requirements.txt`).',
  google: 'Google Cloud (GCP): google-auth and requests, and the gcloud CLI (SSH goes through IAP).',
  oci: 'OCI: the oci Python SDK.',
};

function readme(plan: Plan, site: PlanSite, files: Readonly<Record<string, string>>, dynamic: readonly DynamicPlatform[],deploymentEnvironments?:readonly Env[]): string {
  const azureCloudOnly=site.findings.some(f=>f.code==='plan.ansible.azure-cloud-identity');
  const newLinux=site.model.sourceFreeNewLinux,envs=deploymentEnvironments??newLinuxDeploymentEnvironments(plan)?.environments??[];
  // In the order site.yml runs them.
  const playbooks = [...(files['site.yml'] ?? '').matchAll(/import_playbook: (\S+)/g)].map((m) => m[1]!).filter((f) => files[f] !== undefined);
  const rows = playbooks.map((f) => {
    const text = files[f] ?? '';
    const name = /^- name: (.+)$/m.exec(text)?.[1] ?? '';
    const hosts = /^\s+hosts: (.+)$/m.exec(text)?.[1]?.replace(/^["']|["']$/g, '') ?? '';
    return `| \`${f}\` | ${name} | \`${hosts}\` |`;
  });
  const inv = Object.keys(files).filter((f) => f.startsWith('inventory/') && !f.includes('_vars/')).sort();
  const waves = [...new Set(site.model.hosts.map((h) => h.wave).filter((w): w is number => w !== undefined))].sort((a, b) => a - b);
  return [
    `# ${plan.name}: ${newLinux?'new Linux guest deployment':'post-migration configuration'}`,
    '',
    ...(newLinux?['Guest configuration for the new Linux environment targets: baseline, cloud agents, monitoring and validation. AD join is included only for applications whose current identity choice permits it; cloud-IAM-only hosts have no AD credential requirement. No source migration runs.']:azureCloudOnly?['An Ansible project for migrated hosts: baseline, cloud agents, monitoring and validation. Cloud-IAM-only Azure Linux hosts have no AD join; any other join-eligible hosts remain separately scoped.']:['An Ansible project that configures the migrated hosts: baseline, cloud agents,','domain join, database installs on VMs, monitoring and validation.']),
    'It applies when run; `--check --diff` is there when you want a dry run first.',
    ...(azureCloudOnly?['Migrated/adopted Azure Linux retains the source guest disk. This workflow creates no SSH account or key; the template username `ansible` does not prove that account exists. Before guest actions, supply the owner-existing target SSH user/private key and independently pinned known-host entries. Use the scoped target-validation/private-IP inventory and strict host-key options; do not bootstrap an invented account or trust a first key.']:[]),
    '',
    '## What runs, in order',
    '',
    '`site.yml` imports these:',
    '',
    '| Playbook | What | Hosts |',
    '| --- | --- | --- |',
    ...rows,
    '',
    'A play whose hosts are not in the plan is not generated.',
    '',
    '## Inventory',
    '',
    '`ansible.cfg` points at `inventory/`, which Ansible reads as one inventory:',
    'Its inventory/group_vars and inventory/host_vars directories are the single variable tree. Both site.yml and external controller plays load that tree from the same inventory; no mirrored vars directories or --playbook-dir override are needed.',
    ...(dynamic.includes('aws')?['AWS item groups receive priority 100 in inventory/hosts.yml so their settings override peer engine defaults. This priority belongs in the inventory source, not a group_vars file. Per-item settings never supply discovered identity tags.']:[]),
    '',
    ...inv.map((f) => `- \`${f}\`${/aws_ec2|azure_rm|gcp_compute|\.oci\.yml/.test(f) ? ' (dynamic, from the atk_* tags Terraform writes)' : f.endsWith('hosts.yml') ? ' (the groups, no hosts)' : f.endsWith('sources.yml') ? ' (the source machines, for freeze and final sync)' : ''}`),
    '',
    'The groups: `platform_<p>`, `os_kind_linux` / `os_kind_windows`, `role_<role>`, `env_<env>`,',
    '`app_<app>`, `wave_<n>`, `db_<engine>`, `method_replicate` / `method_rebuild`, and for',
    'the steps before cutover `wave_<n>_sources` (the sources) and `wave_<n>_test` (test launches).',
    'See them with `ansible-inventory --graph`.',
    '',
    ...(newLinux?['Use the AWS dynamic inventory and independently verified host keys. Inspect migration/execute/manifest/deployment-scope.json for exact deployed environment roots, stable item tags and guest selectors; no static Foundation-root fallback is claimed for this workflow.','']:dynamic.length > 0
      ? [
          'The dynamic inventories list only this plan\'s VMs (the `atk_plan` tag). Without the',
          'cloud SDKs, each Terraform root module gives the same hosts statically instead:',
          '',
          '```sh',
          ...dynamic.map((p) => `terraform -chdir=../terraform/${p} output -json compute_ansible_inventory > inventory/terraform_${p}.json`),
          '```',
          '',
          'Remove that platform\'s dynamic config when you do, so a host is not listed twice.',
          'The static file carries the tag groups; availability groups, app components and',
          'the wave plan\'s waves come from the dynamic configs only.',
          '',
        ]
      : []),
    '## Before the first run',
    '',
    '```sh',
    'ansible-galaxy install -r requirements.yml',
    'cp inventory/group_vars/all/vault.yml.example inventory/group_vars/all/vault.yml',
    '# fill it in, then:',
    'ansible-vault encrypt inventory/group_vars/all/vault.yml',
    '```',
    '',
    ...(dynamic.length > 0 ? ['The dynamic inventories need the cloud SDKs in the Python Ansible runs on:', '', ...dynamic.map((p) => `- ${SDKS[p]}`), ''] : []),
    'No credential is written in these files: the cloud inventories use your CLI',
    'sign-in or environment, and every password is a vault variable.',
    '',
    '## Running it',
    '',
    ...(newLinux?['AWS inventory uses actual EC2 instance IDs plus exact plan/item/environment tags. Confirm one actual host per selected planned item and the expected environment before configuration. Do not run the unfiltered site, an app-wide group spanning environments, or migration wave selectors. Populate approved known_hosts entries before connecting; no auto-trust fallback is configured.','']:dynamic.includes('aws')?['AWS inventory uses instance IDs. Use an approved wave or explicit aws_target_/aws_test_ item selector, after the controller verifies exactly one expected host per item. Normal waves exclude test launches. Unfiltered site runs can include isolated test hosts through their OS groups. Source aliases require an explicit reviewed address; a name is never an AWS source-address fallback.','', 'AWS item-specific database/licence settings are under inventory/group_vars/aws_target_* and aws_test_* instead of host_vars/Name.yml. Display labels are not identity keys.','']:[]),
    '```sh',
    ...(!dynamic.includes('aws')?['ansible-playbook site.yml --ask-vault-pass']:[]),
    ...(newLinux?envs.flatMap(env=>[`ansible-playbook site.yml --ask-vault-pass --limit "platform_aws:&env_${env}"`,`ansible-playbook playbooks/60-validate.yml --ask-vault-pass --limit "platform_aws:&env_${env}"`]):[...(waves.length > 0 ? [`ansible-playbook site.yml --ask-vault-pass --limit wave_${waves[0]}   # one wave`] : ['ansible-playbook site.yml --ask-vault-pass --limit wave_1   # one wave']),'ansible-playbook site.yml --ask-vault-pass --limit app_<app>   # one app','ansible-playbook playbooks/60-validate.yml --ask-vault-pass    # validation on its own']),
    '```',
    '',
    '`inventory/host_vars/<host>.yml` carries static/non-AWS database host settings; set a',
    'variable\'s plain name there (or in `inventory/group_vars/<group>.yml`) to change it for',
    'that host or group.',
    '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// ansibleFiles
// ---------------------------------------------------------------------------

/** The Ansible page's envelope for the site. `savedAt` is the plan's, so the file is reproducible. */
export function siteEnvelope(plan: Plan, site: PlanSite): AnsibleSettingsEnvelope {
  const str = (v: Readonly<Record<string, unknown>>): Record<string, string> => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x ?? '')]));
  const first = site.items[0];
  return {
    kind: 'archtoolkit.ansible-generator',
    version: 1,
    savedAt: plan.savedAt,
    target: 'linux',
    blueprint: first?.blueprintId ?? '',
    values: str(first?.values ?? {}),
    stackName: site.stackName,
    stack: site.items.map((i) => ({ id: i.id, blueprintId: i.blueprintId, label: i.label, values: str(i.values) })),
  };
}

/** Merge a YAML mapping file into another (the second's keys win), for a group_vars file two sources write. */
function mergeVars(a: string, b: string, header: string): string {
  const read = (t: string): Record<string, YamlData> => {
    try {
      const d = readYaml(t).documents[0];
      return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    } catch {
      return {};
    }
  };
  return renderYaml({ ...read(a), ...read(b) } as unknown as YamlValue, { header });
}

/**
 * The whole Ansible project, under `ansible/`: the built site, the
 * inventories, group_vars, host_vars and vault.yml.example, the README, and
 * the Ansible page's settings envelope.
 */
export function ansibleFiles(
  plan: Plan,
  decision: PlanDecision,
  design: TargetDesign,
  options: PlanToSiteOptions = {},
): { files: Record<string, string>; findings: Finding[]; envelope: AnsibleSettingsEnvelope } {
  assertDependencyExportAllowed(plan);
  assertNewDefaultTemplateReleaseAllowed(plan);
  assertNewManagedRdsCreationAllowed(plan);
  assertWizardHandoffExportAllowed(plan,design);
  const composition=commercialNewLinuxRdsComposition(plan);if(composition){const result=ansibleFiles(composition.vmPlan,decision,{...design,platforms:design.platforms.map(p=>({...p,databases:[]}))},options);return{...result,files:{...result.files,'ansible/MANAGED-DATABASE-PREREQUISITES.md':newLinuxRdsGuide(plan)}};}
  if(isSourceFreeInfrastructure(plan)){
    const envelope:AnsibleSettingsEnvelope={kind:'archtoolkit.ansible-generator',version:1,savedAt:plan.savedAt,target:'linux',blueprint:'',values:{},stackName:plan.name,stack:[]};
    return{files:{'ansible/README.md':infrastructureGuide(plan)},findings:[info(commercialNewRdsEfsParts(plan)?'ansible.new-rds-efs.infrastructure-only':isCommercialNewSqlServer(plan)?'ansible.new-sqlserver.managed-only':commercialNewEfsParts(plan)?'ansible.new-efs.infrastructure-only':commercialNewKafkaParts(plan)?'ansible.new-kafka.infrastructure-only':commercialVdiPersonalParts(plan)?'ansible.new-personal.infrastructure-only':commercialDefaultFileShareParts(plan)?'ansible.new-file-share.service-only':commercialDefaultStaticParts(plan)?'ansible.new-static.infrastructure-only':commercialDefaultMessagingParts(plan)?'ansible.new-messaging.infrastructure-only':commercialDefaultBatchParts(plan)?'ansible.new-batch.infrastructure-only':commercialDefaultApiParts(plan)?'ansible.new-api.infrastructure-only':commercialNewEventInfrastructure(plan)?'ansible.new-event.infrastructure-only':commercialDefaultWebAppParts(plan)?'ansible.new-webapp.infrastructure-only':commercialNewManagedContainerComposition(plan)?'ansible.new-managed.infrastructure-only':isCommercialNewWindowsDeployment(plan)?'ansible.new-windows.infrastructure-only':isCommercialNewManagedRds(plan)?'ansible.new-postgresql.infrastructure-only':'ansible.gov-greenfield.infrastructure-only',commercialNewRdsEfsParts(plan)?'Two independent managed Database/EFS services have no source or guest hosts. Owner application identities, private connectivity, EFS IAM/POSIX clients and recovery remain prerequisites.':commercialNewEfsParts(plan)?'Private Regional EFS has no source/guest hosts. Required IAM/POSIX/private-client inputs and owner-run mount/verification procedures do not establish client or recovery readiness.':commercialNewKafkaParts(plan)?'Private MSK has no source/guest hosts. IAM clients, topic creation and application/recovery acceptance remain owner prerequisites.':commercialVdiPersonalParts(plan)?'Personal desktops are managed services; required existing owner directory/bundle/users and supported AZ/authentication prerequisites are not verified. No guest or source automation.':commercialDefaultFileShareParts(plan)?'Managed FSx Windows has no guest/source hosts. Owner AD/secret/private access inputs and explicit remote share/ACL setup are included, not automatically executed; live join/client/recovery readiness remains unverified.':commercialDefaultStaticParts(plan)?'No guest/source automation. Private origin/public CloudFront infrastructure and independent PUBLIC-content release/publishing procedures are provided; no upload occurs.':commercialDefaultMessagingParts(plan)?'Private selected-engine messaging brokers have no guest/source hosts. Protected administrator input and owner queue/vhost/user/TLS/readiness procedures are included; no message delivery or queue configuration is claimed.':commercialDefaultBatchParts(plan)?'Batch/Standard workflow/object-store/RDS infrastructure has no guest/source hosts. Supply owner image, command, roles and non-secret parameters; no job execution/data acceptance is performed.':commercialDefaultApiParts(plan)?'Lambda/REST/RDS infrastructure only; owner application, IAM caller authorization and regional logging prerequisites require review. No guest/source hosts.':commercialNewEventInfrastructure(plan)?'Lambda, RabbitMQ and the application object store have no guest/source hosts. Owner package and event binding/queue/secret/application readiness remain unresolved prerequisites.':commercialDefaultWebAppParts(plan)?'The Beanstalk owner artifact, managed RDS and Valkey profile has no guest Ansible or source hosts. Supply reviewed artifact/TLS/secret inputs and follow the actual per-environment resource guide.':commercialNewManagedContainerComposition(plan)?commercialNewManagedContainerComposition(plan)!.messagingKind==='kafka'?'EKS/MSK/RDS infrastructure has no guest/source hosts. Owner application identity, Kafka topics/IAM/TLS clients and database acceptance remain unresolved.':'EKS, RDS and RabbitMQ have no guest hosts in this infrastructure-only profile. Apply Foundation and environment roots; application images, Kubernetes objects, queue configuration and live acceptance remain owner prerequisites.':isCommercialNewWindowsDeployment(plan)?'Windows infrastructure only: no guest Ansible, WinRM bootstrap or AD credentials; verify actual SSM readiness independently.':isCommercialNewManagedRds(plan)?'Managed RDS database has no guest hosts. Database creation/connectivity/credential/backup procedures are included; no guest Ansible or source automation is emitted.':'No guest Ansible is emitted for the reviewed GovCloud existing-image infrastructure profile. Existing guest access/baseline/host-key prerequisites remain owner procedures.')],envelope};
  }
  assertAzureLinuxGuestIdentityAllowed(plan,decision,design);
  const lookup = options.lookup ?? findAnsibleBlueprint;
  const site = planToSite(plan, decision, design, options);
  const findings: Finding[] = [...site.findings];
  const { model } = site;
  const files: Record<string, string> = {};
  const envelope = siteEnvelope(plan, site);

  if (site.items.length > 0) {
    const built = buildSite(site.items, lookup, { stackName: site.stackName, playbookDir: PLAYBOOK_DIR, playbookNumber: (item) => numberOf(item) ?? 45, inventory: 'skeleton' });
    for (const f of built.findings) {
      // The site's own hints assume a hand-filled inventory; this project writes it.
      if (f.code === 'ansible.site.empty'||govWindowsTransport(plan)&&f.code==='ansible.migration.winrm-bootstrap') continue;
      findings.push({ ...f, ...(f.path ? { path: `${ANSIBLE_ROOT}/${f.path}` } : {}) });
    }
    for (const [path, text] of Object.entries(built.files)) {
      if (path === 'README.md' || path === 'inventory/hosts.yml'||govWindowsTransport(plan)&&path==='playbooks/files/bootstrap-winrm.ps1') continue;
      // playbookDir puts shared answers in inventory/group_vars/all/main.yml beside the vault.
      files[path] = text;
    }
  }

  // Inventories.
  const dynamic: DynamicPlatform[] = [];
  for (const pd of design.platforms) {
    if (pd.platform === 'vmware') continue;
    if (!model.hosts.some((h) => h.route === 'dynamic' && h.platform === pd.platform)) continue;
    const inv = dynamicInventory(model, pd, findings);
    files[inv.path] = inv.text;
    dynamic.push(pd.platform);
  }
  const vmware = vmwareInventory(model);
  if (vmware) files['inventory/hosts_vmware.yml'] = vmware;
  const sources = sourcesInventory(model);
  if (sources) files['inventory/sources.yml'] = sources;

  // group_vars (merged with any a playbook brought) and host_vars.
  for (const [path, text] of Object.entries(groupVars({ plan, design, model }, findings))) {
    files[path] = files[path] ? mergeVars(files[path]!, text, `Variables for the ${path.replace(/^.*group_vars\//, '').replace(/\.ya?ml$/, '')} group.`) : text;
  }
  if(site.findings.some(f=>f.code==='plan.ansible.azure-cloud-identity')&&files['inventory/group_vars/linux.yml'])files['inventory/group_vars/linux.yml']=files['inventory/group_vars/linux.yml']!.replace('Linux targets: the ansible user cloud-init creates (key only, sudo).','Migrated/adopted Azure Linux uses owner-existing SSH accounts and keys; ansible below is an editable template, not an installed account.').replace("A new VM's host key is accepted the first time and checked from then on.",'Pinned known-host verification is mandatory; use the scoped private-IP target-validation inventory and strict host-key options before guest actions.');
  const hv = hostVarsFor(model, design, findings);
  for (const h of model.hosts) {
    const w = plan.workloads.find((x) => x.id === h.id);
    if (!w) continue;
    const byos = h.kind === 'linux' ? w.licence === 'rhel-byos' || w.licence === 'sles-byos' : w.licence === 'byol-sa' || w.licence === 'byol-perpetual';
    if (!byos || h.method === 'relocate') continue;
    const entry = hv.get(h.name) ?? { header: [], vars: {} };
    entry.header.push('Brings its own OS subscription.');
    entry.vars[h.kind === 'linux' ? 'linux_baseline_licence' : 'windows_baseline_licence'] = h.kind === 'linux' ? 'byos' : 'byol';
    hv.set(h.name, entry);
  }
  for (const [path, text] of Object.entries(renderHostVars(hv,new Set(model.hosts.filter(h=>h.platform==='aws').map(h=>h.name))))) files[path] = files[path] ? mergeVars(files[path]!, text, path) : text;

  // The skeleton: every group a play names, the model uses or group_vars configure.
  const patternGroups = site.items.flatMap((i) => groupsInPattern(String(i.values.hosts ?? '')));
  const modelGroups = [...model.hosts, ...model.sources].flatMap((h) => h.groups);
  const varGroups = Object.keys(files).flatMap((f) => {
    const m = /^inventory\/group_vars\/([a-z0-9_]+)(?:\.yml|\/)/.exec(f);
    return m && m[1] !== 'all' ? [m[1]!] : [];
  });
  files['inventory/hosts.yml'] = skeletonInventory([...patternGroups, ...modelGroups, ...varGroups, 'sources']);

  // requirements.yml: the inventory plugins' collections too.
  if (dynamic.length > 0 || files['requirements.yml']) files['requirements.yml'] = withInventoryCollections(files['requirements.yml'], dynamic);

  files['README.md'] = readme(plan, site, files, dynamic,options.deploymentEnvironments);
  files['archtoolkit-ansible-settings.json'] = writeSettings(envelope as unknown as Json, 'json');

  // Last, so it sees every name: the vault example lists every vault_ variable the project reads.
  const referencedVault=vaultNamesIn(files),azureIdentity=azureLinuxGuestIdentity(plan,decision,design),adNames=new Set(['vault_domain_join_user','vault_domain_join_password','vault_domain_admin_user','vault_domain_admin_password','vault_dsrm_password']);
  files['inventory/group_vars/all/vault.yml.example'] = azureIdentity?vaultExample([...referencedVault,...KNOWN_VAULT_NAMES.filter(n=>!adNames.has(n))],false):vaultExample(referencedVault,!model.sourceFreeNewLinux);

  // Findings once each.
  const seen = new Set<string>();
  const unique = findings.filter((f) => {
    const k = `${f.code}|${f.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const out: Record<string, string> = {};
  for (const path of Object.keys(files).sort()) out[`${ANSIBLE_ROOT}/${path}`] = files[path]!;
  return { files: out, findings: unique, envelope };
}

export { DYNAMIC_FILES };
