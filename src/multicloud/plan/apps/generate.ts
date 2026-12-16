import{commercialNewTwoRdsParts}from'../aws-new-two-rds.ts';
import{commercialNewEfsParts}from'../aws-new-efs.ts';
import{commercialNewKafkaParts}from'../aws-new-kafka.ts';
import{commercialDefaultFileShareParts}from'../aws-default-file-share.ts';
import{commercialDefaultStaticParts}from'../aws-default-static-site.ts';
import{assertNewDefaultTemplateReleaseAllowed}from'../new-default-template-policy.ts';
import{commercialDefaultMessagingParts}from'../aws-default-messaging.ts';
import{commercialDefaultBatchParts}from'../aws-default-batch.ts';
import{commercialDefaultApiParts}from'../aws-default-api.ts';
import{commercialNewEventInfrastructure}from'../aws-new-event-infrastructure.ts';
import{commercialDefaultWebAppParts}from'../aws-default-webapp.ts';
import{commercialNewManagedContainerComposition}from'../aws-new-managed-container-composition.ts';
import{commercialNewLinuxRdsComposition}from'../aws-new-linux-rds-composition.ts';
import{assertNewManagedRdsCreationAllowed}from'../new-managed-rds-policy.ts';
import{isCommercialNewWindowsDeployment}from'../aws-new-windows-deployment.ts';
import {assertDependencyExportAllowed} from '../dependencies.ts';
import { assertWizardHandoffExportAllowed } from '../intake/wizard-handoff-policy.ts';
import{awsMigrationBoundaryFindings}from'../aws-migration-boundary.ts';
/**
 * Per-app and stacked generation (addendum A.2.5).
 *
 * `generateAppStack(plan, appIds, options)` builds the app slice (one app or
 * many: the same code) and generates:
 *
 *   1. `decidePlan(slice, { extraRules })` with the pattern rules, each app
 *      placed on its chosen platform (else its recommendation, so an app never
 *      straddles clouds), then `designPlan` with the pattern designers;
 *   2. Terraform per platform: `terraformFiles(slice, …, { scope: 'apps',
 *      landingZone })` — one root module per platform holding every selected
 *      app on it, so apps on one cloud share state and the landing-zone
 *      contract. `shared` leaves the landing zone, identity and connectivity
 *      out (`var.landing_zone`, with the one-line bridge in the README);
 *   3. Ansible for the slice's hosts (`ansibleFiles` with the apps);
 *   4. `README.md`, `app-plan.json` (the slice as a plan envelope, loadable on
 *      both pages) and `decision/app-record.md` (each app's comparison and
 *      reasons).
 *
 * Files sit under `<slug(app)>/` for one app, `<slug(plan)>-apps/` for a
 * stack. An error finding in the selection blocks Download (it names the
 * app); the findings are returned for the page to show. Everything applies as
 * generated; no credential and no footprint is written (the dates are the
 * plan's own `savedAt`).
 */

import { error, type Finding } from '../../../core/findings.ts';
import type { Json } from '../../../editor/doc.ts';
import { writeSettings } from '../../../kit/settings-file.ts';
import type { BlueprintLookup } from '../../../kit/stack.ts';
import type { EngineOptions } from '../decide/index.ts';
import { designPlan } from '../design/index.ts';
import { ansibleFiles } from '../generate/ansible.ts';
import{isSourceFreeInfrastructure,infrastructureGuideFile,isCommercialNewManagedRds}from'../new-service-infrastructure.ts';
import{isCommercialNewLinuxDeployment}from'../aws-new-linux-deployment.ts';
import { terraformFiles } from '../generate/terraform.ts';
import { DEFAULT_GENERATE, PLATFORM_LABELS, PLATFORM_VALUES, slugName } from '../options.ts';
import { withPatternMappers } from '../patterns/index.ts';
import { planEnvelope } from '../store.ts';
import type {
  ArchiveFormat, Env, GeneratedProject, LandingZoneMode, Plan, PlanDecision, Platform, RateCard, StateBackend, TargetDesign, TerraformSettingsEnvelope,
} from '../types.ts';
import { compareApp } from './compare.ts';
import { deployPaths, type DeployPath } from './deploy-paths.ts';
import { cloudFormationFiles } from '../generate/native/cloudformation.ts';
import { bicepFiles } from '../generate/native/bicep.ts';
import { appPlanOf, defaultAppPlan, findApp, withAppPlan, withoutServiceSynthetics } from './components.ts';
import { decideApps, recommendApp, recommendationDecision } from './recommend.ts';
import { appSlice, selectedApps, sliceFolder } from './slice.ts';
import { variantFindings } from './translate.ts';

