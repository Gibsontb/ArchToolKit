import{azureLinuxGuestIdentityFindings}from'../../multicloud/plan/azure-linux-guest-identity.ts';
import{commercialNewTwoRdsParts,newTwoRdsEnvironments,newTwoRdsEnvironmentStacks}from'../../multicloud/plan/aws-new-two-rds.ts';
import{eventInfrastructureBindingSelected}from'../../multicloud/plan/aws-new-event-infrastructure.ts';
import{isCommercialNewOracle}from'../../multicloud/plan/aws-new-oracle.ts';import{newOracleEnvironmentStacks}from'../../multicloud/plan/aws-new-oracle-environments.ts';
import{commercialNewRdsEfsParts,newRdsEfsEnvironments,newRdsEfsEnvironmentStacks}from'../../multicloud/plan/aws-new-rds-efs.ts';
import{isCommercialNewMariaDb}from'../../multicloud/plan/aws-new-mariadb.ts';
import{newMariaDbEnvironmentStacks}from'../../multicloud/plan/aws-new-mariadb-environments.ts';
import{isCommercialNewSqlServer}from'../../multicloud/plan/aws-new-sqlserver.ts';
import{newSqlServerEnvironmentStacks}from'../../multicloud/plan/aws-new-sqlserver-environments.ts';
import{commercialNewEfsParts,newEfsEnvironments,newEfsEnvironmentStacks,newEfsTargets,type NewEfsTarget}from'../../multicloud/plan/aws-new-efs.ts';
import{commercialNewKafkaParts,newKafkaEnvironments,newKafkaEnvironmentStacks,newKafkaTargets,type NewKafkaTarget}from'../../multicloud/plan/aws-new-kafka.ts';
import{commercialVdiPersonalParts,vdiPersonalEnvironments,vdiPersonalEnvironmentStacks,vdiPersonalTargets,type VdiPersonalTarget}from'../../multicloud/plan/aws-vdi-personal.ts';
import{commercialDefaultFileShareParts,defaultFileShareEnvironments,defaultFileShareEnvironmentStacks,defaultFileShareTargets,type DefaultFileShareTarget}from'../../multicloud/plan/aws-default-file-share.ts';
import{commercialDefaultStaticParts,defaultStaticEnvironments,defaultStaticEnvironmentStacks,defaultStaticTargets,type DefaultStaticTarget}from'../../multicloud/plan/aws-default-static-site.ts';
import{commercialDefaultMessagingParts,defaultMessagingEnvironments,defaultMessagingEnvironmentStacks,defaultMessagingTargets,type DefaultMessagingTarget}from'../../multicloud/plan/aws-default-messaging.ts';
import{newDefaultTemplateReleaseFindings}from'../../multicloud/plan/new-default-template-policy.ts';
import{commercialDefaultBatchParts,defaultBatchEnvironments,defaultBatchEnvironmentStacks,defaultBatchTargets,type DefaultBatchTarget}from'../../multicloud/plan/aws-default-batch.ts';
import{apiLoggingPreflight,API_LOGGING_PREREQUISITE_GUIDE}from'../../cloud/aws-new-api-logging-prerequisite.ts';
import{commercialDefaultApiParts}from'../../multicloud/plan/aws-default-api.ts';
import{defaultApiEnvironments,defaultApiEnvironmentStacks,defaultApiTargets,type DefaultApiTarget}from'../../multicloud/plan/aws-default-api-environments.ts';
import{commercialNewEventInfrastructure,eventInfrastructureEnvironments,eventInfrastructureEnvironmentStacks,eventInfrastructureTargets,type EventInfrastructureTarget}from'../../multicloud/plan/aws-new-event-infrastructure.ts';
import{commercialDefaultWebAppParts}from'../../multicloud/plan/aws-default-webapp.ts';
import{defaultWebAppEnvironments,defaultWebAppEnvironmentStacks,defaultWebAppTargets,type DefaultWebAppTarget}from'../../multicloud/plan/aws-default-webapp-environments.ts';
import{commercialNewManagedContainerComposition,newManagedContainerEnvironments,newManagedContainerEnvironmentStacks,newManagedContainerTargets,type NewManagedContainerTarget}from'../../multicloud/plan/aws-new-managed-container-composition.ts';
import{commercialNewLinuxRdsComposition,newLinuxRdsEnvironments,newLinuxRdsEnvironmentStacks,newLinuxRdsGuide}from'../../multicloud/plan/aws-new-linux-rds-composition.ts';
import{newManagedRdsCreationFindings}from'../../multicloud/plan/new-managed-rds-policy.ts';
import{isCommercialNewWindowsDeployment,newWindowsCreationFindings,newWindowsDeploymentEnvironments,newWindowsEnvironmentStacks,awsNewWindowsTargets,type AwsNewWindowsTarget}from'../../multicloud/plan/aws-new-windows-deployment.ts';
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

