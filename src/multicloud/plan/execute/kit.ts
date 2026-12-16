import{assertAzureLinuxGuestIdentityAllowed}from'../azure-linux-guest-identity.ts';
import{commercialNewTwoRdsParts}from'../aws-new-two-rds.ts';
import{eventInfrastructureBindingSelected}from'../aws-new-event-infrastructure.ts';
import{commercialNewRdsEfsParts}from'../aws-new-rds-efs.ts';
import{commercialNewEfsParts,type NewEfsTarget}from'../aws-new-efs.ts';
import{commercialNewKafkaParts,type NewKafkaTarget}from'../aws-new-kafka.ts';
import{commercialVdiPersonalParts,type VdiPersonalTarget}from'../aws-vdi-personal.ts';
import{commercialDefaultFileShareParts,type DefaultFileShareTarget}from'../aws-default-file-share.ts';
import{DEFAULT_FILE_SHARE_GUIDE}from'../aws-default-file-share-procedure.ts';
import{commercialDefaultStaticParts,type DefaultStaticTarget}from'../aws-default-static-site.ts';
import{STATIC_SITE_GUIDE}from'../aws-static-site-procedure.ts';
import{type DefaultMessagingTarget}from'../aws-default-messaging.ts';
import{DEFAULT_MESSAGING_GUIDE}from'../aws-default-messaging-procedure.ts';
import{assertNewDefaultTemplateReleaseAllowed}from'../new-default-template-policy.ts';
import{commercialDefaultMessagingParts}from'../aws-default-messaging.ts';
import{commercialDefaultBatchParts,type DefaultBatchTarget}from'../aws-default-batch.ts';
import{BATCH_PIPELINE_GUIDE}from'../aws-batch-pipeline-procedure.ts';
import{commercialDefaultApiParts}from'../aws-default-api.ts';
import{defaultApiGuide}from'../aws-default-api-procedure.ts';
import type{DefaultApiTarget}from'../aws-default-api-environments.ts';
import{apiLoggingPreflight,API_LOGGING_PREREQUISITE_GUIDE}from'../../../cloud/aws-new-api-logging-prerequisite.ts';
import{commercialNewEventInfrastructure,NEW_EVENT_INFRASTRUCTURE_GUIDE,type EventInfrastructureTarget}from'../aws-new-event-infrastructure.ts';
import{commercialDefaultWebAppParts}from'../aws-default-webapp.ts';
import{defaultWebAppGuide}from'../aws-default-webapp-procedure.ts';
import type{DefaultWebAppTarget}from'../aws-default-webapp-environments.ts';
import{commercialNewManagedContainerComposition,type NewManagedContainerTarget}from'../aws-new-managed-container-composition.ts';
import{NEW_MANAGED_CONTAINER_GUIDE}from'../aws-managed-container-procedure.ts';
import{commercialNewLinuxRdsComposition,newLinuxRdsGuide}from'../aws-new-linux-rds-composition.ts';
import{assertNewManagedRdsCreationAllowed}from'../new-managed-rds-policy.ts';
import{isCommercialNewWindowsDeployment,newWindowsCreationFindings,AWS_NEW_WINDOWS_GUIDE,type AwsNewWindowsTarget}from'../aws-new-windows-deployment.ts';
import{ident}from'../../../terraform/blueprints/migration/common.ts';
import {govWinrmDependencies} from './gov-winrm-dependencies.ts';
import {govWindowsTransport} from '../aws-gov-windows.ts';
import{isSourceFreeInfrastructure,infrastructureGuide,infrastructureGuideFile,isCommercialNewManagedRds,newPostgresEnvironments,newManagedRdsEngine,type ManagedRdsEnvironmentTarget}from'../new-service-infrastructure.ts';
import {govWinrmRuntime} from './gov-winrm-runtime.ts';
/**
 * `executionKit`: a decided, designed and waved plan becomes the execution
 * kit, `migration/execute/` (addendum A.6.2).
 *
 *   1. every workload and database gets its path (`paths.ts`);
 *   2. the manifest lists the items with a path (`manifest.ts`);
 *   3. the items are grouped by the generator registered for their path
 *      (`registry.ts`); a path with no generator goes to the pending script;
 *   4. each generator writes its files; the kit adds the libraries, the
 *      schema, the manifest, `controller-check.sh` and the README.
 *
 * File keys are relative to `migration/execute/` (`EXECUTE_DIR`); WP-9's
 * `generateProject` puts them there. The files are sorted and carry no
 * footprint, so the same plan gives the same kit byte for byte.
 */

import { error, info, warning, type Finding } from '../../../core/findings.ts';
import {assertDependencyExportAllowed} from '../dependencies.ts';
import { defaultExecution } from '../options.ts';
import type { ItemId, Plan, PlanDecision, TargetDesign, Tracker, WavePlan } from '../types.ts';
import { contractViolations, EXECUTE_DIR, type ExecPath } from './contract.ts';
import { BASE_NEEDS, PWSH_NEED, renderControllerCheck, renderReadme, type ReadmePath } from './controller.ts';
import { renderLibPs } from './lib-ps.ts';
import { renderLibSh } from './lib-sh.ts';
import { buildManifest, renderItemsJson, renderItemsTsv, renderWavesJson, type Manifest, type ManifestItem, type ManifestTarget } from './manifest.ts';
import { resolvePlanPaths, type PathResolution } from './paths.ts';
import { PATH_OWNERS, PATH_REGISTRY, pendingGenerator, type PathContext, type PathGenerator, type PathRegistry, type ToolNeed } from './registry.ts';
import { renderStatusSchema } from './schema.ts';
import { waveKit } from './waves/index.ts';
import { renderSourceAdapters } from '../sources/adapters.ts';
import{isCommercialNewLinuxDeployment,AWS_NEW_LINUX_GUIDE,type AwsNewLinuxTarget}from'../aws-new-linux-deployment.ts';
import { assertWizardHandoffExportAllowed } from '../intake/wizard-handoff-policy.ts';
import { INVENTORY_HOST_RESOLVER } from './inventory-host-resolver.ts';

