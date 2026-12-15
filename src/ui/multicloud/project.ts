/**
 * The migration project the `#generate` pane downloads (addendum A.5.3).
 *
 * **Swap point.** `assembleMigrationProject` is the one function that glues
 * the generators together. WP-9's `generateProject` will do this assembly
 * (with the runbooks, the BOM and the decision record); when it lands, this
 * function's body becomes a call to it and the pane is unchanged.
 *
 * Every part is a folder of the project; each part's findings are kept apart
 * so the pane can show them under the part. The zip is dated from the plan's
 * `savedAt`, so the same plan gives the same bytes and no footprint.
 */

import { error, type Finding } from '../../core/findings.ts';
import { zip, tarGz } from '../../kit/archive.ts';
import { writeSettings } from '../../kit/settings-file.ts';
import type { Json } from '../../editor/doc.ts';
import { generateAppStack } from '../../multicloud/plan/apps/generate.ts';
import { sliceFolder } from '../../multicloud/plan/apps/slice.ts';
import { couplingFiles } from '../../multicloud/plan/coupling/collectors.ts';
import { exitSequenceMarkdown } from '../../multicloud/plan/dcexit/sequence.ts';
import { fetchQuotasScript } from '../../multicloud/plan/estate/fetch-quotas.ts';
import { EXECUTE_DIR, executionKit } from '../../multicloud/plan/execute/kit.ts';
import { ansibleFiles } from '../../multicloud/plan/generate/ansible.ts';
import { planToStacks, terraformFiles, type PlatformStack } from '../../multicloud/plan/generate/terraform.ts';
import { changeRequestFiles, changeRequests } from '../../multicloud/plan/governance/changes.ts';
import { cmdbFiles } from '../../multicloud/plan/governance/cmdb.ts';
import { commsFiles, waveViews } from '../../multicloud/plan/governance/comms.ts';
import { opsFiles } from '../../multicloud/plan/governance/ops-runbooks.ts';
import { defaultRaci, raciFiles } from '../../multicloud/plan/governance/raci.ts';
import { capacityGrids, executiveSummary, gridCsv, markdownToHtml, waveReport } from '../../multicloud/plan/governance/reports.ts';
import { collectorFiles } from '../../multicloud/plan/intake/sources/collectors.ts';
import { validatePlan } from '../../multicloud/plan/intake/validate.ts';
import { backendBootstrapFiles } from '../../multicloud/plan/pipeline/backend-bootstrap.ts';
import { azureDevOpsFiles } from '../../multicloud/plan/pipeline/ci-azdo.ts';
import type { CiOptions } from '../../multicloud/plan/pipeline/ci-common.ts';
import { githubActionsFiles } from '../../multicloud/plan/pipeline/ci-github.ts';
import { gitlabCiFiles } from '../../multicloud/plan/pipeline/ci-gitlab.ts';
import {
  environmentDeployStacks, environmentFiles, environmentStacks, estateDeployStacks, type DeployStack, type EnvironmentOptions,
} from '../../multicloud/plan/pipeline/environments.ts';
import { packerFiles } from '../../multicloud/plan/pipeline/packer.ts';
import { defaultGovernance, slugName } from '../../multicloud/plan/options.ts';
import { planEnvelope } from '../../multicloud/plan/store.ts';
import type {
  ArchiveFormat, Cicd, Env, GeneratedProject, NonprodPct, Plan, PlanDecision, StateBackend, TargetDesign, WavePlan,
} from '../../multicloud/plan/types.ts';
import { exitPlanOf } from './wave-model.ts';
import { awsProjectTerraformDirs } from './project-execution-targets.ts';
import { resolveMovePath } from '../../multicloud/plan/execute/paths.ts';
import { wizardHandoffPolicyFindings, wizardHandoffReceipt } from '../../multicloud/plan/intake/wizard-handoff-policy.ts';

/** The parts a migration project can hold, in the order the checklist shows them. */
export type ProjectPart =
  | 'plan' | 'landing-zones' | 'app-stacks' | 'app-slices' | 'ansible' | 'execution' | 'waves' | 'governance' | 'reports' | 'pipeline' | 'collectors';