export interface AppStackOptions {
  /**
   * `shared`: the landing zone comes from the landing-zone project
   * (`var.landing_zone`). `included`: the stack builds its own. Default per
   * platform: `shared` when that platform's landing zone is designed on
   * Migration & Utilities (`execution.landingZones`), else `included`.
   */
  readonly landingZone?: LandingZoneMode;
  readonly backend?: StateBackend;
  /** Recorded for the caller's zip; the files are the same either way. */
  readonly archive?: ArchiveFormat;
  /** Only this environment's workloads. */
  readonly environment?: Env;
  readonly engine?: EngineOptions;
  /** Terraform blueprint lookup (tests pass their own). */
  readonly lookup?: BlueprintLookup;
  /** Ansible blueprint lookup. */
  readonly ansibleLookup?: BlueprintLookup;
  /** For the app record's estimate row (only with a rate card). */
  readonly rateCard?: Pick<RateCard, 'rows'>;
  /** Leave out the decision record (it runs a comparison per app). */
  readonly record?: boolean;
}

export interface AppStackResult extends GeneratedProject {
  /** The folder every file sits under. */
  readonly folder: string;
  readonly slice: Plan;
  readonly decision: PlanDecision;
  readonly design: TargetDesign;
  /** Platform → the landing-zone mode used. */
  readonly landingZones: Readonly<Partial<Record<Platform, LandingZoneMode>>>;
  /** Apps whose error findings block Download. */
  readonly blocked: readonly string[];
  /** How each cloud takes the output (its own deployment path). */
  readonly deploy: readonly DeployPath[];
}

/**
 * The slice with each app placed: its chosen platform, else its
 * recommendation (read from a decision without the choices).
 */
export function placedSlice(plan: Plan, appIds: readonly string[], engine?: EngineOptions): Plan {
  let slice = appSlice(plan, appIds);
  const unplaced = selectedApps(slice, appIds).filter((a) => !appPlanOf(slice, a.id)?.platform);
  if (unplaced.length === 0) return slice;
  const free = recommendationDecision(slice, engine);
  for (const a of unplaced) {
    const rec = recommendApp(slice, free, a.id);
    if (!rec.recommended) continue;
    const ap = appPlanOf(slice, a.id) ?? defaultAppPlan(a);
    slice = withAppPlan(slice, { ...ap, platform: rec.recommended });
  }
  return slice;
}

/**
 * The landing-zone mode per platform: the option; else shared when the
 * landing zone is designed on Migration & Utilities; else shared when every
 * selected app on the platform reuses another app's landing zone (the design
 * rule: the first app on a cloud builds it, the later ones reuse it); else
 * included.
 */
function modeOf(plan: Plan, slice: Plan, p: Platform, option: LandingZoneMode | undefined): LandingZoneMode {
  if (option) return option;
  if (plan.execution?.landingZones?.[p]) return 'shared';
  const here = (slice.appPlans ?? []).filter((ap) => ap.platform === p);
  return here.length > 0 && here.every((ap) => ap.landingZone === 'shared') ? 'shared' : 'included';
}