export interface ExecutionKitOptions {
  /** Exact project-relative compute roots keyed by immutable item ID. Standalone kits retain terraform/<platform>. */
  readonly terraformDirs?: Readonly<Record<ItemId, string>>;
  /** Combined AWS projects require a root for every actual AWS compute target. */
  readonly requireTerraformDirs?: boolean;
  readonly infrastructureRoots?:readonly{readonly platform:string;readonly env:string;readonly dir:string}[];
  readonly newManagedRdsTargets?:readonly ManagedRdsEnvironmentTarget[];
  readonly newWindowsTargets?:readonly AwsNewWindowsTarget[];
 readonly newLinuxTargets?:readonly AwsNewLinuxTarget[];
 readonly newLinuxRdsTargets?:readonly AwsNewLinuxTarget[];
  /** The generators to use; default `PATH_REGISTRY`. */
  readonly newFileShareTargets?:readonly DefaultFileShareTarget[];
  readonly newStaticTargets?:readonly DefaultStaticTarget[];
  readonly newVdiPersonalTargets?:readonly VdiPersonalTarget[];
  readonly newEfsTargets?:readonly NewEfsTarget[];
  readonly newKafkaTargets?:readonly NewKafkaTarget[];
  readonly newMessagingTargets?:readonly DefaultMessagingTarget[];
  readonly newDefaultBatchTargets?:readonly DefaultBatchTarget[];
  readonly newDefaultApiTargets?:readonly DefaultApiTarget[];
  readonly newEventTargets?:readonly EventInfrastructureTarget[];
  readonly newDefaultWebAppTargets?:readonly DefaultWebAppTarget[];
 readonly newManagedContainerTargets?:readonly NewManagedContainerTarget[];
  readonly registry?: PathRegistry;
  /** Check every generated script against the contract and report violations as errors (default true). */
  readonly checkContract?: boolean;
}

export interface ExecutionKit {
  /** Relative to `migration/execute/`. */
  readonly files: Readonly<Record<string, string>>;
  readonly findings: readonly Finding[];
  readonly manifest: Manifest;
  /** Every workload's and database's resolution, retained items included. */
  readonly resolutions: ReadonlyMap<ItemId, PathResolution<ExecPath>>;
  readonly needs: readonly ToolNeed[];
}

export { EXECUTE_DIR };

const HOOKS_README = `# Wave hooks

Put executables in \`hooks/<wave>/pre-cutover.d/\` or \`hooks/<wave>/post-cutover.d/\` (for example \`hooks/3/pre-cutover.d/10-drain-batch\`). The wave's \`cutover.sh\` runs them in name order before the freeze and after the post-configuration; a hook that exits non-zero stops the wave for its items. Hooks get \`ATK_RUN_ID\`, \`ATK_WAVE\` and \`ATK_DRY_RUN\` in the environment and must honour a dry run themselves.
`;

/** Aggregates the per-item path warnings into one finding per path and code. */
function aggregate(findings: readonly Finding[]): Finding[] {
  const per = new Map<string, { f: Finding; items: Set<string> }>();
  const out: Finding[] = [];
  for (const f of findings) {
    if (f.code === 'exec.path.no-fallback' || f.code === 'exec.path.tool-retired' || f.code === 'exec.path.tool-renamed' || f.code.startsWith('exec.hcx.')) {
      const key = `${f.code}|${f.message}`;
      const had = per.get(key);
      if (had) { if (f.path) had.items.add(f.path); } else per.set(key, { f, items: new Set(f.path ? [f.path] : []) });
    } else {
      out.push(f);
    }
  }
  for (const { f, items } of per.values()) {
    const { path: _p, ...rest } = f;
    out.push({ ...rest, message: items.size > 1 ? `${f.message} (${items.size} items)` : f.message, ...(items.size === 1 ? { path: [...items][0]! } : {}) });
  }
  return out;
}

