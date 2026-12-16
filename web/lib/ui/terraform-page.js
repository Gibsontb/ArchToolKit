import{NEW_ORACLE_ID}from'../cloud/aws-new-oracle-profile.js';
import{NEW_MARIADB_ID}from'../cloud/aws-new-mariadb-profile.js';
import{NEW_SQLSERVER_ID}from'../cloud/aws-new-sqlserver-profile.js';
import{NEW_EFS_PROFILE_ID}from'../cloud/aws-new-efs-profile.js';
import{EKS_KAFKA_PROFILE_ID}from'../cloud/aws-new-eks-kafka-profile.js';
import{NEW_KAFKA_PROFILE_ID}from'../cloud/aws-new-kafka-profile.js';
import{VDI_PERSONAL_ID}from'../cloud/aws-new-vdi-personal-profile.js';
import{FILE_SHARE_PROFILE_ID}from'../cloud/aws-new-file-share-profile.js';
import{STATIC_PROFILE_ID}from'../cloud/aws-new-static-site-profile.js';
import{DEFAULT_MESSAGING_PROFILE_ID}from'../cloud/aws-new-messaging-profile.js';
import{BATCH_IDS}from'../cloud/aws-new-batch-profile.js';
import{API_PROFILE_ID}from'../cloud/aws-new-api-profile.js';
import{EVENT_IDS}from'../cloud/aws-new-event-driven-profile.js';
import{WEB_APP_ARTIFACT_ID,WEB_APP_CACHE_ID}from'../cloud/aws-new-webapp-profile.js';
/**
 * Terraform: the generator and the map, on one page.
 *
 * They were two navigation entries, and that was wrong. The map answers the
 * question that comes before the generator's — given a domain, which resource
 * is the one to reach for — and a reference you have to navigate to is a
 * reference nobody opens. Now it is a tab, and the rows that talk about what
 * you just generated appear under the output as well.
 *
 * The blueprints and their HCL came from the previous toolkit; what is new is
 * that every resource type they emit is checked against the committed provider
 * catalog, so a resource renamed in a provider release fails here rather than
 * at plan time — and the map's names are checked against the same catalog, so
 * the two cannot disagree.
 */

import { mountGeneratorPage } from './generator-page.js';
import { withAwsGroupEligibility } from '../cloud/aws-service-eligibility.js';
import { mountTabs } from './tab-shell.js';
import { mountEstateBar } from './estate-bar.js';
import { currentEstate } from '../kit/estate-store.js';
import { TERRAFORM_BLUEPRINTS } from '../terraform/blueprints/index.js';
import { catalogFindings } from '../terraform/catalog.js';
import { moduleFindings } from '../terraform/modules.js';
import { buildStack } from '../terraform/stack.js';
import{withPlanBlueprints}from'../multicloud/plan/generate/terraform.js';
import{GOV_BLUEPRINT_PREFIX}from'../terraform/aws-gov-binding.js';
import{COMMERCIAL_WINDOWS_PROFILE_PREFIX}from'../cloud/aws-new-windows-profile.js';
import { referencePanel } from './terraform-reference.js';
import { mountTerraformMapPage } from './terraform-map-page.js';

function mountBuild(container             )       {
  // The estate is read before the form is built, so the estate blueprints and
  // the dropdowns that list its clusters, datastores and port groups have it.
  // Importing or forgetting one afterwards rebuilds the page around the new one.
  let mounted = false;
  void mountEstateBar(container, {
    purpose: 'generate Terraform from it: a VCF landing zone for a cluster, or a cloud rehost sized VM by VM',
    onEstate: () => {
      if (mounted) {
        globalThis.location.reload();
        return;
      }
      mounted = true;
      mountGeneratorPage(container, {
        groups: withAwsGroupEligibility(TERRAFORM_BLUEPRINTS),
        resolveImportedBlueprint:(id,target)=>target==='aws'&&(id.startsWith(GOV_BLUEPRINT_PREFIX)||id.startsWith(COMMERCIAL_WINDOWS_PROFILE_PREFIX)||Object.values(BATCH_IDS).some(v=>v===id)||id===FILE_SHARE_PROFILE_ID||id===STATIC_PROFILE_ID||id===NEW_ORACLE_ID||id===NEW_MARIADB_ID||id===NEW_SQLSERVER_ID||id===EKS_KAFKA_PROFILE_ID||id===VDI_PERSONAL_ID||id===NEW_EFS_PROFILE_ID||id===NEW_KAFKA_PROFILE_ID||id===DEFAULT_MESSAGING_PROFILE_ID||id===API_PROFILE_ID||Object.values(EVENT_IDS).some(value=>value===id)||Object.values(MANAGED_COMPONENT_IDS).includes(id)||[WEB_APP_ARTIFACT_ID,WEB_APP_CACHE_ID].includes(id))?withPlanBlueprints()(id):undefined,
        kindLabel: 'Terraform (HCL)',
        noun: 'blueprint',
        idleHint:
          'Pick a platform and blueprint, adjust the parameters, then Generate. Download as .zip, unzip it as the root module (versions.tf, providers.tf, main.tf, variables.tf, outputs.tf), copy terraform.tfvars.example to terraform.tfvars, then run terraform init && terraform apply. It applies (after showing the plan and asking); run terraform plan first if you want a dry run. The Map tab is the reference for what to reach for.',
        preferGroup: () => (currentEstate() ? 'From your estate' : undefined),
        settingsKind: 'archtoolkit.terraform-generator',
        stack: {
          noun: 'stack',
          build: (items, blueprintFor, opts) => buildStack(items, blueprintFor, { target: opts.target         , stackName: opts.stackName }),
        },
        downloadExtension: '.tf',
        standingFindings: () => [...catalogFindings(), ...moduleFindings()],
        // The map rows that talk about what was just generated, under the output.
        panels: (platform, files) => referencePanel(platform, files),
      });
    },
  });
}

const root = document.getElementById('terraform-root');
if (root) {
  mountTabs(
    root,
    [
      { id: 'build', label: 'Build', mount: mountBuild },
      {
        id: 'map',
        label: 'Map',
        mount: (container) => mountTerraformMapPage(container),
        // Anything that linked to the old separate page, or to a section of it.
        alsoMatches: ['terraform-map', 'networking', 'identity', 'compute', 'data', 'security', 'observability'],
      },
    ],
    'build',
  );
}

export { mountGeneratorPage };
import{MANAGED_COMPONENT_IDS}from'../cloud/aws-new-managed-component-profile.js';