function readme(plan: Plan, slice: Plan, folder: string, modes: Readonly<Partial<Record<Platform, LandingZoneMode>>>, files: Readonly<Record<string, string>>, deploy: readonly DeployPath[] = []): string {
  const apps = slice.apps.map((a) => {
    const ap = appPlanOf(slice, a.id);
    return `- ${a.name}${ap?.platform ? ` → ${PLATFORM_LABELS[ap.platform]}` : ''}${ap?.origin === 'new' ? ' (new application)' : ''}`;
  });
  const platforms = PLATFORM_VALUES.filter((p) => Object.keys(files).some((f) => f.startsWith(`${folder}/terraform/${p}/`)));
  const lines = [
    `# ${slice.apps.length === 1 ? slice.apps[0]!.name : `${plan.name}: applications`}`,
    '',
    'The target presence of these applications, generated from the application plans. It applies as generated.',
    '',
    '## Applications',
    '',
    ...apps,
    '',
    '## What is in it',
    '',
    ...platforms.map((p) => `- \`terraform/${p}/\`: one root module for ${PLATFORM_LABELS[p]}, holding every application here that lands on it. The landing zone is ${modes[p] === 'shared' ? 'shared: it comes from the landing-zone project' : 'included in the stack'}.`),
    ...(Object.hasOwn(files,`${folder}/ansible/site.yml`)?['- `ansible/`: the configuration of these applications\' servers (`ansible-playbook site.yml`).']:isSourceFreeInfrastructure(plan)?[isCommercialNewManagedRds(plan)?'- `ansible/README.md`: managed RDS creation, private TLS connectivity and recovery prerequisites; no guest playbook.':'- `ansible/README.md`: existing-image guest/access prerequisites only; no guest playbook is emitted.']:[]),
    '- `app-plan.json`: these applications as a plan, to open on Application Migration or Migration & Utilities.',
    '- `decision/app-record.md`: why each application lands where it does, compared across the platforms.',
    '',
    ...(platforms.some((p) => modes[p] === 'shared')
      ? [
        '## The shared landing zone',
        '',
        'Before the first apply, bring the landing zone of the landing-zone project into each shared stack:',
        '',
        '```sh',
        ...platforms.filter((p) => modes[p] === 'shared').map((p) => `terraform -chdir=<landing-zone project>/terraform/${p} output -json landing_zone | jq '{landing_zone: .}' > terraform/${p}/landing_zone.auto.tfvars.json`),
        '```',
        '',
      ]
      : []),
    '## Apply',
    '',
    '```sh',
    ...platforms.map((p) => `terraform -chdir=terraform/${p} init && terraform -chdir=terraform/${p} apply`),
    ...(Object.hasOwn(files,`${folder}/ansible/site.yml`) ? ['cd ansible && ansible-galaxy install -r requirements.yml && ansible-playbook site.yml'] : []),
    '```',
    '',
    'Each `terraform/<platform>/README.md` lists what to sign in with and the sensitive variables to export from your vault. Credentials are never written into these files.',
    ...(commercialNewEfsParts(plan)?['','This provisions private encrypted Regional EFS infrastructure, not a source migration or preconfigured guest. Read AWS-NEW-EFS.md and the actual environment filesystem/access-point/mount resources. Owner IAM/POSIX inputs, client mount and backup/recovery acceptance remain prerequisites.']:commercialDefaultMessagingParts(plan)?['','This provisions private RabbitMQ infrastructure only. Follow AWS-NEW-MESSAGING.md and the actual environment broker targets; no source, guest, queue/user setup or message-delivery acceptance is supplied.']:isCommercialNewLinuxDeployment(plan)?['','This is a new commercial Linux VM deployment, not a source migration. Follow AWS-NEW-LINUX-DEPLOYMENT.md and the actual environment targets. Cloud-init, key-only guest access, Ansible and optional image tooling are retained; verify image compatibility, package/network reachability and actual host keys before configuration. Guest/application acceptance is not implied.']:isSourceFreeInfrastructure(plan)?['',isCommercialNewManagedRds(plan)?'This creates an empty managed RDS service, not a source migration. Read ansible/README.md for provisioning, managed credentials, private TLS connectivity and backup/recovery prerequisites. No guest/image/source automation is included.':isCommercialNewWindowsDeployment(plan)?'This creates stock LI Windows 2022 infrastructure only. Read AWS-NEW-WINDOWS-INFRASTRUCTURE.md: no guest automation, WinRM bootstrap, passwords or verified SSM access are provided.':'This is new-service infrastructure from an approved existing AMI only. Read ansible/README.md for existing guest/access/host-key/baseline prerequisites; no cloud-init ansible user, automatic guest/application deployment, source freeze, replication or migration rollback is included. Review a Terraform rollback/change plan for new resources and retained data independently.']:[]),
    '',
    ...(deploy.length > 0 ? ['## How each cloud takes it', '', ...deploy.flatMap((d) => d.readme)] : []),
  ];
  return lines.join('\n');
}