export function executionKit(
  plan: Plan,
  decision: PlanDecision,
  design: TargetDesign,
  waves: WavePlan,
  tracker?: Tracker,
  options: ExecutionKitOptions = {},
): ExecutionKit {
  assertAzureLinuxGuestIdentityAllowed(plan,decision,design);
  assertDependencyExportAllowed(plan);
  assertNewDefaultTemplateReleaseAllowed(plan);
  assertNewManagedRdsCreationAllowed(plan);
  assertWizardHandoffExportAllowed(plan,design);
 const windowsErrors=newWindowsCreationFindings(plan,design);if(windowsErrors.length)throw Error(windowsErrors.map(f=>f.message).join(' '));
  if (plan.mode === 'database' && plan.workloads.length > 0) {
    throw new Error('This database-only plan includes server rows. Use a plan scoped to the databases before generating execution scripts.');
  }
  const registry = options.registry ?? PATH_REGISTRY;
  const findings: Finding[] = [];
  if (tracker && tracker.planId !== plan.id) {
    findings.push(warning('exec.kit.tracker-other-plan', 'The tracker belongs to another plan, so its states are not written into the manifest.'));
    tracker = undefined;
  }

  // 1. paths
  const resolved = resolvePlanPaths(plan, decision);
  const all: PathResolution<ExecPath>[] = [...resolved.workloads, ...resolved.databases];
  const resolutions = new Map<ItemId, PathResolution<ExecPath>>(all.map((r) => [r.item, r]));
  findings.push(...aggregate(all.flatMap((r) => r.findings)));

  // 2. manifest (scripts are filled in once the generators are known)
  const base = buildManifest(plan, decision, design, waves, all, tracker);

  if(commercialDefaultFileShareParts(plan)){
    const targets=options.newFileShareTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('New File Share requires full Reports with actual selected-environment FSx filesystem targets.');if(base.items.length!==1||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('File Share tracking scope is incomplete.');
    const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-fsx-windows' as const}};})};
    const scope={kind:'archtoolkit.aws-new-default-file-share',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,ownerAdSecretAndAccessInputsRequired:true,adJoinVerified:false,sharesConfigured:false,clientAccessVerified:false,recoveryObjectivesVerified:false,executionPerformed:false,targets};
    findings.push(info('exec.new-file-share.owner-setup-required','New private FSx Windows filesystem code plus explicit owner directory/private-access/share/ACL procedures. AD join, actual client access and requested recovery objectives have not been verified.'));
    return{files:{'README.md':DEFAULT_FILE_SHARE_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }
  if(commercialDefaultStaticParts(plan)){const targets=options.newStaticTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('Static site requires full Reports with actual selected-environment origin/distribution targets.');if(base.items.length!==1||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Static tracking scope is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod'&&t.kind==='static-distribution')??targets.find(t=>t.item===i.id&&t.kind==='static-distribution')!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-cloudfront' as const}};})};const scope={kind:'archtoolkit.aws-new-static-site',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,publicViewerAccess:true,contentPublicationAuthorized:false,contentPublished:false,applicationReadinessVerified:false,executionPerformed:false,targets};return{files:{'README.md':STATIC_SITE_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialVdiPersonalParts(plan)){const targets=options.newVdiPersonalTargets??[];if(!targets.length||!options.infrastructureRoots?.length||base.items.length!==1)throw Error('Personal requires full Reports with exact actual environment/per-user resources.');const tracking=base.items[0]!;const manifest={...base,waves:[],items:targets.map(t=>({...tracking,id:t.item+':'+t.env,name:t.actualSpecification.directoryUser+' ('+t.env+')',wave:null,path:'deploy' as const,method:'deploy' as const,script:undefined,resource:tracking.resource+'_'+t.env+'_'+t.terraformResource.split('.').at(-1),source:{platform:'other' as const,description:'Not applicable: explicitly new Personal desktop; existing directory user is an owner prerequisite'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-workspaces' as const}}))};const scope={kind:'archtoolkit.aws-new-workspaces-personal',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,usersCreated:false,loginVerified:false,recoveryVerified:false,executionPerformed:false,targets};return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialNewTwoRdsParts(plan)){const parts=commercialNewTwoRdsParts(plan)!,targets=options.newManagedRdsTargets??[],roots=options.infrastructureRoots??[];if(base.items.length!==parts.services.length||roots.length!==parts.environments.length||targets.length!==parts.environments.length*parts.services.length||new Set(targets.map(t=>t.id)).size!==parts.services.length||base.items.some(i=>!targets.some(t=>t.id===i.id)))throw Error('Independent database apps require all owned tracking items and all actual selected-environment resources.');for(const root of roots)if(targets.filter(t=>t.env===root.env&&t.terraformDir===root.dir).length!==parts.services.length)throw Error('Independent database environment target ownership is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.id===i.id&&t.env==='prod')??targets.find(t=>t.id===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'New independent managed database, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,service:'aws-rds' as const}};})};const scope={kind:'archtoolkit.aws-new-independent-databases',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,executionPerformed:false,applicationDeploymentVerified:false,clientAccessVerified:false,dataBindingConfigured:false,terraformRoots:roots.map(r=>r.dir),databases:targets};return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialNewRdsEfsParts(plan)){const expectedEnvs=commercialNewRdsEfsParts(plan)!.environments.length;const db=options.newManagedRdsTargets??[],efs=options.newEfsTargets??[],roots=options.infrastructureRoots??[];if(base.items.length!==2||roots.length!==expectedEnvs||db.length!==expectedEnvs||efs.length!==expectedEnvs)throw Error('Two-app Database/EFS requires two exact tracking items and four actual selected-environment targets.');const ids=new Set([...db.map(t=>t.id),...efs.map(t=>t.item)]);if(ids.size!==2||base.items.some(i=>!ids.has(i.id)))throw Error('Two-app manifest ownership is incomplete.');const manifest={...base,items:base.items.map(i=>{const d=db.find(t=>t.id===i.id&&t.env==='prod')??db.find(t=>t.id===i.id),f=efs.find(t=>t.item===i.id&&t.env==='prod')??efs.find(t=>t.item===i.id);if(!!d===!!f)throw Error('Ambiguous mixed-service target ownership.');return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'New independent managed service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:(d??f)!.terraformDir,terraformResource:(d??f)!.terraformResource,...(d?{service:'aws-rds' as const}:{deploymentService:'aws-efs' as const})}};})};const scope={kind:'archtoolkit.aws-new-database-and-efs',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,executionPerformed:false,applicationDeploymentVerified:false,clientAccessVerified:false,dataBindingConfigured:false,terraformRoots:roots.map(r=>r.dir),databases:db,filesystems:efs};return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialNewEfsParts(plan)){const targets=options.newEfsTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('New EFS requires full Reports with actual selected-environment filesystem/access-point/mount targets.');if(base.items.length!==1||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('EFS tracking scope is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-efs' as const}};})};const scope={kind:'archtoolkit.aws-new-private-efs',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,capacityReserved:false,clientsConfigured:false,roleExclusivityVerified:false,clientAccessVerified:false,applicationDeploymentVerified:false,executionPerformed:false,targets,environmentPolicy:'One private Regional EFS filesystem/application access point per selected environment with actual app-AZ mount targets. Elastic capacity is not reserved GiB; client and recovery acceptance remain owner prerequisites.'};findings.push(info('exec.new-efs.infrastructure-only','Private EFS infrastructure only; explicit IAM/POSIX clients, mounts and recovery remain owner prerequisites.'));return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialNewKafkaParts(plan)){const targets=options.newKafkaTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('New Kafka requires full Reports with actual selected-environment broker targets.');if(base.items.length!==1||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Kafka tracking scope is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-msk' as const}};})};const scope={kind:'archtoolkit.aws-new-private-kafka',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,topicsCreated:false,clientsConfigured:false,messageDeliveryVerified:false,applicationDeploymentVerified:false,executionPerformed:false,targets,environmentPolicy:'One private IAM-only Standard MSK cluster with exactly three brokers/actual app AZs per selected environment. Topics/clients and live readiness are not configured or verified.'};findings.push(info('exec.new-kafka.infrastructure-only','Private MSK infrastructure only; owner IAM clients/topics/private connectivity and delivery/recovery acceptance remain prerequisites.'));return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  if(commercialDefaultMessagingParts(plan)){const targets=options.newMessagingTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('New Messaging requires full Reports with actual selected-environment broker targets.');if(base.items.length!==1||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Messaging tracking scope is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService:'aws-mq' as const}};})};const scope={kind:'archtoolkit.aws-new-default-messaging',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,queuesCreated:false,applicationUsersCreated:false,messageDeliveryVerified:false,applicationDeploymentVerified:false,executionPerformed:false,targets,environmentPolicy:'One private '+(commercialDefaultMessagingParts(plan)!.messaging.settings.engine||'RabbitMQ')+' broker per selected environment. Actual engine/version/class/mode are recorded; synthetic VM dimensions and nonproduction percentages do not determine broker capacity or price.'};findings.push(info('exec.new-messaging.infrastructure-only','Private broker infrastructure only; owner queue/vhost/user/secret/TLS and delivery/recovery acceptance remain prerequisites.'));return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  const batchApp=commercialDefaultBatchParts(plan);if(batchApp){const targets=options.newDefaultBatchTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('Batch pipeline requires full Reports with actual job/workflow/object-store/database environment targets.');if(base.items.length!==plan.workloads.length+plan.databases.length||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Batch pipeline tracking scope is incomplete.');const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;const deploymentService:ManifestTarget['deploymentService']=t.kind==='batch-job-definition'?'aws-batch':t.kind==='batch-workflow'?'aws-stepfunctions':t.kind==='object-store'?'aws-s3':undefined;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,...(t.kind==='database'?{service:'aws-rds' as const}:{deploymentService})}};})};const scope={kind:'archtoolkit.aws-new-batch-pipeline',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,applicationPayloadIncluded:false,ownerImmutableImageAndJobInputsRequired:true,workflowBatchBindingConfigured:true,workflowType:'STANDARD',scheduleConfigured:false,jobExecutionVerified:false,applicationDeploymentVerified:false,executionPerformed:false,targets,readinessUnresolved:['Owner digest image/executable/arguments and same-account trusted task roles','Explicit non-secret parameters contract and owner scheduling/invocation decision','Application data/schema/S3/KMS/secret/SQL permissions and private TLS connectivity','Actual job execution, idempotency, outputs and recovery acceptance'],environmentPolicy:'RDS follows selected environment sizing. Actual Batch job CPU/memory and maximum concurrency are recorded from generated resources; synthetic VM placeholders and nonproduction percentages do not determine job capacity or managed prices.'};return{files:{'README.md':BATCH_PIPELINE_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};}
  const apiApp=commercialDefaultApiParts(plan);if(apiApp){
    const targets=options.newDefaultApiTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('Default API requires full Reports with verified paired Lambda/REST/RDS environment targets.');
    if(base.items.length!==plan.workloads.length+plan.databases.length||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Default API tracking scope is incomplete.');
    const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,...(t.kind==='rds-database'?{service:'aws-rds' as const}:{deploymentService:t.kind==='rest-api'?'aws-api-gateway' as const:'aws-lambda' as const})}};})};
    const scope={kind:'archtoolkit.aws-new-default-api',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,applicationPayloadIncluded:false,sampleApplication:false,ownerVersionedS3ArtifactRequired:true,authorizationInferred:false,ownerRouteMethodIamRolesRequired:true,regionalLoggingPrerequisite:true,regionalAccountMutated:false,applicationDeploymentVerified:false,executionPerformed:false,targets};
    return{files:{'README.md':defaultApiGuide(plan),'API-GATEWAY-LOGGING-PREREQUISITE.md':API_LOGGING_PREREQUISITE_GUIDE,'check-api-logging.py':apiLoggingPreflight(),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }
  const eventApp=commercialNewEventInfrastructure(plan);if(eventApp){
    const targets=options.newEventTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('New event infrastructure requires full Reports with verified Lambda, RabbitMQ and object-store environment targets.');
    if(base.items.length!==plan.workloads.length||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Event infrastructure tracking scope is incomplete.');
    const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;const deploymentService:NonNullable<ManifestTarget['deploymentService']>=t.kind==='lambda-function'?'aws-lambda':t.kind==='mq-broker'?'aws-mq':'aws-s3';return{...i,path:'deploy' as const,method:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,deploymentService}};})};
    const scope={kind:'archtoolkit.aws-new-event-infrastructure',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,applicationPayloadIncluded:false,ownerVersionedS3ArtifactRequired:true,...(eventInfrastructureBindingSelected(plan)?{stagedBindingCodeExported:true,eventSourceMappingCreated:false,eventSourceMappingEnabled:false,runtimeConfigurationRequiresAppliedOutputs:true}:{}),eventProcessingReady:false,applicationDeploymentVerified:false,executionPerformed:false,readinessUnresolved:['MQ queue/vhost and least-privilege application user','Secrets Manager authentication reference and TLS/network prerequisites',eventInfrastructureBindingSelected(plan)?'Selected RabbitMQ queue to Lambda: staged mapping has not been created or enabled; separate owner actions remain required':'Explicit Lambda/MQ event-source mapping or other reviewed trigger direction','Application payload/runtime compatibility and live message/recovery acceptance'],targets,environmentPolicy:'Selected environments get distinct actual Lambda/MQ/S3 resources. Runtime limits and broker class retain explicit settings or existing defaults, with no VM proportional capacity/cost inference.'};
    return{files:{'README.md':NEW_EVENT_INFRASTRUCTURE_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }
  const webApp=commercialDefaultWebAppParts(plan);if(webApp){
    const targets=options.newDefaultWebAppTargets??[];if(!targets.length||!options.infrastructureRoots?.length)throw Error('Default web application requires the full Reports project with actual artifact/database/cache environment targets.');
    if(base.items.length!==plan.workloads.length+plan.databases.length||base.items.some(i=>!targets.some(t=>t.item===i.id)))throw Error('Default web application tracking scope is incomplete.');
    const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id)!;const service:ManifestTarget['service']=t.kind==='beanstalk-environment'?undefined:t.kind==='valkey-cache'?'aws-elasticache':'aws-rds',deploymentService:ManifestTarget['deploymentService']=t.kind==='beanstalk-environment'?'aws-elastic-beanstalk':undefined;return{...i,path:'deploy' as const,script:undefined,source:{platform:'other' as const,description:'Not applicable: new service, no discovered source'},target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,terraformDir:t.terraformDir,terraformResource:t.terraformResource,...(service?{service}:{}),...(deploymentService?{deploymentService}:{})}};})};
    const scope={kind:'archtoolkit.aws-new-default-webapp',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,applicationPayloadIncluded:false,sampleApplication:false,ownerS3ArtifactRequired:true,applicationDeploymentVerified:false,executionPerformed:false,targets,environmentPolicy:'Actual per-environment resources are recorded. Relational RDS follows selected load scaling; Beanstalk and cache retain explicit settings or current builder defaults, not inferred proportional capacity or savings.'};
    return{files:{'README.md':defaultWebAppGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }
  const managed= commercialNewManagedContainerComposition(plan);if(managed){
    const targets=options.newManagedContainerTargets??[];
    if(options.requireTerraformDirs&&(!targets.length||!options.infrastructureRoots?.length))throw Error('Managed EKS/RDS/RabbitMQ deployment requires actual generated environment targets.');
    const manifest={...base,items:base.items.map(i=>{const t=targets.find(t=>t.item===i.id&&t.env==='prod')??targets.find(t=>t.item===i.id);return{...i,path:'deploy' as const,script:undefined,target:{platform:'aws' as const,region:plan.requirements.regions.aws?.primary,...(t?{terraformDir:t.terraformDir,terraformResource:t.terraformResource}:{}),...(t?.kind==='msk-cluster'?{deploymentService:'aws-msk' as const}:{}),...(i.kind==='database'?{service:'aws-rds' as const}:{})}};})};
    const scope={kind:'archtoolkit.aws-new-managed-containers',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,applicationDeploymentVerified:false,executionPerformed:false,databaseEngine:managed.engine,environmentPolicy:managed.messagingKind==='kafka'?'RDS applies selected load scaling; EKS retains explicit node limits and Standard MSK has three brokers per environment with actual class/version/storage. No inferred proportional scaling or client/topic readiness.':'RDS applies selected load scaling; EKS node limits and MQ broker class retain explicit settings or existing builder defaults, without inferred proportional scaling.',targets};
    return{files:{'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }
  const composition=commercialNewLinuxRdsComposition(plan);if(composition){
    if(base.items.some(i=>i.path!=='deploy'||i.target.platform!=='aws'||i.kind==='database'&&i.target.service!=='aws-rds'))throw Error('Unsupported path in new Linux/RDS composition.');
    if(options.requireTerraformDirs&&(!options.newLinuxRdsTargets?.length||!options.infrastructureRoots?.length))throw Error('New Linux/RDS composition requires actual generated VM and database environment targets.');
    const targets=options.newLinuxRdsTargets,byId=new Map(targets?.map(t=>[t.workload,t]));
    const manifest={...base,items:base.items.filter(i=>i.kind==='database'||!targets||byId.has(i.id)).map(i=>{const vm=byId.get(i.id),dir=vm?.terraformDir??options.terraformDirs?.[i.id],environment=options.infrastructureRoots?.find(r=>r.dir===dir)?.env;if(options.requireTerraformDirs&&!dir)throw Error('Missing composition target root '+i.id);return{...i,target:{...i.target,...(dir?{terraformDir:dir}:{}),...(vm?{terraformResource:vm.terraformResource}:i.kind==='database'&&environment?{terraformResource:'aws_db_instance.'+ident(i.name+(environment==='prod'?'':'-'+environment))}:{})}};})};
    const scope={kind:'archtoolkit.aws-new-linux-rds',v:1,planId:plan.id,sourceMigration:false,guestAutomation:'linux-vm-only',databaseEngine:composition.engine,applicationDeploymentVerified:false,executionPerformed:false,targets:targets??[],databaseEnvironments:(options.infrastructureRoots??[]).map(root=>({...root,databases:plan.databases.map(d=>({id:d.id,terraformResource:'aws_db_instance.'+ident(d.name+(root.env==='prod'?'':'-'+root.env))}))})),excludedByEnvironmentSelection:base.items.filter(i=>i.kind==='workload'&&targets&&!byId.has(i.id)).map(i=>i.id)};
    return{files:{'README.md':newLinuxRdsGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify(scope,null,2)+'\n'},findings,manifest,resolutions,needs:[]};
  }

  if(isCommercialNewWindowsDeployment(plan)){
    if(base.items.some(i=>i.path!=='deploy'||i.kind!=='workload'||i.target.platform!=='aws'))throw Error('New Windows deployment contains a migration or unsupported target.');
    if(options.requireTerraformDirs&&!options.newWindowsTargets?.length)throw Error('New Windows deployment requires verified generated environment targets.');
    const targets=options.newWindowsTargets,byId=new Map(targets?.map(t=>[t.workload,t])),manifest={...base,items:base.items.filter(i=>!targets||byId.has(i.id)).map(i=>{const t=byId.get(i.id);return{...i,...(t?{target:{...i.target,terraformDir:t.terraformDir,terraformResource:t.terraformResource}}:{})};})};
    const files={'README.md':AWS_NEW_WINDOWS_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify({kind:'archtoolkit.aws-new-windows-infrastructure',v:1,planId:plan.id,sourceMigration:false,guestAutomation:false,ssmReadinessVerified:false,applicationDeploymentVerified:false,executionPerformed:false,targets:targets??[],excludedByEnvironmentSelection:base.items.filter(i=>targets&&!byId.has(i.id)).map(i=>i.id)},null,2)+'\n'};
    findings.push(info('exec.new-windows.infrastructure-only','New commercial Windows infrastructure: use Foundation and exact application environment roots; no guest automation or source migration runner.'));
    return{files,findings,manifest,resolutions,needs:[]};
  }

  if(isCommercialNewLinuxDeployment(plan)){
    if(base.items.some(i=>i.path!=='deploy'||i.kind!=='workload'||i.target.platform!=='aws'))throw Error('New Linux deployment contains a migration or unsupported target.');
    if(options.requireTerraformDirs&&!options.newLinuxTargets?.length)throw Error('New Linux deployment requires verified generated environment targets.');
    const targets=options.newLinuxTargets,byId=new Map(targets?.map(t=>[t.workload,t])),manifest={...base,items:base.items.filter(i=>!targets||byId.has(i.id)).map(i=>{const t=byId.get(i.id);return{...i,...(t?{target:{...i.target,terraformDir:t.terraformDir,terraformResource:t.terraformResource}}:{})};})};
    const files={'README.md':AWS_NEW_LINUX_GUIDE,'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify({kind:'archtoolkit.aws-new-linux-deployment',v:1,planId:plan.id,sourceMigration:false,guestAutomation:true,applicationDeploymentVerified:false,executionPerformed:false,targets:targets??[],excludedByEnvironmentSelection:base.items.filter(i=>targets&&!byId.has(i.id)).map(i=>i.id)},null,2)+'\n'};
    findings.push(info('exec.new-linux.deployment','New commercial Linux service: use Foundation, exact application environment roots and guest configuration; no source migration runner.'));
    return{files,findings,manifest,resolutions,needs:[]};
  }

  if(isSourceFreeInfrastructure(plan)){
    if(base.items.some(i=>i.path!=='deploy'||(isCommercialNewManagedRds(plan)?i.kind!=='database'||i.target.service!=='aws-rds':i.kind!=='workload')||i.target.platform!=='aws'))throw Error('Gov greenfield infrastructure contains an unsupported migration path; reconcile the current scope.');
    const manifest={...base,items:base.items.map(i=>{const dir=options.terraformDirs?.[i.id];if(options.requireTerraformDirs&&!dir)throw Error(`Missing project Terraform root for AWS compute item ${i.id}`);if(dir!==undefined&&(!/^(?:apps|terraform)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9._-]+)*$/.test(dir)||dir.split('/').some(p=>p==='.'||p==='..')))throw Error('Unsafe project Terraform root');const environment=options.infrastructureRoots?.find(r=>r.dir===dir)?.env;return{...i,...(dir?{target:{...i.target,terraformDir:dir,...(isCommercialNewManagedRds(plan)&&environment?{terraformResource:'aws_db_instance.'+ident(i.name+(environment==='prod'?'':'-'+environment))}:{})}}:{})};})};
    findings.push(info(isCommercialNewManagedRds(plan)?'exec.new-postgresql.infrastructure-only':'exec.gov-greenfield.infrastructure-only',isCommercialNewManagedRds(plan)?'New managed RDS service: provision an empty managed RDS target with the included Terraform; no source migration or guest automation.':'New GovCloud Linux service: deployment uses the included Foundation/application Terraform. Manifest retained; no migration runner, source freeze or guest configuration is generated.'));
    const files={'README.md':infrastructureGuide(plan),'manifest/items.json':renderItemsJson(manifest),'manifest/items.tsv':renderItemsTsv(manifest),'manifest/waves.json':renderWavesJson(manifest),'manifest/deployment-scope.json':JSON.stringify({kind:isCommercialNewManagedRds(plan)?(newManagedRdsEngine(plan)==='oracle'?'archtoolkit.aws-new-oracle19c':newManagedRdsEngine(plan)==='mariadb'?'archtoolkit.aws-new-mariadb':newManagedRdsEngine(plan)==='sqlserver'?'archtoolkit.aws-new-sqlserver-standard':newManagedRdsEngine(plan)==='mysql'?'archtoolkit.aws-new-mysql':'archtoolkit.aws-new-postgresql'):'archtoolkit.gov-greenfield-infrastructure',v:1,planId:plan.id,workflow:isCommercialNewManagedRds(plan)?(newManagedRdsEngine(plan)==='oracle'?'NEW_RDS_ORACLE19C':newManagedRdsEngine(plan)==='mariadb'?'NEW_RDS_MARIADB':newManagedRdsEngine(plan)==='sqlserver'?'NEW_RDS_SQLSERVER_STANDARD':newManagedRdsEngine(plan)==='mysql'?'NEW_RDS_MYSQL':'NEW_RDS_POSTGRESQL'):'GREENFIELD_LINUX_VM',sourceMigration:false,guestAutomation:false,applicationDeploymentVerified:false,executionPerformed:false,terraformRoots:isCommercialNewManagedRds(plan)&&options.infrastructureRoots?.length?[...new Set(options.infrastructureRoots.map(root=>root.dir))]:[...new Set(manifest.items.flatMap(i=>i.target.terraformDir?[i.target.terraformDir]:[]))],image:plan.awsMigrationBoundary?.greenfieldImage,...(isCommercialNewManagedRds(plan)?{environments:(options.infrastructureRoots??[]).map(root=>({...root,databases:options.newManagedRdsTargets?options.newManagedRdsTargets.filter(target=>target.env===root.env&&target.terraformDir===root.dir):plan.databases.map(d=>({id:d.id,terraformResource:'aws_db_instance.'+ident(d.name+(root.env==='prod'?'':'-'+root.env)),availability:'unknown-no-generated-environment-target'}))})),databaseService:'aws-rds',engine:newManagedRdsEngine(plan)}:{})},null,2)+'\n'};
    return{files,findings,manifest,resolutions,needs:[]};
  }

  // 3. generators
  const inUse = [...new Set(base.items.map((i) => i.path))].sort();
  const missing = inUse.filter((p) => !registry.get(p));
  const pending = missing.length ? pendingGenerator(missing) : undefined;
  const generatorOf = (p: ExecPath): PathGenerator => registry.get(p) ?? pending!;
  for (const p of missing) {
    findings.push(warning('exec.path.no-generator', `No generator for the ${p} path is installed (it comes from ${PATH_OWNERS[p]}); its items get a script that fails every verb and says so.`, { remediation: 'Move those items by hand and record them in the tracker, or regenerate the kit once the generator is installed.' }));
  }
  const items: ManifestItem[] = base.items.map((i) => {
    const dir = options.terraformDirs?.[i.id];
    if (options.requireTerraformDirs && i.kind === 'workload' && i.target.platform === 'aws' && (i.target.size || i.path === 'aws-mgn' || i.path === 'rebuild') && !dir) {
      throw new Error(`Missing project Terraform root for AWS compute item ${i.id}`);
    }
    if (dir !== undefined && (!/^(?:apps|terraform)\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9._-]+)*$/.test(dir) || dir.split('/').some(part => part === '.' || part === '..'))) {
      throw new Error(`Unsafe Terraform root for item ${i.id}: expected a project-relative apps/ or terraform/ directory`);
    }
    return { ...i, script: generatorOf(i.path).entry(i.path), ...(dir ? { target: { ...i.target, terraformDir: dir } } : {}) };
  });
  const manifest: Manifest = { ...base, items };
  const settings = plan.execution ?? defaultExecution();
  const ctx: PathContext = { plan, decision, design, waves, settings, manifest, resolutions, ...(tracker ? { tracker } : {}) };

  const files: Record<string, string> = {};
  const owner = new Map<string, string>();
  const put = (path: string, text: string, by: string): void => {
    if (!path || path.startsWith('/') || path.split('/').includes('..') || /^[A-Za-z]:/.test(path) || path.includes('\\')) {
      findings.push(error('exec.kit.bad-file', `${by} wrote a file outside the kit: ${path}`));
      return;
    }
    const had = files[path];
    if (had !== undefined && had !== text) {
      findings.push(error('exec.kit.file-clash', `${by} and ${owner.get(path)} both write ${path}, differently.`));
      return;
    }
    files[path] = text;
    owner.set(path, by);
  };

  const groups = new Map<PathGenerator, ManifestItem[]>();
  for (const i of items) {
    const g = generatorOf(i.path);
    const list = groups.get(g) ?? [];
    list.push(i);
    groups.set(g, list);
  }
  const needs: ToolNeed[] = [...BASE_NEEDS];
  for (const [g, list] of [...groups.entries()].sort((a, b) => a[0].id.localeCompare(b[0].id))) {
    needs.push(...g.needs);
    let out: Readonly<Record<string, string>>;
    try {
      out = g.files(list, ctx);
      findings.push(...(g.findings?.(list, ctx) ?? []));
    } catch (e) {
      findings.push(error('exec.kit.generator-failed', `The ${g.id} path generator failed: ${e instanceof Error ? e.message : String(e)}`));
      continue;
    }
    for (const [path, text] of Object.entries(out)) put(path, text, g.id);
    for (const p of new Set(list.map((i) => i.path))) {
      const entry = g.entry(p);
      if (!(entry in out)) findings.push(error('exec.kit.no-entry', `The ${g.id} path generator names ${entry} as the ${p} script but does not write it.`));
    }
  }

  // The wave orchestrators, DNS / LB switching and the kit-level plays.
  const wk = waveKit(ctx);
  for (const [p, t] of Object.entries(wk.files)) put(p, t, 'waves');
  needs.push(...wk.needs);
  findings.push(...wk.findings);

  // The source adapters (WP-15): one per source platform among the manifest's items, as source/<file>.
  for (const [p, t] of Object.entries(renderSourceAdapters(items.filter(i=>plan.awsMigrationBoundary?.workflow!=='GREENFIELD_LINUX_VM'||i.path!=='deploy').map((i) => ({ origin: i.source.platform }))))) put(p, t, 'sources');

  // 4. the kit's own files
  const hasPs = Object.keys(files).some((f) => f.endsWith('.ps1')) || needs.some((n) => n.kind === 'pwsh-module');
  if (hasPs) needs.push(PWSH_NEED);
  const winTransport=govWindowsTransport(plan);
  if(winTransport){
    const boundary=plan.awsMigrationBoundary!;
    if(!boundary.review)throw Error('Review the current Gov Windows migration boundary before exporting executable code.');
    const config={kind:'archtoolkit.gov-winrm',v:1,planId:plan.id,account:boundary.account,region:boundary.region,reviewSnapshot:boundary.review.snapshot,transport:winTransport,items:manifest.items.filter(i=>i.os?.startsWith('win')).map(i=>({id:i.id,sourceUid:i.source.sourceUid}))};
    put('manifest/gov-windows-transport.json',JSON.stringify(config,null,2)+'\n','core');
    put('lib/verify-gov-winrm.py',govWinrmRuntime(),'core');
    put('lib/check-gov-winrm-dependencies.py',govWinrmDependencies(),'core');
    put('GOV-WINDOWS-TRANSPORT.md',GOV_WINDOWS_TRANSPORT_GUIDE,'core');
    needs.push({kind:'python-module',name:'urllib3',min:'2.0.7',why:'TLS 1.3 WinRM client-certificate authentication support.',install:'python3 -m pip install \"urllib3>=2.0.7\"'},{kind:'python-module',name:'winrm',min:'0.4.0',why:'WinRM certificate authentication through pywinrm.',install:'python3 -m pip install \"pywinrm>=0.4.0\"'});
    needs.push({kind:'python-module',name:'cryptography',min:'42',why:'Validate the reviewed Gov Windows public client certificate, validity, clientAuth EKU and protected key pair.',install:'python3 -m pip install cryptography'});
  }
  put('lib/atk.sh', renderLibSh(!!winTransport), 'core');
  put('lib/resolve-host.py', INVENTORY_HOST_RESOLVER, 'core');
  put('lib/Atk.psm1', renderLibPs(), 'core');
  put('status.schema.json', renderStatusSchema(), 'core');
  put('manifest/items.json', renderItemsJson(manifest), 'core');
  put('manifest/items.tsv', renderItemsTsv(manifest), 'core');
  put('manifest/waves.json', renderWavesJson(manifest), 'core');
  let controller=renderControllerCheck(needs);
  if(winTransport)controller=controller.replace('atk_event - precheck succeeded', 'python3 "$ATK_HOME/lib/check-gov-winrm-dependencies.py" || exit 3\npython3 "$ATK_HOME/lib/verify-gov-winrm.py" --config "$ATK_HOME/manifest/gov-windows-transport.json" --manifest "$ATK_HOME/manifest/items.json" --check-config || exit 3\natk_event - precheck succeeded');
  put('controller-check.sh',controller,'core');
  put('hooks/README.md', HOOKS_README, 'core');
  const counts = new Map<ExecPath, number>();
  for (const i of items) counts.set(i.path, (counts.get(i.path) ?? 0) + 1);
  const readmePaths: ReadmePath[] = [...counts.entries()].map(([path, n]) => ({
    path, items: n, script: generatorOf(path).entry(path), owner: PATH_OWNERS[path], pending: !registry.get(path),
  }));
  const waveNumbers = [...new Set(items.map((i) => i.wave).filter((w): w is number => w !== null))].sort((a, b) => a - b);
  put('README.md', renderReadme({ paths: readmePaths, needs, warnings: findings, waves: waveNumbers, hasPs }), 'core');

  const unwaved = items.filter((i) => i.wave === null);
  if (unwaved.length) {
    findings.push(info('exec.kit.no-wave', `${unwaved.length} item(s) with a path are in no wave; their scripts run them only without --wave.`, { remediation: 'Plan the waves, then regenerate the kit.' }));
  }

  if (options.checkContract ?? true) {
    for (const [path, text] of Object.entries(files)) {
      for (const v of contractViolations(path, text)) findings.push(error('exec.kit.contract', v));
    }
  }

  const sorted: Record<string, string> = {};
  for (const k of Object.keys(files).sort()) sorted[k] = files[k]!;
  return { files: sorted, findings, manifest, resolutions, needs };
}