import { error, info, type Finding } from '../../core/findings.ts';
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
import { awsNewPostgresTerraformDirs,awsNewManagedRdsEnvironmentTargets,awsProjectTerraformDirs } from './project-execution-targets.ts';
import { resolveMovePath } from '../../multicloud/plan/execute/paths.ts';
import{newPostgresNetworkFindings}from'../../multicloud/plan/new-postgres-networks.ts';
import { wizardHandoffPolicyFindings, wizardHandoffReceipt } from '../../multicloud/plan/intake/wizard-handoff-policy.ts';
import{isSourceFreeInfrastructure,isSourceFreeDeployment,infrastructureGuide,infrastructureGuideFile,isCommercialNewManagedRds,newPostgresEnvironments,type ManagedRdsEnvironmentTarget}from'../../multicloud/plan/new-service-infrastructure.ts';
import{isCommercialNewLinuxDeployment,newLinuxDeploymentEnvironments,newLinuxEnvironmentStacks,awsNewLinuxTargets,AWS_NEW_LINUX_GUIDE,type AwsNewLinuxTarget}from'../../multicloud/plan/aws-new-linux-deployment.ts';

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
  const twoRdsComposition=commercialNewTwoRdsParts(plan),rdsEfsComposition=commercialNewRdsEfsParts(plan);const efsComposition=commercialNewEfsParts(plan),kafkaComposition=commercialNewKafkaParts(plan),vdiComposition=commercialVdiPersonalParts(plan),fileShareComposition=commercialDefaultFileShareParts(plan),staticComposition=commercialDefaultStaticParts(plan),messagingComposition=commercialDefaultMessagingParts(plan);const batchComposition=commercialDefaultBatchParts(plan),apiComposition=commercialDefaultApiParts(plan),eventComposition=commercialNewEventInfrastructure(plan),composition=commercialNewLinuxRdsComposition(plan),managedComposition=commercialNewManagedContainerComposition(plan),webComposition=commercialDefaultWebAppParts(plan);
  const withDecision: Plan = { ...plan, decision };
  const root = slugName(plan.name) || 'migration-plan';
  const want = new Set(options.parts);
  const identityBlockers = validatePlan(plan).filter(f => (f.code === 'plan.sources.duplicate-name' || f.code.startsWith('plan.apps.edge-') || f.code === 'plan.apps.app-reference-case') && f.severity === 'error');
  const wizardFindings = wizardHandoffPolicyFindings(plan,design);
  const wizardBlockers = wizardFindings.filter(f => f.severity === 'error');
  const executionBlockers = [...azureLinuxGuestIdentityFindings(plan,decision,design).filter(f=>f.severity==='error'),...newDefaultTemplateReleaseFindings(plan),...identityBlockers,...wizardBlockers,...newWindowsCreationFindings(plan,design),...newManagedRdsCreationFindings(plan)];
  const backend = options.backend ?? plan.generate?.backend ?? 'platform';
  const planB: Plan = { ...withDecision, generate: { parts: plan.generate?.parts ?? ['terraform', 'ansible', 'waves', 'bom', 'record'], archive: plan.generate?.archive ?? 'zip', backend } };
  const governance = plan.governance ?? defaultGovernance();
  const raci = governance.raci.length > 0 ? governance.raci : defaultRaci(withDecision);
  const views = waveViews(plan, waves);
  const out: Record<string, string> = {};
  if(composition&&!executionBlockers.length)out['AWS-NEW-LINUX-RDS.md']=newLinuxRdsGuide(plan);
  if(isSourceFreeInfrastructure(plan)&&!executionBlockers.length)out[infrastructureGuideFile(plan)]=infrastructureGuide(plan);
  if(apiComposition&&!executionBlockers.length){out['API-GATEWAY-LOGGING-PREREQUISITE.md']=API_LOGGING_PREREQUISITE_GUIDE;out['check-api-logging.py']=apiLoggingPreflight();}
  if(isCommercialNewLinuxDeployment(plan)&&!executionBlockers.length)out['AWS-NEW-LINUX-DEPLOYMENT.md']=AWS_NEW_LINUX_GUIDE;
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
  const selectedEnvironments=newTwoRdsEnvironments(plan,options.environments)??newRdsEfsEnvironments(plan,options.environments)??newEfsEnvironments(plan,options.environments)??newKafkaEnvironments(plan,options.environments)??vdiPersonalEnvironments(plan,options.environments)??defaultFileShareEnvironments(plan,options.environments)??defaultStaticEnvironments(plan,options.environments)??defaultMessagingEnvironments(plan,options.environments)??defaultBatchEnvironments(plan,options.environments)??defaultApiEnvironments(plan,options.environments)??eventInfrastructureEnvironments(plan,options.environments)??defaultWebAppEnvironments(plan,options.environments)??newManagedContainerEnvironments(plan,options.environments)??newLinuxRdsEnvironments(plan,options.environments)??newPostgresEnvironments(plan,options.environments)??newWindowsDeploymentEnvironments(plan,options.environments)??newLinuxDeploymentEnvironments(plan,options.environments);
  const envOptions: EnvironmentOptions = { environments: selectedEnvironments?.environments??options.environments ?? governance.environments, nonprodPct: options.nonprodPct ?? (twoRdsComposition||rdsEfsComposition||vdiComposition||fileShareComposition||staticComposition||messagingComposition||batchComposition||eventComposition||webComposition||managedComposition||composition||isCommercialNewManagedRds(plan)||isCommercialNewLinuxDeployment(plan)||isCommercialNewWindowsDeployment(plan)?plan.appPlans?.[0]?.load?.nonprodPct:undefined) ?? 25 };
  let appDeploy: DeployStack[] = [];
  let managedRdsTargets:readonly ManagedRdsEnvironmentTarget[]|undefined;
  let apiTargets:readonly DefaultApiTarget[]|undefined;
  let fileShareTargets:readonly DefaultFileShareTarget[]|undefined;
  let staticTargets:readonly DefaultStaticTarget[]|undefined;
  let vdiTargets:readonly VdiPersonalTarget[]|undefined;
  let efsTargets:readonly NewEfsTarget[]|undefined;
  let kafkaTargets:readonly NewKafkaTarget[]|undefined;
  let messagingTargets:readonly DefaultMessagingTarget[]|undefined;
  let batchTargets:readonly DefaultBatchTarget[]|undefined;
  let eventTargets:readonly EventInfrastructureTarget[]|undefined;
  let managedTargets:readonly NewManagedContainerTarget[]|undefined;
  let webTargets:readonly DefaultWebAppTarget[]|undefined;
  let linuxTargets:readonly AwsNewLinuxTarget[]|undefined;
 let windowsTargets:readonly AwsNewWindowsTarget[]|undefined;
  run('app-stacks', () => {
    const apps = planToStacks(planB, decision, design, { scope: 'apps', landingZone: 'shared', waves });
    const appFindings=batchComposition?apps.findings.filter(f=>!(f.code==='plan.tf.pattern-not-generated'&&[batchComposition.compute,batchComposition.storage,batchComposition.workflow].some(c=>f.message.includes('the '+c.name+' component ('+c.tierPattern+')')))):eventComposition?apps.findings.filter(f=>!(f.code==='plan.tf.pattern-not-generated'&&f.message.includes(eventComposition.storage.name))):apps.findings;
    const envs = twoRdsComposition?newTwoRdsEnvironmentStacks(plan,apps,envOptions,design):rdsEfsComposition?newRdsEfsEnvironmentStacks(plan,apps,envOptions,design):isCommercialNewOracle(plan)?newOracleEnvironmentStacks(plan,apps,envOptions,design):isCommercialNewMariaDb(plan)?newMariaDbEnvironmentStacks(plan,apps,envOptions,design):isCommercialNewSqlServer(plan)?newSqlServerEnvironmentStacks(plan,apps,envOptions,design):efsComposition?newEfsEnvironmentStacks(plan,apps,envOptions,design):kafkaComposition?newKafkaEnvironmentStacks(plan,apps,envOptions,design):vdiComposition?vdiPersonalEnvironmentStacks(plan,apps,envOptions,design):fileShareComposition?defaultFileShareEnvironmentStacks(plan,apps,envOptions,design):staticComposition?defaultStaticEnvironmentStacks(plan,apps,envOptions,design):messagingComposition?defaultMessagingEnvironmentStacks(plan,apps,envOptions,design):batchComposition?defaultBatchEnvironmentStacks(plan,apps,envOptions,design):apiComposition?defaultApiEnvironmentStacks(plan,apps,envOptions,design):eventComposition?eventInfrastructureEnvironmentStacks(plan,apps,envOptions,design):webComposition?defaultWebAppEnvironmentStacks(plan,apps,envOptions,design):managedComposition?newManagedContainerEnvironmentStacks(plan,apps,envOptions,design):composition?newLinuxRdsEnvironmentStacks(plan,apps,envOptions,design):isCommercialNewWindowsDeployment(plan)?newWindowsEnvironmentStacks(plan,apps,envOptions,design):isCommercialNewLinuxDeployment(plan)?newLinuxEnvironmentStacks(plan,apps,envOptions,design):environmentStacks(apps, envOptions, design);
    const networkChecks=twoRdsComposition||rdsEfsComposition||batchComposition||webComposition||managedComposition||composition||isCommercialNewManagedRds(plan)?newPostgresNetworkFindings(envs.stacks,design,isCommercialNewSqlServer(plan)||rdsEfsComposition?.engine==='sqlserver',isCommercialNewMariaDb(plan)||rdsEfsComposition?.engine==='mariadb',isCommercialNewOracle(plan)||rdsEfsComposition?.engine==='oracle'):[];
    if(networkChecks.some(f=>f.severity==='error')){executionBlockers.push(...networkChecks.filter(f=>f.severity==='error'));return{files:{},findings:[...appFindings,...envs.findings,...networkChecks]};}
    appDeploy = environmentDeployStacks(envs.stacks);
    const files = environmentFiles(planB, envs.stacks, envOptions);
    if(twoRdsComposition)managedRdsTargets=awsNewManagedRdsEnvironmentTargets(plan.databases,appDeploy,files.files);
    if(rdsEfsComposition)managedRdsTargets=awsNewManagedRdsEnvironmentTargets(rdsEfsComposition.databasePlan.databases,appDeploy,files.files);
    if(rdsEfsComposition)efsTargets=newEfsTargets(rdsEfsComposition.efsPlan,appDeploy,files.files,out);
    if(isCommercialNewManagedRds(plan))managedRdsTargets=awsNewManagedRdsEnvironmentTargets(plan.databases,appDeploy,files.files);
    if(fileShareComposition)fileShareTargets=defaultFileShareTargets(plan,appDeploy,files.files);
    if(staticComposition)staticTargets=defaultStaticTargets(plan,appDeploy,files.files);
    if(vdiComposition)vdiTargets=vdiPersonalTargets(plan,appDeploy,files.files);
    if(efsComposition)efsTargets=newEfsTargets(plan,appDeploy,files.files,out);
    if(kafkaComposition)kafkaTargets=newKafkaTargets(plan,appDeploy,files.files);
    if(messagingComposition)messagingTargets=defaultMessagingTargets(plan,appDeploy,files.files);
    if(batchComposition)batchTargets=defaultBatchTargets(plan,appDeploy,files.files);
    if(apiComposition)apiTargets=defaultApiTargets(plan,appDeploy,files.files);
    if(eventComposition)eventTargets=eventInfrastructureTargets(plan,appDeploy,files.files);
    if(webComposition)webTargets=defaultWebAppTargets(plan,appDeploy,files.files);
    if(managedComposition)managedTargets=newManagedContainerTargets(plan,appDeploy,files.files);
    if(isCommercialNewWindowsDeployment(plan))windowsTargets=awsNewWindowsTargets(plan,design,envs.stacks,files.files);
 if(composition||isCommercialNewLinuxDeployment(plan))linuxTargets=awsNewLinuxTargets(composition?.vmPlan??plan,design,envs.stacks,files.files);
    return { files: files.files, findings: [...appFindings, ...envs.findings, ...files.findings] };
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
    const an = ansibleFiles(planB, decision, design, {waves,...(composition||isCommercialNewLinuxDeployment(plan)?{deploymentEnvironments:envOptions.environments}:{})});
    if(!isSourceFreeInfrastructure(plan))handoffs.ansible = an.envelope;
    return an;
  });

  run('execution', () => {
    // environmentStacks treats the designed estate as prod. Test/dev are altered
    // copies, regardless of the imported source workload's environment label.
    const awsComputeIds = new Set(design.platforms.filter(p=>p.platform==='aws').flatMap(p=>p.compute.map(c=>c.workload)));
    const terraformDirs = want.has('app-stacks') ? twoRdsComposition?awsNewPostgresTerraformDirs(plan.databases,appDeploy,out):rdsEfsComposition?{...Object.fromEntries((efsTargets??[]).map(t=>[t.item,t.terraformDir])),...awsNewPostgresTerraformDirs(rdsEfsComposition.databasePlan.databases,appDeploy,out)}:efsComposition?Object.fromEntries((efsTargets??[]).map(t=>[t.item,t.terraformDir])):kafkaComposition?Object.fromEntries((kafkaTargets??[]).map(t=>[t.item,t.terraformDir])):vdiComposition?Object.fromEntries((vdiTargets??[]).map(t=>[t.item,t.terraformDir])):fileShareComposition?Object.fromEntries((fileShareTargets??[]).map(t=>[t.item,t.terraformDir])):staticComposition?Object.fromEntries((staticTargets??[]).map(t=>[t.item,t.terraformDir])):messagingComposition?Object.fromEntries((messagingTargets??[]).map(t=>[t.item,t.terraformDir])):batchComposition?Object.fromEntries((batchTargets??[]).map(t=>[t.item,t.terraformDir])):apiComposition?Object.fromEntries((apiTargets??[]).map(t=>[t.item,t.terraformDir])):eventComposition?Object.fromEntries((eventTargets??[]).map(t=>[t.item,t.terraformDir])):webComposition?Object.fromEntries((webTargets??[]).map(t=>[t.item,t.terraformDir])):managedComposition?Object.fromEntries((managedTargets??[]).map(t=>[t.item,t.terraformDir])):composition?{...Object.fromEntries((linuxTargets??[]).map(t=>[t.workload,t.terraformDir])),...awsNewPostgresTerraformDirs(plan.databases,appDeploy,out)}:isCommercialNewWindowsDeployment(plan)?Object.fromEntries((windowsTargets??[]).map(t=>[t.workload,t.terraformDir])):isCommercialNewLinuxDeployment(plan)?Object.fromEntries((linuxTargets??[]).map(t=>[t.workload,t.terraformDir])):isCommercialNewManagedRds(plan)?awsNewPostgresTerraformDirs(plan.databases,appDeploy,out):awsProjectTerraformDirs(
      plan.workloads.filter(w=>{
        if(decision.items[w.id]?.chosen?.platform!=='aws'||['retain','retire'].includes(decision.items[w.id]?.disposition??'')||!awsComputeIds.has(w.id))return false;
        const resolved=resolveMovePath(w,planB,decision);
        // New services resolve to deploy before a migration adapter/target is
        // chosen. Their AWS decision and actual compute membership were checked
        // above; retain the reviewed infrastructure target's project root too.
        return resolved.path!==undefined&&(resolved.target==='aws'||isSourceFreeInfrastructure(plan)&&resolved.path==='deploy');
      }).map(w=>w.id),
      appDeploy,out,
    ) : undefined;
    const kit = executionKit(planB, decision, design, waves, undefined, terraformDirs ? { terraformDirs, requireTerraformDirs: true,...(twoRdsComposition?{newManagedRdsTargets:managedRdsTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(rdsEfsComposition?{newEfsTargets:efsTargets,newManagedRdsTargets:managedRdsTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(efsComposition?{newEfsTargets:efsTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(kafkaComposition?{newKafkaTargets:kafkaTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(vdiComposition?{newVdiPersonalTargets:vdiTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(fileShareComposition?{newFileShareTargets:fileShareTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(staticComposition?{newStaticTargets:staticTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}),...(messagingComposition?{newMessagingTargets:messagingTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}),...(batchComposition?{newDefaultBatchTargets:batchTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(apiComposition?{newDefaultApiTargets:apiTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(eventComposition?{newEventTargets:eventTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(webComposition?{newDefaultWebAppTargets:webTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(managedComposition?{newManagedContainerTargets:managedTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(composition?{newLinuxRdsTargets:linuxTargets,infrastructureRoots:appDeploy.filter(s=>s.platform==='aws')}:{}) ,...(isCommercialNewWindowsDeployment(plan)?{newWindowsTargets:windowsTargets}:{}),...(isCommercialNewLinuxDeployment(plan)?{newLinuxTargets:linuxTargets}:{}),...(isCommercialNewManagedRds(plan)?{infrastructureRoots:appDeploy.filter(s=>s.platform==='aws'),newManagedRdsTargets:managedRdsTargets}:{}) } : {});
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
    for (const wave of views) Object.assign(files, commsFiles({ plan: withDecision, wave, raci, ...(isSourceFreeDeployment(plan)?{sourceFreeDeployment:true}:{}), ...(plan.execution ? { execution: plan.execution } : {}), governance }));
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
      ...(!executionBlockers.length ? { 'capacity/fetch-quotas.sh': fetchQuotasScript(plan, undefined, {plan,design}) } : {}),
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
    const appFindings=batchComposition?apps.findings.filter(f=>!(f.code==='plan.tf.pattern-not-generated'&&[batchComposition.compute,batchComposition.storage,batchComposition.workflow].some(c=>f.message.includes('the '+c.name+' component ('+c.tierPattern+')')))):eventComposition?apps.findings.filter(f=>!(f.code==='plan.tf.pattern-not-generated'&&f.message.includes(eventComposition.storage.name))):apps.findings;
    const appStacks = Object.values(apps.perPlatform).filter((s): s is PlatformStack => !!s);
    const packer:ReturnType<typeof packerFiles> = isSourceFreeInfrastructure(plan)
      ? {files:{},images:[],findings:[info(twoRdsComposition?'project.new-two-rds.infrastructure-only':rdsEfsComposition?'project.new-rds-efs.infrastructure-only':isCommercialNewMariaDb(plan)?'project.new-mariadb.managed-only':isCommercialNewSqlServer(plan)?'project.new-sqlserver.managed-only':managedComposition?.messagingKind==='kafka'?'project.new-eks-kafka.infrastructure-only':kafkaComposition?'project.new-kafka.infrastructure-only':vdiComposition?'project.new-personal.infrastructure-only':fileShareComposition?'project.new-file-share.service-only':staticComposition?'project.new-static.infrastructure-only':messagingComposition?'project.new-messaging.infrastructure-only':webComposition?'project.new-webapp.managed-only':isCommercialNewWindowsDeployment(plan)?'project.new-windows.infrastructure-only':isCommercialNewManagedRds(plan)?'project.new-postgresql.managed-only':'project.gov-greenfield.existing-image-only',twoRdsComposition?(twoRdsComposition.services.length===2?'Two independent new managed databases have no guest image/Packer build. Private TLS, client identity, schema/data and recovery remain owner prerequisites.':twoRdsComposition.services.length+' independent new managed databases have no guest image/Packer build. Private TLS, client identity, schema/data and recovery remain owner prerequisites.'):rdsEfsComposition?'Two independent managed Database/EFS services have no guest image or Packer build. Follow each service owner connectivity, application identity and recovery prerequisites; no mount or data binding is inferred.':managedComposition?.messagingKind==='kafka'?'EKS/MSK/RDS managed infrastructure has no guest image or Packer build. Owner application image/manifests, IAM client identity/topics and private database prerequisites remain unresolved.':kafkaComposition?'Private MSK infrastructure has no guest image or Packer build. Follow the generated Kafka setup guide and required owner client-network, IAM and topic/application prerequisites; these are not verified by this export.':vdiComposition?'Personal desktops have no guest image/automation. Required existing directory/bundle/users, registration/state review and private authentication prerequisites are not verified.':fileShareComposition?'Managed FSx Windows has no guest image; owner directory/private access and explicit share/ACL procedures are required, not automatically executed.':staticComposition?'Private S3 origin and public CloudFront viewers have no guest image. Independent public-content release remains required; no content was published.':messagingComposition?'Private messaging infrastructure has no guest image or Packer build. Protected administrator and owner messaging prerequisites remain; Terraform CI is included.':webComposition?'Default Beanstalk/RDS/Valkey creation uses an owner-existing artifact; no guest image or Packer build is included. Required artifact and TLS inputs remain operator prerequisites.':isCommercialNewWindowsDeployment(plan)?'Windows stock-image infrastructure only: no Packer/image build or guest baseline is emitted; Terraform CI remains included.':isCommercialNewManagedRds(plan)?'Managed RDS database has no guest image; no Packer or guest baseline is generated. Terraform environment CI remains included.':'The reviewed GovCloud new-service profile uses an existing approved AMI. Image building and Packer guest baselines are not generated; Terraform infrastructure CI remains included.')]}
      : packerFiles(planB, design, [...lzStacks, ...appStacks]);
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

  run('collectors', () => isSourceFreeDeployment(plan)
    ? {files:{'discovery/README.md':twoRdsComposition?(twoRdsComposition.services.length===2?'# Two independent new databases: no discovered source':'# '+twoRdsComposition.services.length+' independent new databases: no discovered source')+'\n\nOwner private client/application identity and recovery prerequisites only. No source collectors or retirement.\n':rdsEfsComposition?'# Two new independent managed services: no discovered source\n\nDatabase and EFS owner connectivity/identity/recovery prerequisites only. No source collectors or retirement.\n':isCommercialNewMariaDb(plan)?'# New MariaDB managed service: no discovered source\\n\\nUse actual environment RDS targets and private TLS/application/recovery prerequisites. No source collector or retirement.\\n':isCommercialNewSqlServer(plan)?'# New SQL Server managed service: no discovered source\n\nUse actual environment RDS targets and SQL Server private TLS/owner application/recovery prerequisites. No source collector or retirement.\n':managedComposition?.messagingKind==='kafka'?'# New EKS/MSK/RDS: no discovered source\n\nReview actual managed targets and owner application/IAM/topics/database prerequisites; no source collectors or retirement.\n':vdiComposition?'# New Personal desktops: no discovered source\n\nUse actual per-user/environment targets and owner directory/bundle/login prerequisites. No collector scripts or source retirement.\n':fileShareComposition?'# New private file service: no discovered source\n\nUse actual FSx environment outputs and required owner AD/access values. Follow explicit share/ACL/client/recovery setup; no source collectors or guest installers are generated.\n':staticComposition?'# New static site: no source\n\nNo discovered source or coupling collectors. Follow AWS-NEW-STATIC-SITE.md: public viewers require independently authorized PUBLIC content; no content is included or published.\n':messagingComposition?'# New private Messaging service: no source\n\nNo discovered source exists; no source/coupling collector scripts are generated. Review actual broker and owner messaging prerequisites.\n':apiComposition?'# New API application: no discovered source\n\nLambda, REST API and managed RDS are new service targets. Follow the owner application artifact, explicit IAM route authorization, regional logging prerequisite and private database procedures. No source/coupling collectors are generated.\n':webComposition?'# New managed web application: no source\n\nThere is no discovered VM/database to collect or migrate. Follow the owner-existing artifact, Foundation, TLS, managed RDS and Valkey procedures. No collectors are generated.\n':isCommercialNewWindowsDeployment(plan)?'# New Windows infrastructure: no source\n\nNo discovered source or coupling collectors are generated. Verify target infrastructure and independent SSM readiness.\n':isCommercialNewManagedRds(plan)?'# New database service: no source\n\nNo discovered database/VM exists to collect or migrate. Review the managed RDS target, private connectivity, approved credentials and recovery prerequisites. No collector scripts are generated.\n':'# New service: source collection is not applicable\n\nThis reviewed GovCloud existing-image infrastructure profile has no discovered source. Source and coupling collection scripts are not generated. Review the target Foundation, reviewed image, guest access and capacity/quota prerequisites instead. Existing infrastructure metadata and quotas are not evidence of guest or application acceptance.\n'},findings:[info(twoRdsComposition?'project.new-two-rds.no-source-collectors':rdsEfsComposition?'project.new-rds-efs.no-source-collectors':isCommercialNewSqlServer(plan)?'project.new-sqlserver.no-source-collectors':vdiComposition?'project.new-personal.no-source-collectors':fileShareComposition?'project.new-file-share.no-source-collectors':apiComposition?'project.new-api.no-source-collectors':webComposition?'project.new-webapp.no-source-collectors':isCommercialNewManagedRds(plan)?'project.new-postgresql.no-source-collectors':'project.gov-greenfield.no-source-collectors','No source/coupling collection scripts are generated for a new service with no discovered source. The requested collectors part contains an explicit scope note.')]}
    : { files: { ...prefix('discovery', collectorFiles()), ...prefix('coupling', couplingFiles()) } });

  if (identityBlockers.length) out['SOURCE-IDENTITY-BLOCKED.md'] = '# Source identity requires reconciliation\n\nExecutable migration files were withheld. Back up the plan and reconcile ambiguous source identities before generating again. Replace intake only after reviewing which existing edits will be lost.\n\n' + identityBlockers.map(f => '- ' + f.message).join('\n') + '\n';
  if(wizardBlockers.length)out['WIZARD-DECLARATIONS-BLOCKED.md']='# Wizard declarations require reconciliation\n\nExecutable files were withheld. The original declarations remain in the saved plan and report; they were not replaced by commercial/default assumptions.\n\n'+wizardBlockers.map(f=>'- '+f.message).join('\n')+'\n';
  const findings=[...new Map([...newDefaultTemplateReleaseFindings(plan),...identityBlockers,...wizardFindings,...decision.findings,...Object.values(decision.items).flatMap(item=>item.findings),...design.findings,...waves.findings,...parts.flatMap(part=>part.findings)].map(f=>[JSON.stringify(f),f])).values()];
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
      ...(isCommercialNewOracle(plan)?['### Actual private Oracle19c SE2 targets','',table(['Environment','Actual resource','Class','Client endpoint'],(managedRdsTargets??[]).map(t=>[t.env,t.terraformResource,String(t.actualSpecification?.instanceClass??''),'TCPS2484; owner SID and trusted CA wallet'])),'','Single-AZ non-CDB19c/license-included infrastructure only. Exact regional RU, SID and approved client groups have no defaults. Native1521 is not a client endpoint; application schemas, license review, connectivity and recovery acceptance remain owner prerequisites.','']:rdsEfsComposition?['### Actual independent Database and EFS service targets','',table(['Kind','Environment','Terraform root','Actual resource'],[...(managedRdsTargets??[]).map(t=>['Managed RDS',t.env,t.terraformDir,t.terraformResource]),...(efsTargets??[]).map(t=>['Private Regional EFS',t.env,t.terraformDir,t.terraformResource])]),'','Shared Foundation/backend, independent owner application/database/EFS client prerequisites. No EFS-to-RDS mount or data binding.','']:isCommercialNewMariaDb(plan)?['### Actual MariaDB managed database targets','',table(['Environment','Actual resource','Class','Engine/version','Allocated GiB','Managed availability'],(managedRdsTargets??[]).map(t=>[t.env,t.terraformResource,String(t.actualSpecification?.instanceClass??''),'MariaDB11.4',String(t.actualSpecification?.allocatedStorageGiB??''),t.managedAvailability])),'','GPL/private TLS infrastructure only. Managed standby is not Galera or MySQL Group Replication; application users/schema, recovery and live acceptance remain owner prerequisites.','']:isCommercialNewSqlServer(plan)?['### Actual SQL Server managed database targets','',table(['Environment','Actual RDS resource','Class','Engine/version','Allocated GiB','Availability'],(managedRdsTargets??[]).map(t=>[t.env,t.terraformResource,String(t.actualSpecification?.instanceClass??''),String(t.actualSpecification?.engine??'')+' '+String(t.actualSpecification?.version??''),String(t.actualSpecification?.allocatedStorageGiB??''),t.managedAvailability])),'','SQL Server2022 Standard/license-included infrastructure only. Computed class floors and capped storage are explicit; private TLS, application SQL identities/schema and recovery require owner acceptance. No IAM DB authentication, native AG topology, source/guest automation or SQL execution.','']:efsComposition?['### Actual private Regional EFS targets','',table(['Item','Environment','Terraform root','Filesystem resource','Access/mount resources','Capacity policy'],(efsTargets??[]).map(t=>[t.item,t.env,t.terraformDir,t.terraformResource,t.supportingTerraformResources.join(', '),'Elastic usage; no reserved GiB'])),'Owner IAM/POSIX/private-client inputs and client/recovery verification remain required.']:[]),
      ...(kafkaComposition?['### Actual private MSK targets','',table(['Item','Environment','Terraform root','Actual cluster','Version','Brokers/AZs'],(kafkaTargets??[]).map(t=>[t.item,t.env,t.terraformDir,t.terraformResource,String(t.actualSpecification.version),'3/3'])),'']:[]),
      ...(vdiComposition?['### Actual Personal desktop targets','',table(['Item','Environment','Directory user','Terraform root','Actual desktop','Directory registration'],(vdiTargets??[]).map(t=>[t.item,t.env,String(t.actualSpecification.directoryUser),t.terraformDir,t.terraformResource,t.directoryResource])),'','Exactly one managed Personal desktop per explicit directory user and environment. Planning seat counts and VM sizes are not desktop identities or prices. Existing directory/bundle/users, supported AZs, authentication, licensing and recovery remain owner prerequisites; no users or guest/source automation are created.','']:fileShareComposition?['### Actual private File Share infrastructure','',table(['Item','Environment','Kind','Terraform root','Actual resource','Actual specification'],(fileShareTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,JSON.stringify(t.actualSpecification)])),'','These are managed FSx Windows filesystems, not guest VMs. The actual declared capacity, throughput and Single-AZ/Multi-AZ mode are recorded above for each environment; planning dimensions and nonproduction percentages do not determine filesystem capacity or price. Multi-AZ is not a backup or recovery acceptance. Required owner AD/secret/access values and explicit share/ACL setup remain unresolved until supplied and executed. Requested RPO/RTO are retained; daily backups/seven-day retention do not prove four-hour recovery objectives.','']:staticComposition?['### Actual static-site infrastructure','',table(['Item','Environment','Kind','Terraform root','Actual resource','Actual specification'],(staticTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,JSON.stringify(t.actualSpecification)])),'','The origin is private, but CloudFront viewers are PUBLIC. Saved internal sensitivity is not a public-release authorization. Content publication remains an independent owner prerequisite; no sample, custom domain, proportional VM price or content delivery acceptance is inferred.','']:messagingComposition?['### Actual private Messaging infrastructure','',table(['Item','Environment','Kind','Terraform root','Actual resource','Actual specification'],(messagingTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,JSON.stringify(t.actualSpecification)])),'','These private selected-engine broker targets are managed infrastructure, not EC2 instances. Actual broker class/version/deployment mode are recorded; synthetic VM dimensions and 25% nonproduction scaling do not establish broker capacity or price. Queue/user setup, dedicated client ingress and verified TLS/connectivity/message delivery remain owner prerequisites.','']:apiComposition?['### Actual API application infrastructure','',table(['Item','Environment','Kind','Terraform root','Actual resource','Supporting resources'],(apiTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,t.supportingTerraformResources.join(', ')])),'','Lambda and REGIONAL REST targets are logical managed services, not EC2 servers. Required owner artifact, route/method, explicit IAM caller authorization and regional logging-role inputs remain unresolved until supplied and reviewed. No authentication, proportional capacity/cost, live connectivity or application success is inferred.','']:batchComposition?['### Actual Batch pipeline infrastructure','',table(['Item','Environment','Kind','Terraform root','Actual resource','Actual specification'],(batchTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,JSON.stringify(t.actualSpecification)])),'','Batch capacity above is read from generated job resources. Logical planning placeholders are not EC2 instances, and nonproduction percentages do not imply job scaling or managed prices. Owner image/command/roles and data/schedule remain required; no job has run or succeeded.','']:eventComposition?['### Event infrastructure targets � processing unresolved','',table(['Item','Environment','Kind','Terraform root','Actual resource'],(eventTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource])),'','These are logical Lambda/RabbitMQ/object-store components, not EC2 VMs. Required owner S3 code variables have no sample/default. Queue, user, secret, trigger mapping, application IAM/TLS and live tests remain unresolved; this is not a connected event pipeline. Managed pricing/capacity and proportional savings are not inferred.','']:webComposition?['### Actual web application deployment targets','',table(['Item','Environment','Kind','Terraform root','Actual resource','Actual specification'],(webTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource,JSON.stringify(t.actualSpecification)])),'','Beanstalk and cache rows are logical managed services, not source VMs. The generic Redis planning placeholder/recommendation below is distinct from the actual Valkey8.0 resource specification above. Explicit unsupported cache capacity/HA/licensing/engine edits are held; no proportional capacity/cost or SLO claim is inferred.','']:managedComposition?['### Managed infrastructure targets','',table(['Item','Environment','Kind','Terraform root','Actual resource'],(managedTargets??[]).map(t=>[t.item,t.env,t.kind,t.terraformDir,t.terraformResource])),'',managedComposition.messagingKind==='kafka'?'The EKS/MSK rows are logical components, not EC2 VMs. EKS retains explicit node limits; Standard MSK has three actual brokers in three app AZs per environment with its selected class/version/storage. Required owner IAM/TLS client CIDR, identity/policies and topics are not established by Pod Identity agent installation or ECR. No VM/25% proportional sizing, prices or application readiness is inferred.':'The EKS and RabbitMQ planning rows are logical components, not EC2 virtual machines. EKS retains its existing 3/6 node limits unless explicitly changed, and MQ retains the selected broker class. Managed control-plane/node, broker, database, storage, transfer and support terms are unpriced here; no VM-based or 25% proportional savings are inferred.','']:['### Servers','',
      table(['Item ID','Workload','Platform','Size','vCPU','RAM (GiB)','Storage (GiB)','Network','Zone','Arrival method'],design.platforms.flatMap(p=>p.compute.map(c=>[c.workload,plan.workloads.find(w=>w.id===c.workload)?.name??c.workload,p.platform,c.size,c.vcpu,c.ramGib,c.disks.reduce((sum,disk)=>sum+disk.gib,0),c.network,c.zone,c.method??decision.items[c.workload]?.method??'Unresolved']))),'']),
      webComposition?'### Database planning recommendations (actual deployment specifications above)':isCommercialNewManagedRds(plan)?'### Database planning request (actual environment availability below)':'### Databases','',
      table(['Database','Platform','Service','Class','Storage (GiB)','Engine version','Availability'],design.platforms.flatMap(p=>p.databases.map(d=>[plan.databases.find(db=>db.id===d.database)?.name??d.database,p.platform,d.service,d.classOrShape,d.storageGib,d.engineVersion,d.ha]))),'',
      ...((twoRdsComposition||rdsEfsComposition||isCommercialNewManagedRds(plan))?['### Actual managed RDS environment availability','',table(['Database ID','Environment','Terraform root','Actual resource','Requested HA','Generated managed availability','Runtime verified'],(managedRdsTargets??[]).map(t=>[t.id,t.env,t.terraformDir,t.terraformResource,t.requestedHa,t.managedAvailability,'No'])),'','Production retains the selected managed HA; the established nonproduction projection uses Single-AZ. RDS Multi-AZ standby is not native PostgreSQL/MySQL group-replication setup or a read replica, and does not prove RPO/RTO, failover, backup/restore or application readiness.','']:[]),
      '## Selected security and data requirements','',
      table(['Setting','Selection'],[['Frameworks',plan.requirements.frameworks.join(', ')||'None selected'],['Sovereignty',plan.requirements.sovereignty],['Default residency',plan.requirements.defaultResidency],['Security baseline',plan.requirements.securityBaseline],['Key management',plan.requirements.keys],['Identity strategy',plan.requirements.identity.adStrategy],['Connectivity',plan.requirements.connection]]),'',
      'These are the plan selections, not evidence of agency approval, ATO, product-list acceptance or authorization to transfer data. Resolve the recorded findings and obtain the applicable workload and receiving-boundary decisions before execution.','',
      '## Application dependencies','',
      table(['From','To','Dependency kind'],plan.edges.map(edge=>[edge.from,edge.to,edge.kind])),'',
      '## Implementation sequence','',
      '1. Resolve the findings below and confirm inventory, dependencies, target sizing, region, data handling and the approved receiving boundary.',
      '2. Prepare remote state and the landing zone using the generated backend and Terraform files. Review the saved Terraform plan before applying it.',
      ...(executionBlockers.length?[
        '3. Resolve the generation blockers listed below and confirm the actual service prerequisites with its owners. The saved choices remain available for review.',
        '4. Executable infrastructure, guest configuration and migration runners are withheld. Regenerate after resolving the blockers; this review package does not provide an executable deployment or authorize replication, cutover or decommission.',
      ]:composition||isCommercialNewLinuxDeployment(plan)?[
        `3. Review and apply every selected application environment after importing the exact Foundation landing_zone output; follow ${composition?'AWS-NEW-LINUX-RDS.md':'AWS-NEW-LINUX-DEPLOYMENT.md'} and each root README.`,
        '4. Configure only the new Linux VM targets using the exact environment-scoped guest selectors and independently verified host keys. Managed RDS has no guest host; establish its private TLS/application identity/schema prerequisites separately where included.',
        '5. Validate the new service, monitoring, data and recovery with its owners before production use. No source replication, cutover, source restart or decommission runs. Review resource/state/data recovery changes independently.',
      ]:isSourceFreeInfrastructure(plan)?[
        twoRdsComposition||rdsEfsComposition||fileShareComposition||staticComposition||messagingComposition||batchComposition||apiComposition||eventComposition||webComposition||managedComposition||isCommercialNewManagedRds(plan)||isCommercialNewWindowsDeployment(plan)?`3. Review and apply every selected application environment after importing the exact Foundation landing_zone output; follow ${infrastructureGuideFile(plan)} and each root README.`:'3. Review and apply the production application Terraform after importing the exact Foundation landing_zone output; follow GOV-GREENFIELD-INFRASTRUCTURE.md and the application root README.',
        twoRdsComposition?'4. Read AWS-NEW-INDEPENDENT-DATABASES.md. Complete independent database TLS, least-privilege application identity/schema and recovery prerequisites. No cross-database binding, source or guest runtime is generated.':rdsEfsComposition?'4. Read AWS-NEW-DATABASE-AND-EFS.md. Complete independent database application identity/TLS and EFS IAM/POSIX/client/recovery prerequisites. No EFS mount on RDS, data binding, source or guest execution is generated.':fileShareComposition?'4. Complete owner AD/secret/network preflight, then run the reviewed environment SETUP-SHARE.ps1 with explicit runtime share/principal inputs. Requested RPO/RTO and real join/SMB/recovery acceptance remain unverified.':messagingComposition?'4. Follow AWS-NEW-MESSAGING.md and provide the protected broker administrator input. Configure actual queue/vhost/application identities, TLS and recovery separately; no message delivery, guest or source migration is generated.':batchComposition?'4. Supply the owner immutable image, executable, explicit non-secret arguments, trusted task roles and workflow timeout. Follow AWS-NEW-BATCH-PIPELINE.md: Standard .sync is bound to the actual job/queue, but no schedule, dataset or job/data acceptance is fabricated.':apiComposition?'4. Supply the owner immutable Lambda artifact and explicit route/method/IAM caller/logging-role inputs. Verify the regional logging prerequisite immediately before plan/apply; no sample code, inferred authentication or source migration is supplied.':eventComposition&&eventInfrastructureBindingSelected(plan)?'4. Supply the required owner ZIP artifact and protected broker administrator input. Bootstrap the empty protected consumer-secret container, apply each environment, then use the included staged setup helpers with actual outputs. Mapping is created disabled only by a separate owner SDK action; no processing readiness or message execution is claimed.':eventComposition?'4. Supply the required existing versioned S3 Lambda package and protected MQ administrator input. Follow AWS-NEW-EVENT-INFRASTRUCTURE.md: no event-source binding, queue/user/secret or working event-processing claim is supplied.':webComposition?'4. Supply the required existing owner S3 bundle/version, certificate/FQDN and protected cache inputs. Apply actual Beanstalk/RDS/Valkey resources and private bootstrap endpoints; no sample payload, guest configuration or source migration is included.':managedComposition?.messagingKind==='kafka'?'4. This creates EKS/MSK/RDS infrastructure only. Review private EKS administration, immutable application image/manifests, workload IAM client identity/topics/TLS and database prerequisites; no producer or application acceptance is implied.':managedComposition?'4. This creates EKS, an empty managed RDS database and RabbitMQ infrastructure. Follow the private Kubernetes access, owner image/application, protected MQ administrator variable and private RDS TLS prerequisites. No guest/source runner or application deployment is generated.':isCommercialNewManagedRds(plan)?'4. This creates an empty RDS database service, with managed master credentials. Follow the included private TLS connectivity, least-privilege application identity, schema and recovery prerequisites; no source migration or guest configuration is generated.':isCommercialNewWindowsDeployment(plan)?'4. This creates stock license-included Windows Server 2022 infrastructure only. No guest Ansible, WinRM bootstrap, AD join, image build or password/login path is provided. Verify actual SSM readiness and approved guest access independently.':'4. This profile provisions existing-image infrastructure only. No migration runner, source freeze, guest Ansible, cloud-init user, SSH trust or application deployment is generated. Validate approved existing guest/controller access and baseline prerequisites independently.',
        '5. Obtain actual application/data/monitoring/recovery acceptance before production use. Rollback requires a separately reviewed Terraform change plan for new resources and retained data; no existing source is restarted or decommissioned.',
      ]:[
        '3. Build application infrastructure and configure hosts with the included application Terraform and Ansible files.',
        '4. Follow the generated execution kit for replication and isolated testing. Check application dependencies, access, integrity, recovery and owner acceptance before cutover.',
        '5. Execute one approved wave at a time. Preserve rollback checkpoints; reconcile failures before retrying.',
        '6. Validate application behavior and data after cutover. Retain source recovery and required records until the approved decommission step.',
      ]),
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
 const twoRdsComposition=commercialNewTwoRdsParts(plan),rdsEfsComposition=commercialNewRdsEfsParts(plan);const efsComposition=commercialNewEfsParts(plan),kafkaComposition=commercialNewKafkaParts(plan),vdiComposition=commercialVdiPersonalParts(plan),fileShareComposition=commercialDefaultFileShareParts(plan),staticComposition=commercialDefaultStaticParts(plan),messagingComposition=commercialDefaultMessagingParts(plan);const batchComposition=commercialDefaultBatchParts(plan),apiComposition=commercialDefaultApiParts(plan),eventComposition=commercialNewEventInfrastructure(plan),composition=commercialNewLinuxRdsComposition(plan),managedComposition=commercialNewManagedContainerComposition(plan),webComposition=commercialDefaultWebAppParts(plan);
  const lines = [
    `# ${plan.name}: migration project`,
    '',
    'Review generation findings, target configuration and the saved deployment plan before applying any files. Generation does not execute deployment or migration. Supply credentials through the generated sensitive variables, approved environment, Ansible Vault or the platform secret store; protect exported configuration and state.',
    '',
    '## Parts',
    '',
    ...parts.map((p) => {
      const info = PROJECT_PARTS.find((x) => x.id === p.part);
      const note=isSourceFreeInfrastructure(plan)&&p.part==='ansible'?(twoRdsComposition?'Independent managed-database client identities/TLS/schema/recovery prerequisites; no guest or source automation.':rdsEfsComposition?'Independent Database/EFS owner connectivity, identities and recovery prerequisites only; no guest/source.':vdiComposition?'Personal desktop owner directory/bundle/user/login prerequisites; no guest/source hosts.':fileShareComposition?'FSx Windows owner AD/access and explicit share/ACL/recovery procedures; no guest hosts.':staticComposition?'Private-origin/public-viewer infrastructure and independent public-content publication prerequisites only; no guest/source.':messagingComposition?'Private messaging prerequisites only; no guest/source/message runtime.':batchComposition?'Fargate Batch/Standard workflow/object-store/RDS prerequisites only; no guest hosts or job execution.':apiComposition?'Lambda/REST/RDS owner artifact/authorization/logging prerequisites; no guest hosts.':eventComposition?'Lambda/RabbitMQ/S3 prerequisites only; event binding and processing readiness unresolved, no guest hosts.':webComposition?'Managed web application artifact/TLS/RDS/Valkey prerequisites only; no guest hosts.':managedComposition?(managedComposition.messagingKind==='kafka'?'Managed EKS/MSK/RDS prerequisites only; no guest hosts or inferred topic/client identity.':'Managed EKS/RDS/RabbitMQ prerequisites only; no guest hosts.'):isCommercialNewManagedRds(plan)?'Managed RDS creation/connectivity/recovery prerequisites only; no guest hosts.':'Existing-image guest prerequisites only; no executable guest configuration.'):isSourceFreeDeployment(plan)&&p.part==='execution'?'Infrastructure manifest and procedures only; no migration/wave runner.':isSourceFreeInfrastructure(plan)&&p.part==='pipeline'?'Terraform state/bootstrap and infrastructure CI only; no Packer/image build or guest baseline.':isSourceFreeDeployment(plan)&&p.part==='collectors'?'Source collection not applicable; explicit scope note only, no source/coupling scripts.':info?.note??'';
      return `- **${info?.label ?? p.part}** (\`${info?.folder ?? ''}\`): ${note} ${p.paths.length} file${p.paths.length === 1 ? '' : 's'}.`;
    }),
    '',
    '## Order of operations',
    '',
    ...(parts.some(p=>p.part==='reports')?['Start with [the migration project plan](reports/migration-project-plan.md) for workload decisions, waves, findings and links to included procedures and code.','']:[]),
    '1. `backend-bootstrap/<platform>/` once, where the stacks keep remote state.',
    '2. `terraform/<platform>/`: the landing zones (wave 0).',
    ...(twoRdsComposition?['3. Apply the shared Foundation once, then each selected combined database environment root with exact landing_zone input.','4. Follow AWS-NEW-INDEPENDENT-DATABASES.md. Database owners, clients, schemas/data and recovery remain independent; no cross-database or source/guest action is supplied.']:rdsEfsComposition?['3. Apply the shared Foundation once, then each selected combined application environment root with exact landing_zone input.','4. Follow AWS-NEW-DATABASE-AND-EFS.md. The Database and EFS services remain independent; no inferred client mount, database data binding or source/guest runner.']:vdiComposition?['3. Review existing directory registration/state ownership; apply Foundation, then each selected Personal root with exact landing_zone and required existing directory/bundle variables.','4. Follow AWS-NEW-WORKSPACES-PERSONAL.md. Review every per-user desktop; no user provisioning, login or recovery acceptance is performed.']:fileShareComposition?['3. Apply Foundation, then each private FSx Windows environment using exact landing_zone and8required owner AD/secret/private-access inputs.','4. Follow AWS-NEW-FILE-SHARE.md and environment SETUP-SHARE.ps1. No share/ACL/client/recovery readiness is inferred.']:staticComposition?['3. Apply Foundation, then each selected static origin/distribution environment using the exact landing_zone input.','4. Read AWS-NEW-STATIC-SITE.md. Independently authorize PUBLIC content, review the explicit manifest and printed owner-run commands; no upload is executed by generation.']:messagingComposition?['3. Apply Foundation, then every selected private messaging root using exact landing_zone and protected administrator inputs.','4. Follow AWS-NEW-MESSAGING.md and actual broker metadata; queue/user configuration and live delivery/recovery acceptance remain owner prerequisites.']:batchComposition?['3. Apply Foundation, then every selected Batch/Standard workflow/object-store/RDS root using exact landing_zone and required owner image/job inputs.','4. Read AWS-NEW-BATCH-PIPELINE.md. No automatic scheduling, job/workflow execution or application/data acceptance is performed.']:apiComposition?['3. Apply Foundation, verify the regional logging prerequisite, then each Lambda/REST/RDS environment with exact landing_zone and required owner artifact/route/IAM inputs.','4. Follow AWS-NEW-API-APPLICATION.md and API-GATEWAY-LOGGING-PREREQUISITE.md; no source or guest runner is provided.']:eventComposition&&eventInfrastructureBindingSelected(plan)?['3. Apply Foundation, create/inspect the empty protected consumer-secret container, then each selected environment root using its real ARN and required owner inputs.','4. Follow AWS-EVENT-RABBIT-LAMBDA-BINDING.md and the per-environment event-binding helpers. Setup/reconciliation, disabled mapping creation and enable are separate owner actions; no live processing is performed by generation.']:eventComposition?['3. Apply Foundation, then every selected Lambda/RabbitMQ/object-store environment with its exact landing_zone and required owner S3 artifact inputs.','4. Follow AWS-NEW-EVENT-INFRASTRUCTURE.md. Event processing remains unresolved until actual queue/user/secret/trigger and application acceptance are completed.']:webComposition?['3. Apply Foundation, then every selected Beanstalk/RDS/Valkey environment using its exact landing_zone input and required owner artifact/TLS/secret variables.','4. Follow AWS-NEW-WEB-APPLICATION.md and the actual resource-kind deployment manifest. No source or guest runner is provided.']:managedComposition?[managedComposition.messagingKind==='kafka'?'3. Apply Foundation, then each EKS/MSK/RDS environment with exact landing_zone and required owner IAM client CIDR.':'3. Apply Foundation, then each selected EKS/RDS/RabbitMQ application environment using its exact landing_zone input.','4. Follow the managed container infrastructure guide and actual resource-kind deployment manifest. No source or guest migration runs.']:composition?['3. Apply Foundation, then each selected VM/database application environment using its exact landing_zone input.','4. Follow AWS-NEW-LINUX-RDS.md. Configure only the Linux VM hosts; managed RDS has creation/TLS/recovery prerequisites, no guest/source migration runner.']:isCommercialNewLinuxDeployment(plan)?['3. `apps/aws/<environment>/`: apply each selected environment after Foundation, then refresh its target inventory.','4. Follow [new Linux deployment and guest prerequisites](AWS-NEW-LINUX-DEPLOYMENT.md). Use the environment-scoped Ansible site; migration/execute contains deployment evidence, not migration commands.']:isSourceFreeInfrastructure(plan)?[isCommercialNewManagedRds(plan)?'3. `apps/aws/<environment>/`: review and apply each selected environment using its exact Foundation landing_zone inputs.':isCommercialNewWindowsDeployment(plan)?'3. `apps/aws/<environment>/`: review and apply each selected Windows infrastructure root after Foundation.':'3. `apps/aws/prod/`: review and apply the new-service infrastructure using the exact Foundation landing_zone inputs.',isCommercialNewManagedRds(plan)?`4. Read [the managed RDS creation, private TLS connectivity and recovery prerequisites](${infrastructureGuideFile(plan)}). \`migration/execute/\` retains source-free deployment evidence; \`ansible/\` contains prerequisites only.`:'4. Read the infrastructure scope guide linked above. migration/execute retains deployment evidence; ansible contains prerequisites only.']:['3. `apps/…`: the application stacks, then `ansible/`.','4. `migration/execute/`: replicate, test, cut over, validate and decommission, wave by wave (see `migration/waves.csv`).']),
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