function appRecord(plan: Plan, slice: Plan, options: AppStackOptions): string {
  const out: string[] = ['# Application decision record', ''];
  for (const a of slice.apps) {
    const cmp = compareApp(plan, a.id, { ...(options.rateCard ? { rateCard: options.rateCard } : {}), ...(options.engine ? { engine: options.engine } : {}) });
    const ap = appPlanOf(slice, a.id);
    const rec = cmp.recommendation;
    out.push(`## ${a.name}`, '');
    out.push(`- Kind: ${a.kind ?? 'unknown'}; pattern: ${a.pattern ?? 'generic'}; criticality: ${a.criticality}.`);
    out.push(`- Recommended: ${rec.recommended ? PLATFORM_LABELS[rec.recommended] : 'none (no eligible platform)'}${rec.tooClose ? ' (too close to call)' : ''}; margin ${rec.margin} points.`);
    out.push(`- Placed on: ${ap?.platform ? PLATFORM_LABELS[ap.platform] : 'the recommendation'}.`, '');
    out.push('| Platform | Eligible | Score | Δ to recommended | Components | Findings (E / W / I) |', '|---|---|---|---|---|---|');
    for (const c of cmp.columns) {
      out.push(`| ${c.label} | ${c.verdict.eligible ? (c.verdict.withGaps ? 'yes, with gaps' : 'yes') : 'no'} | ${c.verdict.score} | ${c.verdict.delta} | ${c.components.length} | ${c.findings.error} / ${c.findings.warning} / ${c.findings.info} |`);
    }
    out.push('');
    for (const c of cmp.columns) {
      out.push(`### ${c.label}`, '');
      if (c.why.length > 0) {
        out.push('Why:', '');
        for (const h of c.why) out.push(`- ${h.rule} (${h.delta > 0 ? '+' : ''}${h.delta}, ${h.verification}): ${h.reason}${h.source ? ` — ${h.source}` : ''}`);
        out.push('');
      }
      if (c.components.length > 0) {
        out.push('| Component | Tier pattern | Service | Size / class | Translation |', '|---|---|---|---|---|');
        for (const k of c.components) out.push(`| ${k.name} | ${k.tierPattern ?? ''} | ${k.service.replace(/\|/g, '/')} | ${k.sizes.join(', ')} | ${k.outcome} |`);
        out.push('');
      }
      if (c.licences.length > 0) out.push(`Licences: ${c.licences.map((l) => `${l.count} ${l.kind} (${l.model})`).join(', ')}.`, '');
      if (c.estimate) out.push(`Estimate — ${c.estimate.label}: ${c.estimate.monthly.map((m) => `${m.amount} ${m.currency} a month`).join(', ') || 'no priced run cost'}; one-time ${c.estimate.oneTime.map((m) => `${m.amount} ${m.currency}`).join(', ') || 'none priced'}.`, '');
      if (c.eliminatedBecause.length > 0) {
        out.push('Eliminated because:', '');
        for (const e of c.eliminatedBecause) out.push(`- ${e.item}: ${e.rules.map((r) => `${r.rule} — ${r.reason}`).join('; ')}`);
        out.push('');
      }
    }
  }
  return `${out.join('\n')}`;
}

/**
 * Generate the Terraform and Ansible for one app or a stack of apps. The
 * `.tf` an app gets is the same whether it is generated alone or stacked
 * with others on the same platform: its own items' files are byte for byte
 * the same, and its rows in the shared grids are the same rows.
 */