export const PROJECT_PARTS: readonly { readonly id: ProjectPart; readonly label: string; readonly folder: string; readonly note: string }[] = [
  { id: 'plan', label: 'Plan', folder: 'plan/', note: 'The plan itself, loadable on both pages.' },
  { id: 'landing-zones', label: 'Landing zones', folder: 'terraform/<platform>/', note: 'The landing zone, identity, connectivity and governance per platform (Terraform).' },
  { id: 'app-stacks', label: 'App stacks', folder: 'apps/<platform>/<env>/', note: 'Every app on a platform in one root module per environment, on the shared landing zone.' },
  { id: 'app-slices', label: 'Per-app projects', folder: 'apps/slices/<app>/', note: 'One project per selected application (Terraform, Ansible, its record).' },
  { id: 'ansible', label: 'Ansible', folder: 'ansible/', note: 'The site, inventories and roles for every planned server.' },
  { id: 'execution', label: 'Execution kit', folder: 'migration/execute/', note: 'Replication, test, cutover, rollback, validation and decommission scripts per path.' },
  { id: 'waves', label: 'Waves', folder: 'migration/', note: 'waves.csv and move-groups.csv (and the exit sequence in data-centre exit mode).' },
  { id: 'governance', label: 'Governance', folder: 'governance/', note: 'RACI, communications per wave, change requests, CMDB feeds and the operations runbooks.' },
  { id: 'reports', label: 'Reports', folder: 'reports/, capacity/', note: 'The migration project plan, wave reports, executive summary, capacity grids and generated-code index.' },
  { id: 'pipeline', label: 'Pipeline', folder: 'images/, ci/, backend-bootstrap/', note: 'Golden images (Packer), the CI/CD pipeline and the state-store bootstrap.' },
  { id: 'collectors', label: 'Collectors', folder: 'discovery/, coupling/', note: 'The discovery and coupling collectors to run on the source servers.' },
];

export interface ProjectOptions {
  readonly parts: readonly ProjectPart[];
  /** App ids for the per-app projects. */
  readonly apps?: readonly string[];
  readonly backend?: StateBackend;
  /** The CI/CD flavour (default: the plan's governance setting, else GitHub Actions). */
  readonly cicd?: Cicd;
  /** App-stack environments (default: the plan's governance environments). */
  readonly environments?: readonly Env[];
  readonly nonprodPct?: NonprodPct;
}

export interface MigrationProject {
  /** Path → text, sorted; every path under `<slug(plan)>/`. */
  readonly files: Readonly<Record<string, string>>;
  readonly findings: readonly Finding[];
  /** Each part's findings, and the paths it wrote. */
  readonly parts: readonly { readonly part: ProjectPart; readonly findings: readonly Finding[]; readonly paths: readonly string[] }[];
  readonly handoffs: GeneratedProject['handoffs'];
  readonly root: string;
}

export interface ProjectInput {
  readonly plan: Plan;
  readonly decision: PlanDecision;
  readonly design: TargetDesign;
  readonly waves: WavePlan;
}

export interface SharedStorageProjectEvidence{readonly ledger:string;readonly json:string;readonly csv:string;readonly markdown:string;}
/** Attach the current reconciliation, including explicit withheld/unpriced states. Never add charges or unblock execution. */
export function projectWithSharedStorage<T extends Pick<MigrationProject,'root'|'files'>>(project:T,evidence?:SharedStorageProjectEvidence):T{
 if(!evidence)return project;
 const prefix=project.root+'/',files={...project.files};
 const additions:Record<string,string>={'shared-storage/rdm-ledger.json':evidence.ledger,'shared-storage/rdm-reconciliation.json':evidence.json,'shared-storage/rdm-reconciliation.csv':evidence.csv,'shared-storage/rdm-reconciliation.md':evidence.markdown};
 for(const[path,body]of Object.entries(additions)){if(Object.hasOwn(files,prefix+path))throw Error('Shared-storage attachment cannot overwrite '+path);files[prefix+path]=body;}
 const qualification='This is shared-RDM disposition and owner-estimate evidence. Read its current/stale, unresolved, reviewed and unpriced states. Source TCO already includes shared RDM capacity; these estimates are not automatically added to source or destination TCO. This ledger does not approve MGN, provide a storage migration engine or establish live suitability.';
 const paths=Object.keys(additions),section=(relative:string)=>'\n\n## Shared storage planning evidence\n\n'+qualification+'\n\n'+paths.map(path=>'- ['+path+']('+relative+path+')').join('\n')+'\n';
 for(const[path,relative]of [['reports/migration-project-plan.md','../'],['README.md','']]as const)if(typeof files[prefix+path]==='string')files[prefix+path]+=section(relative);
 const html=prefix+'reports/migration-project-plan.html';if(typeof files[html]==='string')files[html]=files[html].replace('</body>','<section><h2>Shared storage planning evidence</h2><p>'+qualification+'</p><ul>'+paths.map(path=>'<li><a href="../'+path+'">'+path+'</a></li>').join('')+'</ul></section></body>');
 const index=prefix+'reports/generated-code-index.json';if(typeof files[index]==='string'){const value=JSON.parse(files[index]);if(Object.hasOwn(value,'sharedStorageEvidence'))throw Error('Shared-storage evidence index already exists');files[index]=JSON.stringify({...value,sharedStorageEvidence:{files:paths.map(path=>'../'+path),tcoAutomaticallyChanged:false,mgnUnblocked:false}},null,2)+'\n';}
 return{...project,files:Object.fromEntries(Object.entries(files).sort(([a],[b])=>a.localeCompare(b)))};
}