const GOV_WINDOWS_TRANSPORT_GUIDE=`# Existing GovCloud Windows Server 2022 certificate transport

This path requires an existing registered MGN source, a supported POSIX Ansible execution controller, Python>=3.10, pywinrm>=0.4.0, urllib3>=2.0.7 for TLS 1.3 certificate authentication, and cryptography>=42. The generated dependency check enforces these versions before source/target preflight; it never installs packages. The Windows desktop authors and exports only. No CA, keys, guest certificates, local accounts or certificate mappings are created by this project.

Set ATK_GOV_WINRM_CA_BUNDLE to the exact reviewed public CA PEM, ATK_GOV_WINRM_CLIENT_CERT to the exact reviewed single public client certificate PEM, and ATK_GOV_WINRM_CLIENT_KEY to its unencrypted private-key file. Keep the key owner-only (0600 or stricter), files owned by the execution user, no symlinks and parent directories protected from modification. Never store these bytes or credentials in the Plan or repository. Client certificate must be currently valid with explicit clientAuth EKU and one UTF8 userPrincipalName SAN, key pair matching and existing least-privilege local-account certificate mappings on BOTH sources and targets; operator evidence must cover approved authentication and client cryptographic modules/modes.

BOTH each reviewed source and every test/cutover target must already expose HTTPS WinRM on 5986 with an approved CA chain and a certificate IP SAN for its CURRENT discovered private IPv4. MGN test and cutover launches can change that address. Arrange approved certificates/listeners through your existing operational process before validation. If validation fails while TESTING, correct the existing listener and rerun test: this profile revalidates the same instance without another launch. Cutover post-configuration repeats identity/TLS preflight. No self-signed/ignore or NTLM/password fallback is generated.

Preflight binds exact plan/account/region/source/instance/phase tags, reviews public certificate digests, verifies chain/time/private-IP SAN and the local client certificate/key. Ansible independently validates HTTPS using these explicit paths. The TLS probe performs no WinRM commands; successful preflight is not application acceptance, authorization, FIPS validation or a revocation-policy assessment. Run the generated preflight and Ansible controller checks under your approved execution environment; agency crypto/revocation and least-privilege mapping decisions remain owner prerequisites.
`;