export function generateAppStack(plan: Plan, appIds: readonly string[], options: AppStackOptions = {}): AppStackResult {
  if(commercialNewTwoRdsParts(plan))throw Error('Two independent new database apps require full Reports with both owned databases and all selected environment roots; standalone slices are not this finite workflow.');
  assertDependencyExportAllowed(plan);
  assertNewDefaultTemplateReleaseAllowed(plan);
  if(commercialDefaultFileShareParts(plan))throw Error('New File Share requires full Reports with selected-environment FSx filesystems, required owner directory/access and share/ACL procedures.');
  if(commercialDefaultStaticParts(plan))throw Error('Use full Reports for actual static-origin/distribution environments and publishing prerequisites.');
  if(commercialNewEfsParts(plan))throw Error('Use full Reports for actual selected-environment EFS/AP/mount identities; an unbound app slice is not this finite creation workflow.');
  if(commercialNewKafkaParts(plan))throw Error('Use full Reports for actual selected-environment private MSK roots/targets; standalone app slices are not this finite workflow.');
  if(commercialDefaultMessagingParts(plan))throw Error('Use the full Reports project for selected-environment Messaging brokers and verified target identities; an unbound single app slice is not this creation workflow.');
  assertNewManagedRdsCreationAllowed(plan);
  if(commercialDefaultApiParts(plan))throw Error('Default API requires full Reports with actual paired Lambda/REST/RDS environment resources and owner inputs; standalone slices cannot export a sample.');
  if(commercialDefaultWebAppParts(plan))throw Error('Default web application creation requires the full Reports project with verified per-environment owner-artifact, relational database and cache resources. Standalone application slices are not exported.');
  if(commercialDefaultBatchParts(plan))throw Error('Batch pipeline requires full Reports with exact environment job, queue, workflow, object-store and database targets; no standalone sample/source slice is exported.');
  if(commercialNewEventInfrastructure(plan))throw Error('New event infrastructure requires the full Reports project with verified per-environment Lambda, RabbitMQ and object-store targets. No standalone sample/source slice is exported.');
  if(commercialNewManagedContainerComposition(plan))throw Error('New EKS/RDS/RabbitMQ composition requires the full Reports project with verified per-environment managed resources. Standalone application slices are not exported.');
  if(commercialNewLinuxRdsComposition(plan))throw Error('New Linux/RDS composition requires the full Reports project with verified per-environment VM and database roots. Standalone application slices are not exported for this composition.');
  const findings: Finding[] = [];
  const folder = sliceFolder(plan, appIds);
  // A Gov review binds the original full scope. Do not silently mutate app
  // placement or re-sign a derived child plan while generating it.
  const fullGovDesign=plan.awsMigrationBoundary?withoutServiceSynthetics(plan,designPlan(plan,decideApps(plan,options.engine),withPatternMappers())):undefined;
  const gov=!!fullGovDesign?.platforms.some(p=>p.platform==='aws'&&['us-gov-east-1','us-gov-west-1'].includes(p.region));
  if(gov&&fullGovDesign){const blocked=awsMigrationBoundaryFindings(plan,fullGovDesign,{appIds});if(blocked.length)throw Error(blocked.map(f=>f.message).join(' '));}
  let slice = gov?plan:placedSlice(plan, appIds, options.engine);
  if (options.backend) slice = { ...slice, generate: { ...(slice.generate ?? DEFAULT_GENERATE), backend: options.backend } };
  const decision = decideApps(slice, options.engine);
  const design = withoutServiceSynthetics(slice, designPlan(slice, decision, withPatternMappers()));
  assertWizardHandoffExportAllowed(slice,design);
  findings.push(...decision.findings, ...design.findings);

  // Translation blockers per app on its platform.
  const blocked = new Set<string>();
  for (const a of slice.apps) {
    const ap = appPlanOf(slice, a.id);
    if (!ap?.platform) continue;
    for (const f of variantFindings(ap, ap.platform)) {
      findings.push({ ...f, message: `${a.name}: ${f.message}` });
      if (f.severity === 'error') blocked.add(a.name);
    }
  }

  // Terraform, grouped by landing-zone mode.
  const files: Record<string, string> = {};
  const envelopes: Partial<Record<Platform, TerraformSettingsEnvelope>> = {};
  const modes: Partial<Record<Platform, LandingZoneMode>> = {};
  for (const p of design.platforms.map((d) => d.platform)) modes[p] = modeOf(plan, slice, p, options.landingZone);
  for (const mode of ['included', 'shared'] as const) {
    const platforms = design.platforms.filter((d) => modes[d.platform] === mode);
    if (platforms.length === 0) continue;
    const part: TargetDesign = { platforms, findings: [] };
    const tf = terraformFiles(slice, decision, part, {
      scope: 'apps', landingZone: mode, apps: slice.apps.map((a) => a.id),
      ...(options.environment ? { environment: options.environment } : {}),
      ...(options.lookup ? { lookup: options.lookup } : {}),
    });
    for (const [path, text] of Object.entries(tf.files)) files[`${folder}/${path}`] = text;
    Object.assign(envelopes, tf.envelopes);
    findings.push(...tf.findings);
  }

  // Ansible for the slice's hosts.
  const an = ansibleFiles(slice, decision, design, { apps: slice.apps.map((a) => a.id), ...(options.ansibleLookup ? { lookup: options.ansibleLookup } : {}) });
  for (const [path, text] of Object.entries(an.files)) files[`${folder}/${path}`] = text;
  findings.push(...an.findings);

  // Each cloud's own deployment path (Infrastructure Manager, a Resource Manager stack, a VCF Automation template).
  const title = slice.apps.length === 1 ? slice.apps[0]!.name : `${plan.name} apps`;
  const deploy = deployPaths(slice, design, folder, files, title);
  Object.assign(files, deploy.files);

  // AWS and Azure also get their own template formats, built from the same design.
  const onPlatform = new Set(design.platforms.map((d) => d.platform));
  const nativeOptions = { scope: 'apps' as const, apps: slice.apps.map((a) => a.id), ...(options.environment ? { environment: options.environment } : {}) };
  for (const [platform, make] of [['aws', cloudFormationFiles], ['azure', bicepFiles]] as const) {
    if (!onPlatform.has(platform)) continue;
    const native = make(slice, decision, design, nativeOptions);
    for (const [path, text] of Object.entries(native.files)) files[`${folder}/${path}`] = text;
    findings.push(...native.findings);
  }

  files[`${folder}/app-plan.json`] = writeSettings(planEnvelope(slice) as unknown as Json, 'json');
  if (options.record !== false) files[`${folder}/decision/app-record.md`] = appRecord(plan, slice, options);
  files[`${folder}/README.md`] = readme(plan, slice, folder, modes, files, deploy.paths);

  // An error names its app when it can, and blocks that app's Download.
  for (const f of findings) {
    if (f.severity !== 'error') continue;
    const who = slice.apps.find((a) => f.message.includes(a.name) || (f.path ?? '').includes(slugName(a.name)));
    if (who) blocked.add(who.name);
  }
  if (blocked.size > 0) {
    findings.push(error('apps.generate.blocked', `Download is blocked by error findings in: ${[...blocked].sort().join(', ')}.`, { remediation: 'Resolve the errors named above for these applications, or leave them out of the selection.' }));
  }

  const sorted: Record<string, string> = {};
  for (const k of Object.keys(files).sort()) sorted[k] = files[k]!;
  return {
    files: sorted,
    findings,
    handoffs: { terraform: envelopes, ...(!isSourceFreeInfrastructure(plan)?{ansible:an.envelope}:{}) },
    folder,
    slice,
    decision,
    design,
    landingZones: modes,
    blocked: [...blocked].sort(),
    deploy: deploy.paths,
  };
}

/** "Select planned": the apps whose plan is `planned` or `approved`. */
export function plannedApps(plan: Plan): string[] {
  return plan.apps.filter((a) => {
    const s = appPlanOf(plan, a.id)?.status;
    return s === 'planned' || s === 'approved';
  }).map((a) => a.id);
}

/** The app plan of an app, or a fresh one (for the `#stack` grid). */
export const appPlanOrDefault = (plan: Plan, appId: string) => {
  const app = findApp(plan, appId);
  return app ? appPlanOf(plan, app.id) ?? defaultAppPlan(app) : undefined;
};