const csvCell = (v: unknown): string => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (head: readonly string[], rows: readonly (readonly unknown[])[]): string => [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n') + '\n';

/** The migration project: the swap point for WP-9's `generateProject`. */
export function assembleMigrationProject(input: ProjectInput, options: ProjectOptions): MigrationProject {
  const { plan, decision, design, waves } = input;
  const withDecision: Plan = { ...plan, decision };
  const root = slugName(plan.name) || 'migration-plan';
  const want = new Set(options.parts);
  const identityBlockers = validatePlan(plan).filter(f => (f.code === 'plan.sources.duplicate-name' || f.code.startsWith('plan.apps.edge-') || f.code === 'plan.apps.app-reference-case') && f.severity === 'error');
  const wizardFindings = wizardHandoffPolicyFindings(plan,design);
  const wizardBlockers = wizardFindings.filter(f => f.severity === 'error');
  const executionBlockers = [...identityBlockers,...wizardBlockers];
  const backend = options.backend ?? plan.generate?.backend ?? 'platform';
  const planB: Plan = { ...withDecision, generate: { parts: plan.generate?.parts ?? ['terraform', 'ansible', 'waves', 'bom', 'record'], archive: plan.generate?.archive ?? 'zip', backend } };
  const governance = plan.governance ?? defaultGovernance();
  const raci = governance.raci.length > 0 ? governance.raci : defaultRaci(withDecision);
  const views = waveViews(plan, waves);
  const out: Record<string, string> = {};
  const parts: { part: ProjectPart; findings: Finding[]; paths: string[] }[] = [];
  const handoffs: { terraform: GeneratedProject['handoffs']['terraform']; ansible?: GeneratedProject['handoffs']['ansible'] } = { terraform: {} };

  const run = (part: ProjectPart, make: () => { files: Readonly<Record<string, string>>; findings?: readonly Finding[] }): void => {
    if (!want.has(part)) return;
    if (executionBlockers.length && part !== 'plan' && part !== 'reports') {
      parts.push({ part, findings: [...executionBlockers], paths: [] });
      return;
    }
    const findings: Finding[] = [];
    const paths: string[] = [];
    try {
      const made = make();
      findings.push(...(made.findings ?? []));
      for (const [p, text] of Object.entries(made.files)) {
        out[p] = text;
        paths.push(p);
      }
    } catch (e) {
      findings.push(error('project.part-failed', `${PROJECT_PARTS.find((x) => x.id === part)?.label ?? part} could not be generated: ${e instanceof Error ? e.message : String(e)}`));
    }
    parts.push({ part, findings, paths: paths.sort() });
  };
  const prefix = (dir: string, files: Readonly<Record<string, string>>): Record<string, string> =>
    Object.fromEntries(Object.entries(files).map(([p, t]) => [`${dir}/${p}`, t]));

  run('plan', () => ({ files: { 'plan/plan.json': writeSettings(planEnvelope(plan) as unknown as Json, 'json') } }));

  run('landing-zones', () => {
    const tf = terraformFiles(planB, decision, design, { scope: 'landing-zone', waves });
    Object.assign(handoffs.terraform, tf.envelopes);
    return tf;
  });

  // App stacks per platform and environment, on the shared landing zone; the pipeline deploys them.
  const envOptions: EnvironmentOptions = { environments: options.environments ?? governance.environments, nonprodPct: options.nonprodPct ?? 25 };
  let appDeploy: DeployStack[] = [];
  run('app-stacks', () => {
    const apps = planToStacks(planB, decision, design, { scope: 'apps', landingZone: 'shared', waves });
    const envs = environmentStacks(apps, envOptions, design);
    appDeploy = environmentDeployStacks(envs.stacks);
    const files = environmentFiles(planB, envs.stacks, envOptions);
    return { files: files.files, findings: [...apps.findings, ...envs.findings, ...files.findings] };
  });

  run('app-slices', () => {
    const files: Record<string, string> = {};
    const findings: Finding[] = [];
    for (const id of options.apps ?? []) {
      const one = generateAppStack(planB, [id], { backend });
      const folder = sliceFolder(planB, [id]);
      for (const [p, t] of Object.entries(one.files)) files[`apps/slices/${p}`] = t;
      findings.push(...one.findings.map((f) => ({ ...f, path: f.path ? `apps/slices/${folder}/${f.path}` : `apps/slices/${folder}` })));
    }
    return { files, findings };
  });

  run('ansible', () => {
    const an = ansibleFiles(planB, decision, design, {waves});
    handoffs.ansible = an.envelope;
    return an;
  });

  run('execution', () => {
    // environmentStacks treats the designed estate as prod. Test/dev are altered
    // copies, regardless of the imported source workload's environment label.
    const awsComputeIds = new Set(design.platforms.filter(p=>p.platform==='aws').flatMap(p=>p.compute.map(c=>c.workload)));
    const terraformDirs = want.has('app-stacks') ? awsProjectTerraformDirs(
      plan.workloads.filter(w=>{
        if(decision.items[w.id]?.chosen?.platform!=='aws'||['retain','retire'].includes(decision.items[w.id]?.disposition??'')||!awsComputeIds.has(w.id))return false;
        const resolved=resolveMovePath(w,planB,decision);
        return resolved.target==='aws'&&resolved.path!==undefined;
      }).map(w=>w.id),
      appDeploy,out,
    ) : undefined;
    const kit = executionKit(planB, decision, design, waves, undefined, terraformDirs ? { terraformDirs, requireTerraformDirs: true } : {});
    return { files: prefix(EXECUTE_DIR, kit.files), findings: kit.findings };
  });

  run('waves', () => {
    const groupWave = new Map(waves.groups.map((g) => [g.id, g.wave]));
    const files: Record<string, string> = {
      'migration/waves.csv': csv(['wave', 'name', 'kind', 'start', 'end', 'move_groups', 'limited_by'], [...waves.waves].sort((a, b) => a.n - b.n).map((w) => [w.n, w.name ?? '', w.kind ?? 'app', w.start ?? '', w.end ?? '', w.groups.join(' '), w.limitedBy ?? ''])),
      'migration/move-groups.csv': csv(['group', 'name', 'wave', 'method', 'apps', 'items', 'why'], waves.groups.map((g) => [g.id, g.name ?? '', groupWave.get(g.id) ?? g.wave, g.method, (g.apps ?? []).join(' '), g.items.join(' '), g.why])),
    };
    const exit = exitPlanOf(plan, { ...waves, waves: waves.waves.filter((w) => w.kind !== 'exit') });
    if (exit) files['migration/exit-sequence.md'] = exitSequenceMarkdown(exit);
    return { files, findings: waves.findings };
  });

  run('governance', () => {
    const files: Record<string, string> = { ...raciFiles(raci) };
    const findings: Finding[] = [];
    for (const wave of views) Object.assign(files, commsFiles({ plan: withDecision, wave, raci, ...(plan.execution ? { execution: plan.execution } : {}), governance }));
    const crs = changeRequests(withDecision, views, { on: plan.savedAt.slice(0, 10), ...(plan.execution ? { execution: plan.execution } : {}) });
    Object.assign(files, changeRequestFiles(crs, { script: governance.cr.system === 'servicenow' }));
    const cmdb = cmdbFiles(withDecision, { design });
    Object.assign(files, cmdb.files);
    findings.push(...cmdb.findings);
    const ops = opsFiles(withDecision, raci, { design });
    Object.assign(files, ops.files);
    findings.push(...ops.findings);
    return { files, findings };
  });

  run('reports', () => {
    const ctx = { plan: withDecision, waves: views, design, raci };
    const summary = executiveSummary(ctx);
    const files: Record<string, string> = {
      'reports/executive-summary.md': summary.markdown,
      'reports/executive-summary.html': summary.html,
      ...(!executionBlockers.length ? { 'capacity/fetch-quotas.sh': fetchQuotasScript(plan) } : {}),
    };
    for (const g of capacityGrids(ctx)) files[`reports/capacity/${slugName(g.name) || 'grid'}.csv`] = gridCsv(g);
    for(const wave of views){const report=waveReport(ctx,wave.n);files[`reports/waves/wave-${wave.n}.md`]=report.markdown;files[`reports/waves/wave-${wave.n}.html`]=report.html;}
    return { files };
  });

  run('pipeline', () => {
    const lz = planToStacks(planB, decision, design, { scope: 'landing-zone', waves });
    const lzStacks = Object.values(lz.perPlatform).filter((s): s is PlatformStack => !!s);
    const deploy = [...estateDeployStacks(lz, 'landing-zone'), ...appDeploy];
    const apps = planToStacks(planB, decision, design, { scope: 'apps', landingZone: 'shared', waves });
    const appStacks = Object.values(apps.perPlatform).filter((s): s is PlatformStack => !!s);
    const packer = packerFiles(planB, design, [...lzStacks, ...appStacks]);
    const boot = backendBootstrapFiles(planB, design, deploy);
    const flavour = options.cicd ?? (governance.cicd === 'none' ? 'github-actions' : governance.cicd);
    const ci: CiOptions = { planId: plan.id, stacks: deploy, images: packer.images, files: { ...out, ...packer.files, ...boot.files } };
    const made = flavour === 'gitlab-ci' ? gitlabCiFiles(ci) : flavour === 'azure-devops' ? azureDevOpsFiles(ci) : githubActionsFiles(ci);
    return {
      // The pipeline's files are already keyed from the project root (ci/, .github/, .gitlab-ci.yml).
      files: { ...packer.files, ...boot.files, ...made.files },
      findings: [...packer.findings, ...boot.findings, ...made.findings],
    };
  });

  run('collectors', () => ({ files: { ...prefix('discovery', collectorFiles()), ...prefix('coupling', couplingFiles()) } }));

  if (identityBlockers.length) out['SOURCE-IDENTITY-BLOCKED.md'] = '# Source identity requires reconciliation\n\nExecutable migration files were withheld. Back up the plan and reconcile ambiguous source identities before generating again. Replace intake only after reviewing which existing edits will be lost.\n\n' + identityBlockers.map(f => '- ' + f.message).join('\n') + '\n';
  if(wizardBlockers.length)out['WIZARD-DECLARATIONS-BLOCKED.md']='# Wizard declarations require reconciliation\n\nExecutable files were withheld. The original declarations remain in the saved plan and report; they were not replaced by commercial/default assumptions.\n\n'+wizardBlockers.map(f=>'- '+f.message).join('\n')+'\n';
  const findings=[...new Map([...identityBlockers,...wizardFindings,...decision.findings,...Object.values(decision.items).flatMap(item=>item.findings),...design.findings,...waves.findings,...parts.flatMap(part=>part.findings)].map(f=>[JSON.stringify(f),f])).values()];
  if(want.has('reports')){
    const code=Object.keys(out).filter(path=>/\.(?:tf|tfvars|yml|yaml|ps1|py|sh|sql|json)$/.test(path)&&!path.startsWith('plan/')).sort();
    const procedures=Object.keys(out).filter(path=>/\.md$/.test(path)&&/^(?:migration|governance|apps|terraform|ansible)\//.test(path)).sort();
    const cell=(value:unknown)=>String(value??'—').replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
    const table=(headers:string[],rows:unknown[][])=>[headers.join(' | '),headers.map(()=>'---').join(' | '),...rows.map(row=>row.map(cell).join(' | '))].join('\n');
    const link=(path:string)=>`[${path}](../${encodeURI(path)})`;
    const wizard=wizardHandoffReceipt(plan);
    const wizardSection=wizard?['## Original wizard intent','',table(['Selection','Declaration'],[['Initiative name',wizard.name],['Description',wizard.description],['Source',wizard.source],['Target',wizard.target],['Offering',wizard.offering],['Region',wizard.region]]),'','### Retained wizard answers','',table(['Field','Declared answer'],Object.entries(wizard.answers&&typeof wizard.answers==='object'?wizard.answers:{}).map(([key,value])=>[key,Array.isArray(value)?value.join(', '):value])),'','These are retained user declarations, not independently verified authorization or control evidence. The current target design and generation findings below remain authoritative.','']:[];
    const report=[
      `# Migration project plan: ${plan.name}`,'',`Plan saved: ${plan.savedAt}. Destination platforms: ${decision.platforms.join(', ')||'not selected'}.`,'',
      `Generated package; deployment and migration have not run. ${findings.filter(f=>f.severity==='error').length} generation error(s), ${findings.filter(f=>f.severity==='warning').length} warning(s).`,'',
      ...wizardSection,
      '## Workload migration decisions','',
      table(['Item ID','Item','Kind','Source','Destination','Method','Disposition','Wave'],[...plan.workloads.map(w=>({...w,kind:'workload'})),...plan.databases.map(d=>({...d,kind:'database'}))].map(item=>{
        const choice=decision.items[item.id];const wave=views.find(w=>w.items.some(i=>i.id===item.id));
        return [item.id,item.name,item.kind,'origin' in item?item.origin:'—',choice?.chosen?.platform??(['retain','retire'].includes(choice?.disposition??'')?'N/A':'Unresolved'),choice?.method??'Unresolved',choice?.disposition??'Unresolved',wave?.n??'Unassigned'];
      })),'',
      '## Target infrastructure','',
      table(['Platform','Region','Recovery region','Networks','Log retention days'],design.platforms.map(p=>[p.platform,p.region,p.drRegion??'Not selected',p.networks.length,p.logRetentionDays])),'',
      '### Servers','',
      table(['Item ID','Workload','Platform','Size','vCPU','RAM (GiB)','Storage (GiB)','Network','Zone','Arrival method'],design.platforms.flatMap(p=>p.compute.map(c=>[c.workload,plan.workloads.find(w=>w.id===c.workload)?.name??c.workload,p.platform,c.size,c.vcpu,c.ramGib,c.disks.reduce((sum,disk)=>sum+disk.gib,0),c.network,c.zone,c.method??decision.items[c.workload]?.method??'Unresolved']))),'',
      '### Databases','',
      table(['Database','Platform','Service','Class','Storage (GiB)','Engine version','Availability'],design.platforms.flatMap(p=>p.databases.map(d=>[plan.databases.find(db=>db.id===d.database)?.name??d.database,p.platform,d.service,d.classOrShape,d.storageGib,d.engineVersion,d.ha]))),'',
      '## Selected security and data requirements','',
      table(['Setting','Selection'],[['Frameworks',plan.requirements.frameworks.join(', ')||'None selected'],['Sovereignty',plan.requirements.sovereignty],['Default residency',plan.requirements.defaultResidency],['Security baseline',plan.requirements.securityBaseline],['Key management',plan.requirements.keys],['Identity strategy',plan.requirements.identity.adStrategy],['Connectivity',plan.requirements.connection]]),'',
      'These are the plan selections, not evidence of agency approval, ATO, product-list acceptance or authorization to transfer data. Resolve the recorded findings and obtain the applicable workload and receiving-boundary decisions before execution.','',
      '## Application dependencies','',
      table(['From','To','Dependency kind'],plan.edges.map(edge=>[edge.from,edge.to,edge.kind])),'',
      '## Implementation sequence','',
      '1. Resolve the findings below and confirm inventory, dependencies, target sizing, region, data handling and the approved receiving boundary.',
      '2. Prepare remote state and the landing zone using the generated backend and Terraform files. Review the saved Terraform plan before applying it.',
      '3. Build application infrastructure and configure hosts with the included application Terraform and Ansible files.',
      '4. Follow the generated execution kit for replication and isolated testing. Check application dependencies, access, integrity, recovery and owner acceptance before cutover.',
      '5. Execute one approved wave at a time. Preserve rollback checkpoints; reconcile failures before retrying.',
      '6. Validate application behavior and data after cutover. Retain source recovery and required records until the approved decommission step.',
      '', '## Waves','',
      ...views.map(w=>`- [Wave ${w.n}${w.name?': '+cell(w.name):''}](waves/wave-${w.n}.md): ${w.items.length} items; ${w.start??'start unassigned'} → ${w.end??'end unassigned'}.`),
      ...(views.length?[]:['No waves assigned. Assign dependency-aware move groups and windows before execution.']),
      '', '## Included procedures and code','',
      ...parts.map(part=>`- ${PROJECT_PARTS.find(p=>p.id===part.part)?.label??part.part}: ${part.paths.length} files${part.findings.some(f=>f.severity==='error')?' — generation errors require resolution':''}.`),
      '', '### Procedures','',...procedures.map(path=>'- '+link(path)),
      '', '### Code','',...code.map(path=>'- '+link(path)),
      '', '## Generation findings','',
      ...(findings.length?findings.map(f=>`- ${cell(f.severity)}: ${cell(f.message)}${f.path?' ('+cell(f.path)+')':''}`):['No generation findings were reported. This does not establish deployment, authorization or application acceptance.']),
      '', 'Omitted project parts are not included in this download. Select the required infrastructure, configuration, execution and governance parts before using this as the complete delivery package.','',
    ].join('\n');
    out['reports/migration-project-plan.md']=report;
    out['reports/migration-project-plan.html']=markdownToHtml(report,`${plan.name}: migration project plan`);
    out['reports/generated-code-index.json']=JSON.stringify({planId:plan.id,savedAt:plan.savedAt,platforms:decision.platforms,executionStatus:'not-executed',findings,parts:parts.map(p=>({part:p.part,files:p.paths,findings:p.findings})),procedures,code},null,2)+'\n';
    const reports=parts.find(p=>p.part==='reports');reports?.paths.push('reports/migration-project-plan.md','reports/migration-project-plan.html','reports/generated-code-index.json');
  }
  out['README.md'] = readme(plan, parts);
  const files: Record<string, string> = {};
  for (const k of Object.keys(out).sort()) files[`${root}/${k}`] = out[k] as string;
  return {
    files,
    findings,
    parts: parts.map((p) => ({ ...p, paths: p.paths.map((x) => `${root}/${x}`) })),
    handoffs,
    root,
  };
}

function readme(plan: Plan, parts: readonly { part: ProjectPart; paths: readonly string[] }[]): string {
  const lines = [
    `# ${plan.name}: migration project`,
    '',
    'Review generation findings, target configuration and the saved deployment plan before applying any files. Generation does not execute deployment or migration. Supply credentials through the generated sensitive variables, approved environment, Ansible Vault or the platform secret store; protect exported configuration and state.',
    '',
    '## Parts',
    '',
    ...parts.map((p) => {
      const info = PROJECT_PARTS.find((x) => x.id === p.part);
      return `- **${info?.label ?? p.part}** (\`${info?.folder ?? ''}\`): ${info?.note ?? ''} ${p.paths.length} file${p.paths.length === 1 ? '' : 's'}.`;
    }),
    '',
    '## Order of operations',
    '',
    ...(parts.some(p=>p.part==='reports')?['Start with [the migration project plan](reports/migration-project-plan.md) for workload decisions, waves, findings and links to included procedures and code.','']:[]),
    '1. `backend-bootstrap/<platform>/` once, where the stacks keep remote state.',
    '2. `terraform/<platform>/`: the landing zones (wave 0).',
    '3. `apps/…`: the application stacks, then `ansible/`.',
    '4. `migration/execute/`: replicate, test, cut over, validate and decommission, wave by wave (see `migration/waves.csv`).',
    '',
  ];
  return lines.join('\n');
}

/** The zip's date: the plan's `savedAt`, as a zone-free local date, so the bytes do not depend on where it is built. */
export function projectDate(plan: Pick<Plan, 'savedAt'>): Date {
  const stamp = new Date(plan.savedAt);
  return Number.isNaN(stamp.getTime())
    ? new Date(1980, 0, 1)
    : new Date(stamp.getUTCFullYear(), stamp.getUTCMonth(), stamp.getUTCDate(), stamp.getUTCHours(), stamp.getUTCMinutes(), stamp.getUTCSeconds());
}

/** The project as one archive. */
export function archiveProject(plan: Pick<Plan, 'savedAt'>, files: Readonly<Record<string, string>>, format: ArchiveFormat = 'zip'): Promise<Uint8Array> {
  return format === 'tar.gz' ? tarGz(files, projectDate(plan)) : zip(files, projectDate(plan));
}
