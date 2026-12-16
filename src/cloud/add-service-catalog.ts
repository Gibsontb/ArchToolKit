import{AWS_MARKETPLACE_ENTITLEMENT_SERVICE}from'./aws-marketplace-entitlement-service.ts';
import{AWS_RDS_DATA_SERVICE}from'./aws-rds-data-service.ts';
import { AWS_ECS_SERVICE } from './aws-ecs-service.ts';
import { AWS_EFS_SERVICE } from './aws-efs-service.ts';
import{withEfsExpert}from'./aws-efs-expert.ts';
import { AWS_EBS_SERVICE } from './aws-ebs-service.ts';
import { AWS_ALB_SERVICE } from './aws-alb-service.ts';
import { AWS_API_SERVICE } from './aws-api-service.ts';
import { AWS_EKS_SERVICE } from './aws-eks-service.ts';
import { AWS_EVENTBRIDGE_SERVICE } from './aws-eventbridge-service.ts';
import { AWS_SCHEDULER_SERVICE } from './aws-scheduler-service.ts';
import { AWS_PIPES_SERVICE } from './aws-pipes-service.ts';
import { AWS_REDSHIFT_PROVISIONED_SERVICE } from './aws-redshift-provisioned-service.ts';
import { AWS_DRS_SERVICE } from './aws-drs-service.ts';
import { AWS_DISCOVERY_SUMMARY_SERVICE } from './aws-discovery-summary-service.ts';
import { AWS_ORCHESTRATOR_INSPECT_SERVICE } from './aws-orchestrator-inspect-service.ts';
import { AWS_DIRECTCONNECT_SERVICE } from './aws-directconnect-service.ts';
import { AWS_CLOUDWAN_SERVICE } from './aws-cloudwan-service.ts';
import { AWS_STORAGEGATEWAY_SERVICE } from './aws-storagegateway-service.ts';
import { AWS_MWAA_SERVICE } from './aws-mwaa-service.ts';
import { AWS_APPFLOW_SERVICE } from './aws-appflow-service.ts';
import { AWS_DSQL_SERVICE } from './aws-dsql-service.ts';
import { AWS_DLM_SERVICE } from './aws-dlm-service.ts';
import { AWS_DETECTIVE_SERVICE } from './aws-detective-service.ts';
import { AWS_NETWORKMONITOR_SERVICE } from './aws-networkmonitor-service.ts';
import { AWS_CLOUDFRONT_KVS_SERVICE } from './aws-cloudfront-kvs-service.ts';
import { AWS_APPINSIGHTS_SERVICE } from './aws-appinsights-service.ts';
import { AWS_COGNITO_IDENTITY_SERVICE } from './aws-cognito-identity-service.ts';
import { AWS_PRIVATECA_SERVICE } from './aws-privateca-service.ts';
import { AWS_RBIN_SERVICE } from './aws-rbin-service.ts';
import { AWS_PROFILER_SERVICE } from './aws-profiler-service.ts';
import { AWS_SWF_SERVICE } from './aws-swf-service.ts';
import { AWS_LICENSEMANAGER_SERVICE } from './aws-licensemanager-service.ts';
import { AWS_COST_ANOMALY_SERVICE } from './aws-cost-anomaly-service.ts';
import { AWS_QUOTA_SERVICE } from './aws-quota-service.ts';
import { AWS_SERVICECATALOG_SERVICE } from './aws-servicecatalog-service.ts';
import { AWS_COSTHUB_SERVICE } from './aws-costhub-service.ts';
import { AWS_COSTHUB_ENROLLMENT_SERVICE } from './aws-costhub-enrollment-service.ts';
import { AWS_COSTHUB_DELEGATE_SERVICE } from './aws-costhub-delegate-service.ts';
import { AWS_HEALTH_SERVICE } from './aws-health-service.ts';
import { AWS_TAGGING_SERVICE } from './aws-tagging-service.ts';
import { AWS_SUSTAINABILITY_SERVICE } from './aws-sustainability-service.ts';
import { AWS_SECURITYIR_SERVICE } from './aws-securityir-service.ts';
import { AWS_CLOUDDIRECTORY_SERVICE } from './aws-clouddirectory-service.ts';
import { AWS_CLOUDDIRECTORY_SCHEMA_SERVICE } from './aws-clouddirectory-schema-service.ts';
import { AWS_POLLY_SERVICE } from './aws-polly-service.ts';
import { AWS_COMPREHENDMEDICAL_SERVICE } from './aws-comprehendmedical-service.ts';
import { AWS_A2I_SERVICE } from './aws-a2i-service.ts';
import { AWS_RAM_SERVICE } from './aws-ram-service.ts';
import {SERVICE_ENTRY_GUIDANCE,type ServiceEntryGuidance} from './service-entry-guidance.ts';
import { AWS_CODEARTIFACT_SERVICE } from './aws-codeartifact-service.ts';
import { AWS_RESOURCE_EXPLORER_SERVICE } from './aws-resource-explorer-service.ts';
import { AWS_COMPUTEOPTIMIZER_SERVICE } from './aws-computeoptimizer-service.ts';
import { AWS_CODECONNECTIONS_SERVICE } from './aws-codeconnections-service.ts';
import { AWS_ECS_SCALING_SERVICE } from './aws-ecs-scaling-service.ts';
import { AWS_INTERNETMONITOR_SERVICE } from './aws-internetmonitor-service.ts';
import { AWS_DSQL_MULTIREGION_SERVICE } from './aws-dsql-multiregion-service.ts';
import { AWS_STEPFUNCTIONS_SERVICE } from './aws-stepfunctions-service.ts';
import {AWS_ACCOUNT_REGION_SERVICE}from'./aws-account-region-service.ts';
import { AWS_ACM_SERVICE } from './aws-acm-service.ts';
import { AWS_BACKUP_SERVICE } from './aws-backup-service.ts';
import { AWS_ECS_APP_SERVICE } from './aws-ecs-app-service.ts';
import { AWS_AUTOSCALING_SERVICE } from './aws-autoscaling-service.ts';
import { AWS_ELASTICACHE_SERVICE } from './aws-elasticache-service.ts';
import { AWS_ELASTICACHE_SERVERLESS_SERVICE } from './aws-elasticache-serverless-service.ts';
import { AWS_ELASTICACHE_SHARDED_SERVICE } from './aws-elasticache-sharded-service.ts';
import { AWS_CLOUDTRAIL_SERVICE } from './aws-cloudtrail-service.ts';
import { AWS_WAF_SERVICE } from './aws-waf-service.ts';
import { AWS_PARAMETER_SERVICE } from './aws-parameter-service.ts';
import { AWS_KINESIS_SERVICE } from './aws-kinesis-service.ts';
import { AWS_CLOUDFRONT_SERVICE } from './aws-cloudfront-service.ts';
import { AWS_ENDPOINT_SERVICE } from './aws-endpoint-service.ts';
import { AWS_AURORA_SERVICE } from './aws-aurora-service.ts';
import { AWS_RDS_PROXY_SERVICE } from './aws-rds-proxy-service.ts';
import { AWS_NLB_SERVICE } from './aws-nlb-service.ts';
import { AWS_CONFIG_SERVICE } from './aws-config-service.ts';
import { AWS_APPCONFIG_SERVICE } from './aws-appconfig-service.ts';
import { AWS_APPCONFIG_SESSION_READ_SERVICE } from './aws-appconfig-session-read-service.ts';
import { AWS_BEDROCK_CLIENT_SERVICE } from './aws-bedrock-client-service.ts';
import { AWS_LAMBDA_SQS_SERVICE } from './aws-lambda-sqs-service.ts';
import { AWS_IDENTITY_CENTER_SERVICE } from './aws-identity-center-service.ts';
import { AWS_STS_IDENTITY_SERVICE } from './aws-sts-identity-service.ts';
import { AWS_STS_ASSUME_ROLE_SERVICE } from './aws-sts-assume-role-service.ts';
import { AWS_LINUX_SUBSCRIPTIONS_SERVICE } from './aws-linux-subscriptions-service.ts';
import { AWS_USER_SUBSCRIPTIONS_SERVICE } from './aws-user-subscriptions-service.ts';
import { AWS_MIGRATION_HUB_HOME_SERVICE } from './aws-migrationhub-home-service.ts';
import { AWS_SERVICE_AVAILABILITY, type ServiceAvailability } from './aws-service-availability.ts';
import { AWS_APPRUNNER_SERVICE } from './aws-apprunner-service.ts';
import { AWS_PROMETHEUS_SERVICE } from './aws-prometheus-service.ts';
import { AWS_ACCESS_ANALYZER_SERVICE } from './aws-access-analyzer-service.ts';
import { AWS_DASHBOARD_SERVICE } from './aws-dashboard-service.ts';
import { AWS_BUDGETS_SERVICE } from './aws-budgets-service.ts';
import { AWS_CODEBUILD_SERVICE } from './aws-codebuild-service.ts';
import { AWS_ATHENA_SERVICE } from './aws-athena-service.ts';
import { AWS_DATASYNC_SERVICE } from './aws-datasync-service.ts';
import { AWS_DATASYNC_NFS_SERVICE } from './aws-datasync-nfs-service.ts';
import { AWS_DATASYNC_EFS_SERVICE } from './aws-datasync-efs-service.ts';
import { AWS_DATASYNC_SMB_SERVICE } from './aws-datasync-smb-service.ts';
import { AWS_DATASYNC_FSX_WINDOWS_SERVICE } from './aws-datasync-fsx-windows-service.ts';
import { AWS_MGN_SERVICE } from './aws-mgn-service.ts';
import { AWS_MGN_CUTOVER_SERVICE } from './aws-mgn-cutover-service.ts';
import { AWS_MGN_BOOTSTRAP_SERVICE } from './aws-mgn-bootstrap-service.ts';
import { AWS_SAGEMAKER_SERVICE } from './aws-sagemaker-service.ts';
import { AWS_EKS_POD_IDENTITY_SERVICE } from './aws-eks-pod-identity-service.ts';
import { AWS_INSTANCE_CONNECT_SERVICE } from './aws-instance-connect-service.ts';
import { AWS_IVS_SERVICE } from './aws-ivs-service.ts';
import { AWS_IVS_CHAT_SERVICE } from './aws-ivs-chat-service.ts';
import { AWS_KINESIS_VIDEO_SERVICE } from './aws-kinesis-video-service.ts';
import { AWS_WEBRTC_SERVICE } from './aws-webrtc-service.ts';
import { AWS_WEBRTC_STORAGE_SERVICE } from './aws-webrtc-storage-service.ts';
import { AWS_COGNITO_SERVICE } from './aws-cognito-service.ts';
import { AWS_INSPECTOR_SERVICE } from './aws-inspector-service.ts';
import { AWS_SECURITYHUB_SERVICE } from './aws-securityhub-service.ts';
import { AWS_BATCH_SERVICE } from './aws-batch-service.ts';
import { AWS_CLOUDMAP_SERVICE } from './aws-cloudmap-service.ts';
import { AWS_CODEPIPELINE_SERVICE } from './aws-codepipeline-service.ts';
import { AWS_OPENSEARCH_SERVERLESS_SERVICE } from './aws-opensearch-serverless-service.ts';
import { AWS_REDSHIFT_SERVERLESS_SERVICE } from './aws-redshift-serverless-service.ts';
import { AWS_SES_SERVICE } from './aws-ses-service.ts';
import { AWS_FSX_OPENZFS_SERVICE } from './aws-fsx-openzfs-service.ts';
import { AWS_FSX_LUSTRE_SERVICE } from './aws-fsx-lustre-service.ts';
import { AWS_MACIE_SERVICE } from './aws-macie-service.ts';
import { AWS_RDS_SQLSERVER_SERVICE } from './aws-rds-sqlserver-service.ts';
import { AWS_RDS_ORACLE_SERVICE } from './aws-rds-oracle-service.ts';
import { AWS_NAT_SERVICE } from './aws-nat-service.ts';
import { AWS_RESOLVER_SERVICE } from './aws-resolver-service.ts';
import { AWS_MQ_SERVICE } from './aws-mq-service.ts';
import { AWS_DOCDB_SERVICE } from './aws-docdb-service.ts';
import { AWS_FSX_WINDOWS_SERVICE } from './aws-fsx-windows-service.ts';
import { AWS_DIRECTORY_SERVICE } from './aws-directory-service.ts';
import { AWS_DIRECTORY_DATA_SERVICE } from './aws-directory-data-service.ts';
import { AWS_PRIVATE_API_SERVICE } from './aws-private-api-service.ts';
import { AWS_SERVICE_SETUP_ALIASES } from './aws-service-setup-aliases.ts';
import { AWS_BEDROCK_SERVICE } from './aws-bedrock-service.ts';
import { AWS_WORKSPACES_SERVICE } from './aws-workspaces-service.ts';
import { AWS_TRANSFER_SERVICE } from './aws-transfer-service.ts';
import { AWS_TRANSFER_EFS_SERVICE } from './aws-transfer-efs-service.ts';
import { AWS_DMS_SERVICE } from './aws-dms-service.ts';
import { AWS_FIREHOSE_SERVICE } from './aws-firehose-service.ts';
import { AWS_OPENSEARCH_DOMAIN_SERVICE } from './aws-opensearch-domain-service.ts';
import { AWS_MSK_SERVERLESS_SERVICE } from './aws-msk-serverless-service.ts';
import { AWS_MSK_PROVISIONED_SERVICE } from './aws-msk-provisioned-service.ts';
import { AWS_GRAFANA_SERVICE } from './aws-grafana-service.ts';
import { AWS_NEPTUNE_SERVICE } from './aws-neptune-service.ts';
import { AWS_GLUE_ETL_SERVICE } from './aws-glue-etl-service.ts';
import { AWS_GLUE_CRAWLER_SERVICE } from './aws-glue-crawler-service.ts';
import { AWS_KEYSPACES_SERVICE } from './aws-keyspaces-service.ts';
import { AWS_KEYSPACES_CDC_SERVICE } from './aws-keyspaces-cdc-service.ts';
import { AWS_ARC_SERVICE } from './aws-arc-service.ts';
import { AWS_ARC_ZONAL_SERVICE } from './aws-arc-zonal-service.ts';
import { AWS_GAMELIFT_QUEUE_SERVICE } from './aws-gamelift-queue-service.ts';
import { AWS_PRICELIST_SERVICE } from './aws-pricelist-service.ts';
import { AWS_FREETIER_SERVICE } from './aws-freetier-service.ts';
import { RECOMMENDED_ACTIONS_SERVICE } from './aws-recommended-actions-service.ts';
import { AWS_ARTIFACT_REPORT_SERVICE } from './aws-artifact-service.ts';
import { AWS_ARTIFACT_DOWNLOAD_SERVICE } from './aws-artifact-download-service.ts';
import { AWS_CONTROL_CATALOG_SERVICE } from './aws-controlcatalog-service.ts';
import { AWS_EBS_PRICELIST_SERVICE } from './aws-pricelist-ebs-service.ts';
import { AWS_CHIME_MEETINGS_SERVICE } from './aws-chime-meetings-service.ts';
import { AWS_BLOCKCHAIN_QUERY_SERVICE } from './aws-blockchain-query-service.ts';
import { AWS_LEGACY_ML_SERVICE } from './aws-legacy-ml-service.ts';
import { AWS_ARC_REGION_PLAN_SERVICE } from './aws-arc-region-plan-service.ts';
import { AWS_SSM_PATCHING_SERVICE } from './aws-ssm-patching-service.ts';
import { AWS_SSM_SESSION_SERVICE } from './aws-ssm-session-service.ts';
import { AWS_ROLESANYWHERE_SERVICE } from './aws-rolesanywhere-service.ts';
import { AWS_EMR_SERVERLESS_SERVICE } from './aws-emr-serverless-service.ts';
import { AWS_RUNTIME_APIS } from './aws-runtime-apis.ts';
import { AWS_FLINK_SERVICE } from './aws-flink-service.ts';
import { AWS_FSX_ONTAP_SERVICE } from './aws-fsx-ontap-service.ts';
import { AWS_MEMORYDB_SERVICE } from './aws-memorydb-service.ts';
import { AWS_ACTIVEMQ_SERVICE } from './aws-activemq-service.ts';
import { AWS_COGNITO_M2M_SERVICE } from './aws-cognito-m2m-service.ts';
import { AWS_GUARDDUTY_SERVICE } from './aws-guardduty-service.ts';
import { AWS_CLOUDWATCH_SERVICE, AWS_CLOUDWATCH_LOGS_SERVICE } from './aws-observability-services.ts';
import { AWS_ROUTE53_SERVICE } from './aws-route53-service.ts';
import {AWS_IAM_SERVICE} from './aws-iam-service.ts';
import {AWS_SECRETS_SERVICE,AWS_KMS_SERVICE} from './aws-security-services.ts';
import {AWS_DYNAMODB_SERVICE,AWS_ECR_SERVICE} from './aws-data-services.ts';
import {AWS_LAMBDA_SERVICE} from './aws-lambda-service.ts';
import {vpcServiceForm} from './aws-vpc-service.ts';
import {AWS_SQS_SERVICE,AWS_SNS_SERVICE} from './aws-messaging-services.ts';
import {AWS_SQS_REDRIVE_SERVICE} from './aws-sqs-redrive-service.ts';
import {AWS_RDS_SERVICE} from './aws-rds-service.ts';
import {AWS_S3_SERVICE} from './aws-s3-service.ts';
import {ec2ServiceForm} from './aws-ec2-service.ts';
import {awsServiceBuilds} from './aws-service-wiring.ts';
import { IMPORTED_SERVICE_TAXONOMY } from './imported-service-taxonomy.ts';
import { services, catalogFor, type ServiceCloud } from './service-catalog.ts';
import { TERRAFORM_BLUEPRINTS } from '../terraform/blueprints/index.ts';
import { ANSIBLE_BLUEPRINTS } from '../ansible/blueprints/index.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { HYPERV_SERVICES } from './hyperv-services.ts';
import { EXIT_TARGETS } from '../multicloud/plan/dcexit/vmware-exit.ts';

export interface AddService {
  readonly id:string;
  readonly name:string;
  readonly category:string;
  readonly vendor?:string;
  readonly categories?:readonly string[];
  readonly description:string;
  readonly terraform:readonly Blueprint[];
  readonly ansible:readonly Blueprint[];
  readonly native:readonly string[];
  readonly snapshot?:string;
  readonly entryGuidance?:ServiceEntryGuidance;
  readonly availability?:ServiceAvailability;
  readonly setupAliasOf?:string;
  readonly runtimeApi?:{readonly setupService:string;readonly message:string;readonly reference:string;readonly setupEngine?:'terraform'|'ansible'|'cloudformation';readonly setupBlueprint?:string};
}
const allAnsible=ANSIBLE_BLUEPRINTS.flatMap(group=>group.blueprints);
const cache=new Map<string,readonly AddService[]>();
const cloudOf=(platform:string):ServiceCloud|undefined=>['aws','azure','google','oci'].includes(platform)?platform as ServiceCloud:undefined;
const privateMatch:Readonly<Record<string,RegExp>>={
  power:/^mod_community_general_aix_/,
  sparc:/^mod_community_general_solaris_zone$/,
  physical:/^mod_community_general_(?:redfish_|ipmi_)/,
  xen:/^mod_community_general_xenserver_/,
  kvm:/^mod_community_libvirt_/,
  proxmox:/^(?:mod_community_proxmox_|pc_proxmox_)/,
  openstack:/^(?:mod_openstack_cloud_|pc_openstack_)/,
  olvm:/^(?:mod_ovirt_ovirt_|pc_ovirt_)/,
  openshift:/^mod_(?:kubevirt_core_|kubernetes_core_|community_okd_)/,
  harvester:/^mod_(?:kubevirt_core_|kubernetes_core_)/,
};




function cloudServices(cloud:ServiceCloud):AddService[]{
  const source=services(cloud);
  const shortNames:Readonly<Record<string,string>>={'amazon-elastic-compute-cloud':'Amazon EC2 — Elastic Compute Cloud','amazon-simple-storage-service':'Amazon S3 — Simple Storage Service','amazon-relational-database-service':'Amazon RDS — Relational Database Service','amazon-virtual-private-cloud':'Amazon VPC — Virtual Private Cloud'};
  const rows=source.map(service=>({id:service.id,name:shortNames[service.id]??service.name,category:String(service.category),description:service.description??service.note??'',terraform:[] as Blueprint[],ansible:[] as Blueprint[],native:[...(service.cloudformation??[]),...(service.arm??[])],snapshot:catalogFor(cloud).fetched}));
  const shared={id:'shared-platform-components',name:'Account and shared platform components',category:'management-governance',description:'Supporting configurations and integrations that span provider services.',terraform:[] as Blueprint[],ansible:[] as Blueprint[],native:[] as string[],snapshot:catalogFor(cloud).fetched};
  const normalize=(text:string)=>text.toLowerCase().replace(/[^a-z0-9]/g,'');
  const strip=(text:string)=>text.replace(/^(?:aws_|azurerm_|google_|oci_|gcp_)/,'').replace(/^azure_rm_/,'');
  const aliases=source.map(service=>new Set([
    normalize(service.id),normalize(service.name),...(service.aka??[]).map(normalize),
    ...service.terraform.map(type=>normalize(strip(type))),
    ...service.terraform.map(type=>normalize(strip(type).split('_')[0]!)).filter(value=>value.length>=3&&!['core','storage','network','compute','identity','folder','project','organization'].includes(value)),
  ]));
  const byResource=(type:string)=>source.findIndex(service=>service.terraform.includes(type));
  const preferred:(readonly [RegExp,string])[]=cloud==='aws'?[
    [/^(?:ec2_vpc|vpc)/,'aws_vpc'],[/^(?:ec2|ami)/,'aws_instance'],[/^s3/,'aws_s3_bucket'],[/^rds/,'aws_db_instance'],[/^dynamodb/,'aws_dynamodb_table'],[/^sns/,'aws_sns_topic'],[/^sqs/,'aws_sqs_queue'],[/^lambda/,'aws_lambda_function'],[/^eks/,'aws_eks_cluster'],[/^ecs/,'aws_ecs_cluster'],[/^(?:elb|alb|nlb)/,'aws_lb'],[/^cloudwatch/,'aws_cloudwatch_metric_alarm'],[/^iam/,'aws_iam_role'],[/^route53/,'aws_route53_zone'],
  ]:cloud==='azure'?[
    [/^(?:vm_|vmss|azure_rm_virtualmachine|azure_rm_availability)/,'azurerm_linux_virtual_machine'],[/^(?:vnet|azure_rm_virtualnetwork|azure_rm_subnet)/,'azurerm_virtual_network'],[/^(?:storage|azure_rm_storage)/,'azurerm_storage_account'],[/^(?:sql|azure_rm_sql)/,'azurerm_mssql_server'],[/^(?:app_service|azure_rm_webapp)/,'azurerm_linux_web_app'],[/^(?:aks|azure_rm_aks)/,'azurerm_kubernetes_cluster'],
  ]:cloud==='google'?[
    [/^gce/,'google_compute_instance'],[/^gcs/,'google_storage_bucket'],[/^gke/,'google_container_cluster'],[/^cloud_sql/,'google_sql_database_instance'],
  ]:[
    [/^(?:compute|oci_compute)/,'oci_core_instance'],[/^(?:object_bucket|oci_objectstorage)/,'oci_objectstorage_bucket'],[/^(?:vcn|oci_network)/,'oci_core_vcn'],[/^(?:autonomous_database|oci_database_autonomous)/,'oci_database_autonomous_database'],[/^oke/,'oci_containerengine_cluster'],
  ];
  const bind=(blueprint:Blueprint,method:'terraform'|'ansible')=>{
    const targets=new Set<number>();
    for(const type of blueprint.emits){const index=byResource(type);if(index>=0)targets.add(index);}
    if(blueprint.id.startsWith('res_')){const index=byResource(blueprint.id.slice(4));if(index>=0)targets.add(index);}
    if(targets.size===0){
      const names=[blueprint.id,...blueprint.emits.map(type=>type.split('.').at(-1)!)].map(name=>name.replace(/^mod_[^_]+_[^_]+_/,'').replace(/^(?:awsmod_|azmod_|gcpmod_|ocimod_)/,''));
      for(const [pattern,resource] of preferred)if(names.some(name=>pattern.test(name))){const index=byResource(resource);if(index>=0)targets.add(index);}
      if(targets.size===0){
        const values=names.map(name=>normalize(strip(name)));
        let best=0,index=-1;
        aliases.forEach((names,i)=>{for(const alias of names)if(alias.length>=3&&values.some(value=>value===alias||value.startsWith(alias))&&alias.length>best){best=alias.length;index=i;}});
        if(index>=0)targets.add(index);
      }
    }
    if(!targets.size)shared[method].push(blueprint);else for(const index of targets)rows[index]![method].push(blueprint);
  };
  for(const blueprint of TERRAFORM_BLUEPRINTS.find(group=>group.target===cloud)?.blueprints??[])bind(blueprint,'terraform');
  for(const blueprint of ANSIBLE_BLUEPRINTS.find(group=>group.target===cloud)?.blueprints??[])bind(blueprint,'ansible');
  // Public product names and provider API namespaces are different catalog entries.
  // Expose the same real definitions under the public product as well.
  const productLinks:Readonly<Record<string,RegExp>>=cloud==='azure'?{
    'virtual-machines':/virtual_machine|virtualmachine|^vm_/, 'azure-sql-database':/mssql|sql_db|azure_rm_sql/,
    'azure-kubernetes-service-aks':/kubernetes_cluster|azure_rm_aks|^aks_/,
  }:cloud==='google'?{
    'compute-engine':/google_compute_|gcp_compute_|^gce_/, 'cloud-sql':/google_sql_|gcp_sql_|^cloud_sql_/,
    'cloud-storage':/google_storage_|gcp_storage_|^gcs_/,
  }:cloud==='oci'?{
    'compute-virtual-machine':/^res_oci_core_instance|oci_compute_.*instance|^compute_instance/,
    'cloud-infrastructure-kubernetes-engine-oke':/containerengine|oke_cluster/,
  }:{};
  for(const [id,pattern] of Object.entries(productLinks)){
    const row=rows.find(row=>row.id===id);if(!row)continue;
    for(const method of ['terraform','ansible'] as const){
      const all=method==='terraform'?TERRAFORM_BLUEPRINTS.find(group=>group.target===cloud)?.blueprints:ANSIBLE_BLUEPRINTS.find(group=>group.target===cloud)?.blueprints;
      for(const blueprint of all??[])if(pattern.test(blueprint.id+' '+blueprint.emits.join(' '))&&!row[method].includes(blueprint))row[method].push(blueprint);
    }
  }
  if(shared.terraform.length||shared.ansible.length)rows.push(shared);
  const primaryBuilds:Readonly<Record<string,string>>={
    'amazon-elastic-compute-cloud':'aws_ec2_instance','amazon-simple-storage-service':'res_aws_s3_bucket',
    'virtual-machines':'azure_module_vm','cloud-sql':'res_google_sql_database_instance','cloud-storage':'res_google_storage_bucket',
    'compute-virtual-machine':'res_oci_core_instance',
  };
  for(const row of rows)row.terraform.sort((a,b)=>{
    const score=(blueprint:Blueprint)=>blueprint.id===primaryBuilds[row.id]?-100:/mig_|estate/.test(blueprint.id)?100:blueprint.id.startsWith('res_')?10:0;
    return score(a)-score(b);
  });
  return rows;
}


/** Merge taxonomy labels without dropping or cloning original build definitions. */
function applyTaxonomy(platform:string,rows:AddService[]):AddService[]{
  const entries=IMPORTED_SERVICE_TAXONOMY[platform as keyof typeof IMPORTED_SERVICE_TAXONOMY];
  if(!entries)return rows;
  const normalize=(value:string)=>value.toLowerCase().replace(/\([^)]*\)/g,'').replace(/^(?:amazon|aws|microsoft azure|azure|google cloud|google|vmware|red hat)\s+/,'').replace(/[^a-z0-9]/g,'');
  const aliases:Record<string,string>={ec2:'elasticcomputecloud',s3:'simplestorageservice',rds:'relationaldatabaseservice',vpc:'virtualprivatecloud'};
  const key=(value:string)=>{const normalized=normalize(value.split(' — ')[0]!);return aliases[normalized]??normalized;};
  const groups=new Map<string,{name:string;categories:string[];description?:string}>();
  for(const entry of entries){if(/^(?:Terraform|Ansible)\b/i.test(entry.name))continue;const id=key(('vendor' in entry?entry.vendor+' ':'')+entry.name);const group=groups.get(id)??{name:('vendor' in entry?entry.vendor+' — ':'')+entry.name,categories:[],description:'description' in entry?entry.description+('automationDriver' in entry?' Reference automation: '+entry.automationDriver:''):undefined};if(!group.categories.includes(entry.category))group.categories.push(entry.category);groups.set(id,group);}
  for(const [id,group] of groups){
    const matches=rows.filter(row=>key(row.name)===id||key(row.id.replace(/-/g,' '))===id);
    if(matches.length){for(const row of matches){const index=rows.indexOf(row);rows[index]={...row,category:group.categories[0]!,categories:group.categories};}}
    else rows.push({id:'taxonomy:'+id,name:group.name,category:group.categories[0]!,categories:group.categories,description:group.description??'Listed in the supplied service catalog. A native build definition is not yet mapped.',terraform:[],ansible:[],native:[]});
  }
  return rows;
}

/** Every definition comes directly from the existing Terraform/Ansible systems. */
export function addServicesFor(platform:string):readonly AddService[]{
  const key=platform==='vcf'?'vmware':platform;
  if(!['vmware','vsphere'].includes(key)&&!EXIT_TARGETS.some(target=>target.id===key)&&!TERRAFORM_BLUEPRINTS.some(group=>group.target===key)&&!ANSIBLE_BLUEPRINTS.some(group=>group.target===key))return [];
  const cached=cache.get(key);if(cached)return cached;
  const cloud=cloudOf(key);
  const tfTargets=cloud?[cloud]:key==='vmware'?['vcf','vsphere']:key==='vmware-cloud'?['vsphere']:[key];
  const terraform=TERRAFORM_BLUEPRINTS.filter(group=>tfTargets.includes(group.target)).flatMap(group=>group.blueprints);
  if(key==='azure-local')terraform.push(...(TERRAFORM_BLUEPRINTS.find(group=>group.target==='azure')?.blueprints??[]).filter(blueprint=>blueprint.emits.some(type=>type.startsWith('azurerm_stack_hci_'))));
  const rows:AddService[]=cloud?cloudServices(cloud):terraform.map(blueprint=>({id:'tf:'+blueprint.id,name:blueprint.label,category:blueprint.group??'Platform services',description:blueprint.description,terraform:[blueprint],ansible:[],native:[],...(cloud?{snapshot:catalogFor(cloud).fetched}:{})}));
  const group=ANSIBLE_BLUEPRINTS.find(group=>group.target===(key==='vmware'||key==='vmware-cloud'?'vsphere':key));
  const ansible=key==='hyperv'?HYPERV_SERVICES:(group?.blueprints??allAnsible.filter(blueprint=>privateMatch[key]?.test(blueprint.id)));
  if(!cloud)rows.push(...ansible.map(blueprint=>({id:'ansible:'+blueprint.id,name:blueprint.label,category:blueprint.group??'Platform services',description:blueprint.description,terraform:[],ansible:[blueprint],native:[]})));
  const merged=applyTaxonomy(key,rows);
  if(key==='aws'){
    const accountManagement=merged.find(row=>row.id==='aws-account-management');
    if(accountManagement)merged[merged.indexOf(accountManagement)]={...accountManagement,description:'Manage contact details and opt-in Region availability for existing accounts. Creating an AWS Organizations account is a separate workflow.',terraform:[AWS_ACCOUNT_REGION_SERVICE,...accountManagement.terraform]};
    const macie = merged.find(row => row.id === 'amazon-macie');
    if (macie) merged[merged.indexOf(macie)] = { ...macie, terraform: [AWS_MACIE_SERVICE, ...macie.terraform] };
    const lustre = merged.find(row => row.id === 'taxonomy:fsxforlustre');
    if (lustre) merged[merged.indexOf(lustre)] = { ...lustre, terraform: [AWS_FSX_LUSTRE_SERVICE, ...lustre.terraform] };
    const openZfs = merged.find(row => row.id === 'taxonomy:fsxforopenzfs');
    if (openZfs) merged[merged.indexOf(openZfs)] = { ...openZfs, terraform: [AWS_FSX_OPENZFS_SERVICE, ...openZfs.terraform] };
    const emailService = merged.find(row => row.id === 'amazon-simple-email-service');
    if (emailService) merged[merged.indexOf(emailService)] = { ...emailService, terraform: [AWS_SES_SERVICE, ...emailService.terraform] };
    const redshiftServerless = merged.find(row => row.id === 'redshift-serverless');
    if (redshiftServerless) merged[merged.indexOf(redshiftServerless)] = { ...redshiftServerless, terraform: [AWS_REDSHIFT_SERVERLESS_SERVICE, ...redshiftServerless.terraform] };
    const serverlessSearch = merged.find(row => row.id === 'taxonomy:opensearchserverless');
    if (serverlessSearch) merged[merged.indexOf(serverlessSearch)] = { ...serverlessSearch, terraform: [AWS_OPENSEARCH_SERVERLESS_SERVICE, ...serverlessSearch.terraform] };
    const codePipeline = merged.find(row => row.id === 'aws-codepipeline');
    if (codePipeline) merged[merged.indexOf(codePipeline)] = { ...codePipeline, terraform: [AWS_CODEPIPELINE_SERVICE, ...codePipeline.terraform] };
    const cloudMap = merged.find(row => row.id === 'aws-cloud-map');
    if (cloudMap) merged[merged.indexOf(cloudMap)] = { ...cloudMap, terraform: [AWS_CLOUDMAP_SERVICE, ...cloudMap.terraform] };
    const batch = merged.find(row => row.id === 'aws-batch');
    if (batch) merged[merged.indexOf(batch)] = { ...batch, terraform: [AWS_BATCH_SERVICE, ...batch.terraform] };
    const securityHub = merged.find(row => row.id === 'aws-security-hub');
    if (securityHub) merged[merged.indexOf(securityHub)] = { ...securityHub, terraform: [AWS_SECURITYHUB_SERVICE, ...securityHub.terraform] };
    const inspector = merged.find(row => row.id === 'amazon-inspector');
    if (inspector) merged[merged.indexOf(inspector)] = { ...inspector, terraform: [AWS_INSPECTOR_SERVICE, ...inspector.terraform] };
    const cognito = merged.find(row => row.id === 'amazon-cognito');
    if (cognito) merged[merged.indexOf(cognito)] = { ...cognito, terraform: [AWS_COGNITO_SERVICE, ...cognito.terraform] };
    const dataSync = merged.find(row => row.id === 'aws-datasync');
    if (dataSync) merged[merged.indexOf(dataSync)] = { ...dataSync, terraform: [AWS_DATASYNC_SERVICE, AWS_DATASYNC_NFS_SERVICE, AWS_DATASYNC_EFS_SERVICE, AWS_DATASYNC_SMB_SERVICE, AWS_DATASYNC_FSX_WINDOWS_SERVICE, ...dataSync.terraform] };
    const mgn = merged.find(row => row.id === 'aws-application-migration-service');
    if (mgn) merged[merged.indexOf(mgn)] = { ...mgn, terraform: [AWS_MGN_SERVICE, AWS_MGN_CUTOVER_SERVICE, AWS_MGN_BOOTSTRAP_SERVICE, ...mgn.terraform] };
    const discoverySummary=merged.find(row=>row.id==='aws-application-discovery-service');
    if(discoverySummary)merged[merged.indexOf(discoverySummary)]={...discoverySummary,terraform:[AWS_DISCOVERY_SUMMARY_SERVICE,...discoverySummary.terraform]};
    const orchestratorInspect=merged.find(row=>row.id==='aws-migration-hub-orchestrator');
    if(orchestratorInspect)merged[merged.indexOf(orchestratorInspect)]={...orchestratorInspect,terraform:[AWS_ORCHESTRATOR_INSPECT_SERVICE,...orchestratorInspect.terraform]};
    const sageMaker=merged.find(row=>row.id==='amazon-sagemaker-ai');
    if(sageMaker)merged[merged.indexOf(sageMaker)]={...sageMaker,terraform:[AWS_SAGEMAKER_SERVICE,...sageMaker.terraform]};
    const eksIdentity=merged.find(row=>row.id==='amazon-elastic-kubernetes-service');
    const instanceConnect=merged.find(row=>row.id==='aws-ec2-instance-connect');
    const ivs=merged.find(row=>row.id==='amazon-interactive-video-service');
    const ivsChat=merged.find(row=>row.id==='amazon-ivs-chat');
    const video=merged.find(row=>row.id==='amazon-kinesis-video-streams');
    if(video)merged[merged.indexOf(video)]={...video,terraform:[AWS_KINESIS_VIDEO_SERVICE,AWS_WEBRTC_SERVICE,AWS_WEBRTC_STORAGE_SERVICE,...video.terraform]};
    if(ivsChat)merged[merged.indexOf(ivsChat)]={...ivsChat,terraform:[AWS_IVS_CHAT_SERVICE,...ivsChat.terraform]};
    if(ivs)merged[merged.indexOf(ivs)]={...ivs,terraform:[AWS_IVS_SERVICE,...ivs.terraform]};
    const ivsRealtime=merged.find(row=>row.id==='amazon-interactive-video-service-realtime');
    if(ivsRealtime&&ivs){
      // Real-time stages are not low-latency channels. Reuse only their actual registry resources.
      const realtimeTypes=new Set(['AWS::IVS::Stage','AWS::IVS::StorageConfiguration','AWS::IVS::IngestConfiguration','AWS::IVS::PublicKey']);
      merged[merged.indexOf(ivsRealtime)]={...ivsRealtime,native:[...new Set([...ivsRealtime.native,...ivs.native.filter(type=>realtimeTypes.has(type))])]};
    }
    if(instanceConnect)merged[merged.indexOf(instanceConnect)]={...instanceConnect,terraform:[AWS_INSTANCE_CONNECT_SERVICE,...instanceConnect.terraform]};
    if(eksIdentity)merged[merged.indexOf(eksIdentity)]={...eksIdentity,terraform:[...eksIdentity.terraform.filter(form=>form.id.startsWith('aws_service_')),AWS_EKS_POD_IDENTITY_SERVICE,...eksIdentity.terraform.filter(form=>!form.id.startsWith('aws_service_'))]};
    const athena = merged.find(row => row.id === 'amazon-athena');
    if (athena) merged[merged.indexOf(athena)] = { ...athena, terraform: [AWS_ATHENA_SERVICE, ...athena.terraform] };
    const codeBuild = merged.find(row => row.id === 'aws-codebuild');
    if (codeBuild) merged[merged.indexOf(codeBuild)] = { ...codeBuild, terraform: [AWS_CODEBUILD_SERVICE, ...codeBuild.terraform] };
    const guardDuty = merged.find(row => row.id === 'amazon-guardduty');
    if (guardDuty) merged[merged.indexOf(guardDuty)] = { ...guardDuty, terraform: [AWS_GUARDDUTY_SERVICE, ...guardDuty.terraform] };
    const budgets = merged.find(row => row.id === 'aws-budgets');
    if (budgets) merged[merged.indexOf(budgets)] = { ...budgets, terraform: [AWS_BUDGETS_SERVICE, ...budgets.terraform] };
    const accessAnalyzer = merged.find(row => row.id === 'taxonomy:iamaccessanalyzer');
    if (accessAnalyzer) merged[merged.indexOf(accessAnalyzer)] = { ...accessAnalyzer, terraform: [AWS_ACCESS_ANALYZER_SERVICE, ...accessAnalyzer.terraform] };
    const prometheus = merged.find(row => row.id === 'amazon-managed-service-for-prometheus');
    if (prometheus) merged[merged.indexOf(prometheus)] = { ...prometheus, terraform: [AWS_PROMETHEUS_SERVICE, ...prometheus.terraform] };
    const runner = merged.find(row => row.id === 'aws-app-runner');
    if (runner) merged[merged.indexOf(runner)] = { ...runner, terraform: [AWS_APPRUNNER_SERVICE, ...runner.terraform] };
    for (let index = 0; index < merged.length; index++) {
      const row = merged[index]!, availability = AWS_SERVICE_AVAILABILITY[row.id];
      if (availability) merged[index] = { ...row, availability };
    }
    const identityCenter = merged.find(row => row.id === 'aws-iam-identity-center');
    if (identityCenter) merged[merged.indexOf(identityCenter)] = { ...identityCenter, terraform: [AWS_IDENTITY_CENTER_SERVICE, ...identityCenter.terraform] };
    const appConfig = merged.find(row => row.id === 'aws-appconfig');
    if (appConfig) merged[merged.indexOf(appConfig)] = { ...appConfig, terraform: [AWS_APPCONFIG_SERVICE, ...appConfig.terraform] };
    const configService = merged.find(row => row.id === 'aws-config');
    if (configService) merged[merged.indexOf(configService)] = { ...configService, terraform: [AWS_CONFIG_SERVICE, ...configService.terraform] };
    const proxy = merged.find(row => row.id === 'taxonomy:rdsproxy');
    if (proxy) merged[merged.indexOf(proxy)] = { ...proxy, terraform: [AWS_RDS_PROXY_SERVICE, ...proxy.terraform] };
    const aurora = merged.find(row => row.id === 'amazon-aurora');
    if (aurora) merged[merged.indexOf(aurora)] = { ...aurora, terraform: [AWS_AURORA_SERVICE, ...aurora.terraform] };
    const endpoint = merged.find(row => row.id === 'taxonomy:privatelink');
    if (endpoint) merged[merged.indexOf(endpoint)] = { ...endpoint, terraform: [AWS_ENDPOINT_SERVICE, ...endpoint.terraform] };
    const edge = merged.find(row => row.id === 'amazon-cloudfront');
    if (edge) merged[merged.indexOf(edge)] = { ...edge, terraform: [AWS_CLOUDFRONT_SERVICE, AWS_CLOUDFRONT_KVS_SERVICE, ...edge.terraform] };
    const stream = merged.find(row => row.id === 'taxonomy:kinesisdatastreams');
    if (stream) merged[merged.indexOf(stream)] = { ...stream, terraform: [AWS_KINESIS_SERVICE, ...stream.terraform] };
    const parameter = merged.find(row => row.id === 'taxonomy:systemsmanagerparameterstore');
    if (parameter) merged[merged.indexOf(parameter)] = { ...parameter, terraform: [AWS_PARAMETER_SERVICE, ...parameter.terraform] };
    const waf = merged.find(row => row.id === 'aws-wafv2');
    if (waf) merged[merged.indexOf(waf)] = { ...waf, terraform: [AWS_WAF_SERVICE, ...waf.terraform] };
    const trail = merged.find(row => row.id === 'aws-cloudtrail');
    if (trail) merged[merged.indexOf(trail)] = { ...trail, terraform: [AWS_CLOUDTRAIL_SERVICE, ...trail.terraform] };
    const cacheService = merged.find(row => row.id === 'amazon-elasticache');
    if (cacheService) merged[merged.indexOf(cacheService)] = { ...cacheService, terraform: [AWS_ELASTICACHE_SERVICE, AWS_ELASTICACHE_SERVERLESS_SERVICE, AWS_ELASTICACHE_SHARDED_SERVICE, ...cacheService.terraform] };
    const scaling = merged.find(row => row.id === 'amazon-ec2-auto-scaling');
    if (scaling) merged[merged.indexOf(scaling)] = { ...scaling, terraform: [AWS_AUTOSCALING_SERVICE, ...scaling.terraform] };
    const applicationScaling=merged.find(row=>row.id==='application-auto-scaling');
    if(applicationScaling)merged[merged.indexOf(applicationScaling)]={...applicationScaling,terraform:[AWS_ECS_SCALING_SERVICE,...applicationScaling.terraform]};
    const combinedScaling=merged.find(row=>row.id==='taxonomy:autoscaling');
    if(combinedScaling)merged[merged.indexOf(combinedScaling)]={...combinedScaling,terraform:[AWS_AUTOSCALING_SERVICE,AWS_ECS_SCALING_SERVICE,...combinedScaling.terraform]};
    const ecsApp = merged.find(row => row.id === 'amazon-elastic-container-service');
    if (ecsApp) merged[merged.indexOf(ecsApp)] = { ...ecsApp, terraform: [AWS_ECS_APP_SERVICE,AWS_ECS_SCALING_SERVICE, ...ecsApp.terraform] };
    const backup = merged.find(row => row.id === 'aws-backup');
    if (backup) merged[merged.indexOf(backup)] = { ...backup, terraform: [AWS_BACKUP_SERVICE, ...backup.terraform] };
    const acm = merged.find(row => row.id === 'aws-certificate-manager');
    if (acm) merged[merged.indexOf(acm)] = { ...acm, terraform: [AWS_ACM_SERVICE, ...acm.terraform] };
    const steps = merged.find(row => row.id === 'aws-step-functions');
    if (steps) merged[merged.indexOf(steps)] = { ...steps, terraform: [AWS_STEPFUNCTIONS_SERVICE, ...steps.terraform] };
    const events = merged.find(row => row.id === 'amazon-eventbridge');
    if (events) merged[merged.indexOf(events)] = { ...events, terraform: [AWS_EVENTBRIDGE_SERVICE, ...events.terraform] };
    const scheduler=merged.find(row=>row.id==='amazon-eventbridge-scheduler');
    if(scheduler)merged[merged.indexOf(scheduler)]={...scheduler,terraform:[AWS_SCHEDULER_SERVICE,...scheduler.terraform]};
    const pipes=merged.find(row=>row.id==='amazon-eventbridge-pipes');
    if(pipes)merged[merged.indexOf(pipes)]={...pipes,terraform:[AWS_PIPES_SERVICE,...pipes.terraform]};
    const provisionedWarehouse=merged.find(row=>row.id==='amazon-redshift');
    if(provisionedWarehouse)merged[merged.indexOf(provisionedWarehouse)]={...provisionedWarehouse,terraform:[AWS_REDSHIFT_PROVISIONED_SERVICE,...provisionedWarehouse.terraform]};
    const disasterRecovery=merged.find(row=>row.id==='aws-elastic-disaster-recovery');
    if(disasterRecovery)merged[merged.indexOf(disasterRecovery)]={...disasterRecovery,terraform:[AWS_DRS_SERVICE,...disasterRecovery.terraform]};
    const directConnect=merged.find(row=>row.id==='aws-direct-connect');
    if(directConnect)merged[merged.indexOf(directConnect)]={...directConnect,terraform:[AWS_DIRECTCONNECT_SERVICE,...directConnect.terraform]};
    const cloudWan=merged.find(row=>row.id==='aws-cloud-wan');
    if(cloudWan)merged[merged.indexOf(cloudWan)]={...cloudWan,terraform:[AWS_CLOUDWAN_SERVICE,...cloudWan.terraform]};
    const storageGateway=merged.find(row=>row.id==='aws-storage-gateway');
    if(storageGateway)merged[merged.indexOf(storageGateway)]={...storageGateway,terraform:[AWS_STORAGEGATEWAY_SERVICE,...storageGateway.terraform]};
    const mwaa=merged.find(row=>row.id==='amazon-mwaa');
    if(mwaa)merged[merged.indexOf(mwaa)]={...mwaa,terraform:[AWS_MWAA_SERVICE,...mwaa.terraform]};
    const appFlow=merged.find(row=>row.id==='amazon-appflow');
    if(appFlow)merged[merged.indexOf(appFlow)]={...appFlow,terraform:[AWS_APPFLOW_SERVICE,...appFlow.terraform]};
    const dsql=merged.find(row=>row.id==='amazon-aurora-dsql');
    if(dsql)merged[merged.indexOf(dsql)]={...dsql,terraform:[AWS_DSQL_SERVICE,AWS_DSQL_MULTIREGION_SERVICE,...dsql.terraform]};
    const dlm=merged.find(service=>service.id==='amazon-data-lifecycle-manager');
    if(dlm)merged[merged.indexOf(dlm)]={...dlm,terraform:[AWS_DLM_SERVICE,...dlm.terraform]};
    const detective=merged.find(service=>service.id==='amazon-detective');
    if(detective)merged[merged.indexOf(detective)]={...detective,terraform:[AWS_DETECTIVE_SERVICE,...detective.terraform]};
    const networkMonitor=merged.find(service=>service.id==='amazon-cloudwatch-network-monitor');
    if(networkMonitor)merged[merged.indexOf(networkMonitor)]={...networkMonitor,terraform:[AWS_NETWORKMONITOR_SERVICE,...networkMonitor.terraform]};
    const keyValueStore=merged.find(service=>service.id==='amazon-cloudfront-keyvaluestore');
    if(keyValueStore)merged[merged.indexOf(keyValueStore)]={...keyValueStore,terraform:[AWS_CLOUDFRONT_KVS_SERVICE,...keyValueStore.terraform]};
    const applicationInsights=merged.find(service=>service.id==='amazon-cloudwatch-application-insights');
    if(applicationInsights)merged[merged.indexOf(applicationInsights)]={...applicationInsights,terraform:[AWS_APPINSIGHTS_SERVICE,...applicationInsights.terraform]};
    const federatedIdentity=merged.find(service=>service.id==='amazon-cognito-identity');
    if(federatedIdentity)merged[merged.indexOf(federatedIdentity)]={...federatedIdentity,terraform:[AWS_COGNITO_IDENTITY_SERVICE,...federatedIdentity.terraform]};
    const privateCa=merged.find(service=>service.id==='aws-private-certificate-authority');
    if(privateCa)merged[merged.indexOf(privateCa)]={...privateCa,terraform:[AWS_PRIVATECA_SERVICE,...privateCa.terraform]};
    const recycleBin=merged.find(service=>service.id==='amazon-recycle-bin');
    const profiler=merged.find(service=>service.id==='amazon-codeguru-profiler');
    if(profiler)merged[merged.indexOf(profiler)]={...profiler,terraform:[AWS_PROFILER_SERVICE,...profiler.terraform]};
    const swf=merged.find(service=>service.id==='amazon-simple-workflow-service');
    if(swf)merged[merged.indexOf(swf)]={...swf,terraform:[AWS_SWF_SERVICE,...swf.terraform]};
    const licenseManager=merged.find(service=>service.id==='aws-license-manager');
    if(licenseManager)merged[merged.indexOf(licenseManager)]={...licenseManager,terraform:[AWS_LICENSEMANAGER_SERVICE,...licenseManager.terraform]};
    for(const id of ['taxonomy:costanomalydetection','aws-cost-explorer']){
      const anomaly=merged.find(service=>service.id===id);
      if(anomaly)merged[merged.indexOf(anomaly)]={...anomaly,terraform:[AWS_COST_ANOMALY_SERVICE,...anomaly.terraform]};
    }
    const quotas=merged.find(service=>service.id==='service-quotas');
    if(quotas)merged[merged.indexOf(quotas)]={...quotas,terraform:[AWS_QUOTA_SERVICE,...quotas.terraform]};
    const serviceCatalog=merged.find(service=>service.id==='aws-service-catalog');
    if(serviceCatalog)merged[merged.indexOf(serviceCatalog)]={...serviceCatalog,terraform:[AWS_SERVICECATALOG_SERVICE,...serviceCatalog.terraform]};
    const costHub=merged.find(service=>service.id==='cost-optimization-hub');
    if(costHub)merged[merged.indexOf(costHub)]={...costHub,terraform:[AWS_COSTHUB_ENROLLMENT_SERVICE,AWS_COSTHUB_DELEGATE_SERVICE,AWS_COSTHUB_SERVICE,...costHub.terraform]};
    const health=merged.find(service=>service.id==='aws-health');
    const sustainability=merged.find(service=>service.id==='aws-sustainability');
    const securityir=merged.find(service=>service.id==='aws-security-incident-response');
    const cloudDirectory=merged.find(service=>service.id==='amazon-cloud-directory');
    const polly=merged.find(service=>service.id==='amazon-polly');
    const medical=merged.find(service=>service.id==='amazon-comprehend-medical');
    if(medical)merged[merged.indexOf(medical)]={...medical,terraform:[AWS_COMPREHENDMEDICAL_SERVICE,...medical.terraform]};
    if(polly)merged[merged.indexOf(polly)]={...polly,terraform:[AWS_POLLY_SERVICE,...polly.terraform]};
    if(cloudDirectory)merged[merged.indexOf(cloudDirectory)]={...cloudDirectory,terraform:[AWS_CLOUDDIRECTORY_SERVICE,AWS_CLOUDDIRECTORY_SCHEMA_SERVICE,...cloudDirectory.terraform]};
    if(securityir)merged[merged.indexOf(securityir)]={...securityir,terraform:[AWS_SECURITYIR_SERVICE,...securityir.terraform]};
    if(sustainability)merged[merged.indexOf(sustainability)]={...sustainability,terraform:[AWS_SUSTAINABILITY_SERVICE,...sustainability.terraform]};
    if(health)merged[merged.indexOf(health)]={...health,terraform:[AWS_HEALTH_SERVICE,...health.terraform]};
    for(const id of ['aws-resource-groups-tagging-api','tag-editor','taxonomy:resourcegroupstageditor']){
      const tags=merged.find(service=>service.id===id);
      if(tags)merged[merged.indexOf(tags)]={...tags,terraform:[...tags.terraform,AWS_TAGGING_SERVICE]};
    }
    const ram=merged.find(service=>service.id==='aws-resource-access-manager');
    if(ram)merged[merged.indexOf(ram)]={...ram,terraform:[AWS_RAM_SERVICE,...ram.terraform]};
    if(recycleBin)merged[merged.indexOf(recycleBin)]={...recycleBin,terraform:[AWS_RBIN_SERVICE,...recycleBin.terraform]};
    const codeArtifact=merged.find(service=>service.id==='aws-codeartifact');
    if(codeArtifact)merged[merged.indexOf(codeArtifact)]={...codeArtifact,terraform:[AWS_CODEARTIFACT_SERVICE,...codeArtifact.terraform]};
    const resourceExplorer=merged.find(service=>service.id==='aws-resource-explorer');
    if(resourceExplorer)merged[merged.indexOf(resourceExplorer)]={...resourceExplorer,terraform:[AWS_RESOURCE_EXPLORER_SERVICE,...resourceExplorer.terraform]};
    const computeOptimizer=merged.find(service=>service.id==='aws-compute-optimizer');
    if(computeOptimizer)merged[merged.indexOf(computeOptimizer)]={...computeOptimizer,terraform:[AWS_COMPUTEOPTIMIZER_SERVICE,...computeOptimizer.terraform]};
    const codeConnections=merged.find(service=>service.id==='aws-codeconnections');
    if(codeConnections)merged[merged.indexOf(codeConnections)]={...codeConnections,terraform:[AWS_CODECONNECTIONS_SERVICE,...codeConnections.terraform]};
    const internetMonitor=merged.find(service=>service.id==='amazon-cloudwatch-internet-monitor');
    if(internetMonitor)merged[merged.indexOf(internetMonitor)]={...internetMonitor,terraform:[AWS_INTERNETMONITOR_SERVICE,...internetMonitor.terraform]};
    const eks = merged.find(row => row.id === 'amazon-elastic-kubernetes-service');
    if (eks) merged[merged.indexOf(eks)] = { ...eks, terraform: [AWS_EKS_SERVICE, ...eks.terraform] };
    const api = merged.find(row => row.id === 'amazon-api-gateway');
    if (api) merged[merged.indexOf(api)] = { ...api, terraform: [AWS_API_SERVICE, AWS_PRIVATE_API_SERVICE, ...api.terraform] };
    const elb = merged.find(row => row.id === 'elastic-load-balancing');
    if (elb) merged[merged.indexOf(elb)] = { ...elb, terraform: [AWS_ALB_SERVICE, AWS_NLB_SERVICE, ...elb.terraform] };
    const ebs = merged.find(row => row.id === 'amazon-elastic-block-store');
    if (ebs) merged[merged.indexOf(ebs)] = { ...ebs, terraform: [AWS_EBS_SERVICE, ...ebs.terraform] };
    const efs = merged.find(row => row.id === 'amazon-elastic-file-system');
    if (efs) merged[merged.indexOf(efs)] = { ...efs, terraform: [AWS_EFS_SERVICE, ...efs.terraform],ansible:efs.ansible.map(b=>withEfsExpert(b,b.id.replace('mod_community_aws_','community.aws.'))) };
    for(const [id,form] of [['amazon-simple-queue-service',AWS_SQS_SERVICE],['amazon-simple-notification-service',AWS_SNS_SERVICE],['amazon-dynamodb',AWS_DYNAMODB_SERVICE],['amazon-elastic-container-registry',AWS_ECR_SERVICE],['aws-secrets-manager',AWS_SECRETS_SERVICE],['aws-key-management-service',AWS_KMS_SERVICE],['aws-identity-and-access-management',AWS_IAM_SERVICE],['amazon-cloudwatch',AWS_CLOUDWATCH_SERVICE],['amazon-cloudwatch-logs',AWS_CLOUDWATCH_LOGS_SERVICE],['amazon-route-53',AWS_ROUTE53_SERVICE],['amazon-elastic-container-service',AWS_ECS_SERVICE]] as const){const row=merged.find(row=>row.id===id);if(row)merged[merged.indexOf(row)]={...row,terraform:[form,...row.terraform]};}
    const dashboards = merged.find(row => row.id === 'amazon-cloudwatch');
    if (dashboards) merged[merged.indexOf(dashboards)] = { ...dashboards, terraform: [AWS_CLOUDWATCH_SERVICE, AWS_DASHBOARD_SERVICE, ...dashboards.terraform.filter(form => form !== AWS_CLOUDWATCH_SERVICE)] };
    const lambda=merged.find(row=>row.id==='aws-lambda');
    if(lambda)merged[merged.indexOf(lambda)]={...lambda,terraform:[AWS_LAMBDA_SERVICE,AWS_LAMBDA_SQS_SERVICE,...lambda.terraform]};
    const rds=merged.find(row=>row.id==='amazon-relational-database-service');
    if(rds)merged[merged.indexOf(rds)]={...rds,terraform:[AWS_RDS_SERVICE,AWS_RDS_SQLSERVER_SERVICE,AWS_RDS_ORACLE_SERVICE,...rds.terraform]};
    const s3=merged.find(row=>row.id==='amazon-simple-storage-service');
    if(s3)merged[merged.indexOf(s3)]={...s3,terraform:[AWS_S3_SERVICE,...s3.terraform]};
    const vpc=merged.find(row=>row.id==='amazon-virtual-private-cloud');
    const resolver=merged.find(row=>row.id==='amazon-route-53-resolver');
    if(resolver)merged[merged.indexOf(resolver)]={...resolver,terraform:[AWS_RESOLVER_SERVICE,...resolver.terraform]};
    const mq=merged.find(row=>row.id==='amazon-mq');
    if(mq)merged[merged.indexOf(mq)]={...mq,terraform:[AWS_MQ_SERVICE,...mq.terraform]};
    const docdb=merged.find(row=>row.id==='amazon-documentdb-with-mongodb-compatibility');
    if(docdb)merged[merged.indexOf(docdb)]={...docdb,terraform:[AWS_DOCDB_SERVICE,...docdb.terraform]};
    const fsxWindows=merged.find(row=>row.id==='taxonomy:fsxforwindowsfileserver');
    if(fsxWindows)merged[merged.indexOf(fsxWindows)]={...fsxWindows,terraform:[AWS_FSX_WINDOWS_SERVICE,...fsxWindows.terraform]};
    const directory=merged.find(row=>row.id==='aws-directory-service');
    if(directory)merged[merged.indexOf(directory)]={...directory,terraform:[AWS_DIRECTORY_SERVICE,...directory.terraform]};
    const directoryData=merged.find(row=>row.id==='aws-directory-service-data');
    if(directoryData)merged[merged.indexOf(directoryData)]={...directoryData,terraform:[AWS_DIRECTORY_DATA_SERVICE,...directoryData.terraform]};
    const bedrock=merged.find(row=>row.id==='amazon-bedrock');
    for(const id of ['aws-agent-registry','agent-registry-control']){
      const index=merged.findIndex(row=>row.id===id);if(index<0)continue;const row=merged[index]!;
      merged[index]={...row,category:'ai-ml',categories:[...new Set([...(row.categories??[]),'ai-ml'])],description:'Governed catalog for agents, MCP servers, skills and custom resources. Registry/RegistryRecord setup is separate from a Publisher public-discovery identity; approval and discovery do not invoke or deploy an agent. Initial native setup includes explicit authorization, approval, record destination and public identity intent controls. Other protocol/organization/sharing/migration variants require separate qualification.',...(id==='aws-agent-registry'?{native:[...new Set([...row.native,'AWS::AgentRegistry::Publisher'])]}:{})};
    }
    if(bedrock)merged[merged.indexOf(bedrock)]={...bedrock,terraform:[AWS_BEDROCK_SERVICE,...bedrock.terraform]};
    const bedrockService=merged.find(row=>row.id==='amazon-bedrock-service');
    if(bedrockService)merged[merged.indexOf(bedrockService)]={...bedrockService,category:'ai-ml',categories:[...new Set([...(bedrockService.categories??[]),'ai-ml'])],description:'Published AmazonBedrockService product/service-code label. Configure the actual Bedrock resources here; this is not a separate model host. Model availability, agreements, inference/data access and regional authorization require their own qualification. Pricing service codes, models, token types and service tiers must be reconciled independently; setup reuse does not merge or duplicate charges.'};
    const workspaces=merged.find(row=>row.id==='amazon-workspaces');
    if(workspaces)merged[merged.indexOf(workspaces)]={...workspaces,terraform:[AWS_WORKSPACES_SERVICE,...workspaces.terraform]};
    const transfer=merged.find(row=>row.id==='aws-transfer-family');
    if(transfer)merged[merged.indexOf(transfer)]={...transfer,terraform:[AWS_TRANSFER_SERVICE,AWS_TRANSFER_EFS_SERVICE,...transfer.terraform]};
    const dms=merged.find(row=>row.id==='aws-database-migration-service');
    if(dms)merged[merged.indexOf(dms)]={...dms,terraform:[AWS_DMS_SERVICE,...dms.terraform]};
    const firehose=merged.find(row=>row.id==='amazon-data-firehose');
    if(firehose)merged[merged.indexOf(firehose)]={...firehose,terraform:[AWS_FIREHOSE_SERVICE,...firehose.terraform]};
    const searchDomain=merged.find(row=>row.id==='amazon-opensearch-service');
    if(searchDomain)merged[merged.indexOf(searchDomain)]={...searchDomain,terraform:[AWS_OPENSEARCH_DOMAIN_SERVICE,...searchDomain.terraform]};
    const kafka=merged.find(row=>row.id==='amazon-managed-streaming-for-apache-kafka');
    if(kafka)merged[merged.indexOf(kafka)]={...kafka,terraform:[AWS_MSK_SERVERLESS_SERVICE,AWS_MSK_PROVISIONED_SERVICE,...kafka.terraform]};
    const grafana=merged.find(row=>row.id==='amazon-managed-grafana');
    if(grafana)merged[merged.indexOf(grafana)]={...grafana,terraform:[AWS_GRAFANA_SERVICE,...grafana.terraform]};
    const neptune=merged.find(row=>row.id==='amazon-neptune');
    if(neptune)merged[merged.indexOf(neptune)]={...neptune,terraform:[AWS_NEPTUNE_SERVICE,...neptune.terraform]};
    const glueEtl=merged.find(row=>row.id==='aws-glue');
    if(glueEtl)merged[merged.indexOf(glueEtl)]={...glueEtl,terraform:[AWS_GLUE_ETL_SERVICE,AWS_GLUE_CRAWLER_SERVICE,...glueEtl.terraform]};
    const keyspaces = merged.find(row => row.id === 'amazon-keyspaces-for-apache-cassandra');
    if(keyspaces)merged[merged.indexOf(keyspaces)]={...keyspaces,terraform:[AWS_KEYSPACES_SERVICE,AWS_KEYSPACES_CDC_SERVICE,...keyspaces.terraform]};
    const systemsManager = merged.find(row => row.id === 'aws-systems-manager');
    if(systemsManager)merged[merged.indexOf(systemsManager)]={...systemsManager,terraform:[AWS_SSM_PATCHING_SERVICE,AWS_SSM_SESSION_SERVICE,...systemsManager.terraform]};
    const sessions = merged.find(row => row.id === 'taxonomy:systemsmanagersessionmanager');
    if(sessions)merged[merged.indexOf(sessions)]={...sessions,terraform:[AWS_SSM_SESSION_SERVICE,...sessions.terraform]};
    const rolesAnywhere = merged.find(row => row.id === 'iam-roles-anywhere');
    if(rolesAnywhere)merged[merged.indexOf(rolesAnywhere)]={...rolesAnywhere,terraform:[AWS_ROLESANYWHERE_SERVICE,...rolesAnywhere.terraform]};
    const emrServerless=merged.find(row=>row.id==='amazon-emr');
    if(emrServerless)merged[merged.indexOf(emrServerless)]={...emrServerless,terraform:[AWS_EMR_SERVERLESS_SERVICE,...emrServerless.terraform]};
    const flink=merged.find(row=>row.id==='taxonomy:kinesisdataanalytics');
    if(flink)merged[merged.indexOf(flink)]={...flink,terraform:[AWS_FLINK_SERVICE,...flink.terraform]};
    const ontap=merged.find(row=>row.id==='amazon-fsx');
    if(ontap)merged[merged.indexOf(ontap)]={...ontap,terraform:[AWS_FSX_ONTAP_SERVICE,...ontap.terraform]};
    const ontapSpecific=merged.find(row=>row.id==='taxonomy:fsxfornetappontap');
    if(ontapSpecific)merged[merged.indexOf(ontapSpecific)]={...ontapSpecific,terraform:[AWS_FSX_ONTAP_SERVICE,...ontapSpecific.terraform]};
    const gameLift=merged.find(row=>row.id==='amazon-gamelift');
    const streams=merged.find(row=>row.id==='amazon-gamelift-streams');
    if(streams)merged[merged.indexOf(streams)]={...streams,native:['AWS::GameLiftStreams::Application','AWS::GameLiftStreams::StreamGroup']};
    const eventsV2=merged.find(row=>row.id==='amazon-eventbridgev2');
    if(eventsV2)merged[merged.indexOf(eventsV2)]={...eventsV2,category:'integration-messaging',categories:[...new Set([...(eventsV2.categories??[]),'integration-messaging'])],description:'Enhanced Custom Event Bus with retained events, subscribers, sources and resource policies. Separate EventsV2 resources and API; Classic EventBridge rules and buses remain separate.',native:['EventBus','Subscriber','EventSource','ResourcePolicy'].map(name=>'AWS::EventsV2::'+name)};
    const priceList=merged.find(row=>row.id==='aws-price-list-service');
    const artifact=merged.find(row=>row.id==='aws-artifact');
    const controlCatalog=merged.find(row=>row.id==='aws-control-catalog');
    if(controlCatalog)merged[merged.indexOf(controlCatalog)]={...controlCatalog,terraform:[AWS_CONTROL_CATALOG_SERVICE,...controlCatalog.terraform]};
    if(artifact)merged[merged.indexOf(artifact)]={...artifact,terraform:[AWS_ARTIFACT_REPORT_SERVICE,AWS_ARTIFACT_DOWNLOAD_SERVICE,...artifact.terraform]};
    if(priceList)merged[merged.indexOf(priceList)]={...priceList,terraform:[AWS_PRICELIST_SERVICE,AWS_EBS_PRICELIST_SERVICE,...priceList.terraform]};
    const freeTier=merged.find(row=>row.id==='aws-free-tier');
    const sqsRedrive=merged.find(row=>row.id==='amazon-simple-queue-service');
    if(sqsRedrive)merged[merged.indexOf(sqsRedrive)]={...sqsRedrive,terraform:[...sqsRedrive.terraform,AWS_SQS_REDRIVE_SERVICE]};
    if(freeTier)merged[merged.indexOf(freeTier)]={...freeTier,terraform:[AWS_FREETIER_SERVICE,...freeTier.terraform]};
    const recommendedActions=merged.find(row=>row.id==='aws-billing-and-cost-management-recommended-actions');
    if(recommendedActions)merged[merged.indexOf(recommendedActions)]={...recommendedActions,terraform:[RECOMMENDED_ACTIONS_SERVICE,...recommendedActions.terraform]};
    const blockchainQuery=merged.find(row=>row.id==='amazon-managed-blockchain-query');
    if(blockchainQuery)merged[merged.indexOf(blockchainQuery)]={...blockchainQuery,terraform:[AWS_BLOCKCHAIN_QUERY_SERVICE,...blockchainQuery.terraform],description:'Existing-customer AMB Query source observations for migration qualification before service shutdown. Native ETH balance reader is separate from AMB Access node/member/accessor deployment; no transactions, transfers or full application migration.'};
    const legacyMl=merged.find(row=>row.id==='amazon-machine-learning');
    if(legacyMl)merged[merged.indexOf(legacyMl)]={...legacyMl,terraform:[AWS_LEGACY_ML_SERVICE,...legacyMl.terraform],description:'Legacy Amazon Machine Learning, closed to new users. Inventory existing model metadata without training/prediction/data reads; separate from SageMaker AI and the broader AWS ML portfolio. Target model/data/application migration requires its own qualification.'};
    if(gameLift)merged[merged.indexOf(gameLift)]={...gameLift,terraform:[AWS_GAMELIFT_QUEUE_SERVICE,...gameLift.terraform]};
    const memorydb=merged.find(row=>row.id==='amazon-memorydb');
    if(memorydb)merged[merged.indexOf(memorydb)]={...memorydb,terraform:[AWS_MEMORYDB_SERVICE,...memorydb.terraform]};
    const activemq=merged.find(row=>row.id==='amazon-mq');
    if(activemq)merged[merged.indexOf(activemq)]={...activemq,terraform:[...activemq.terraform.filter(form=>form.id.startsWith('aws_service_')),AWS_ACTIVEMQ_SERVICE,...activemq.terraform.filter(form=>!form.id.startsWith('aws_service_'))]};
    const cognitoM2m=merged.find(row=>row.id==='amazon-cognito');
    if(cognitoM2m)merged[merged.indexOf(cognitoM2m)]={...cognitoM2m,terraform:[...cognitoM2m.terraform.filter(form=>form.id.startsWith('aws_service_')),AWS_COGNITO_M2M_SERVICE,...cognitoM2m.terraform.filter(form=>!form.id.startsWith('aws_service_'))]};
    const vpcOriginal=vpc?.terraform.find(blueprint=>blueprint.id==='aws_vpc_baseline');
    if(vpc&&vpcOriginal)merged[merged.indexOf(vpc)]={...vpc,terraform:[vpcServiceForm(vpcOriginal),AWS_NAT_SERVICE,...vpc.terraform]};
    const ec2=merged.find(row=>row.id==='amazon-elastic-compute-cloud');
    const original=ec2?.terraform.find(blueprint=>blueprint.id==='aws_ec2_instance');
    if(ec2&&original)merged[merged.indexOf(ec2)]={...ec2,terraform:[ec2ServiceForm(original),...ec2.terraform]};
    for(let index=0;index<merged.length;index++){
      const row=merged[index]!;
      const builds=awsServiceBuilds(row.name,terraform);
      if(builds.length)merged[index]={...row,terraform:[...new Set([...row.terraform,...builds])]};
    }
    // ARC is a family of recovery capabilities; preserve each actual setup form
    // and resource-level readiness eligibility rather than substituting DNS.
    const regionSwitch=merged.find(row=>row.id==='arc-region-switch');
    if(regionSwitch)merged[merged.indexOf(regionSwitch)]={...regionSwitch,terraform:[AWS_ARC_REGION_PLAN_SERVICE,...regionSwitch.terraform]};
    const zonalShift=merged.find(row=>row.id==='aws-arc-zonal-shift');
    if(zonalShift)merged[merged.indexOf(zonalShift)]={...zonalShift,terraform:[AWS_ARC_ZONAL_SERVICE,...zonalShift.terraform]};
    const recoveryConfig=merged.find(row=>row.id==='aws-route53-recovery-control-config');
    if(recoveryConfig)merged[merged.indexOf(recoveryConfig)]={...recoveryConfig,terraform:[AWS_ARC_SERVICE,...recoveryConfig.terraform],native:[...new Set([...recoveryConfig.native,...['Cluster','ControlPanel','RoutingControl','SafetyRule'].map(type=>'AWS::Route53RecoveryControl::'+type)])]};
    const arc=merged.find(row=>row.id==='amazon-application-recovery-controller-arc');
    if(arc){
      const families=new Set(['aws-route53-recovery-control-config','aws-route53-recovery-readiness','aws-arc-zonal-shift','arc-region-switch']);
      const sources=merged.filter(row=>families.has(row.id));
      merged[merged.indexOf(arc)]={...arc,description:arc.description+' Select routing control, Region switch, zonal autoshift or existing-customer readiness resources. Routing-control configuration/readiness use us-west-2; zonal and Region switch have their own regional requirements. Raw resource setup does not execute failover or prove application recovery.',terraform:[...new Set([...arc.terraform,...sources.flatMap(row=>row.terraform)])],native:[...new Set([...arc.native,...sources.flatMap(row=>row.native)])]};
    }
    const codeGuru=merged.find(row=>row.id==='amazon-codeguru');
    if(codeGuru){
      const sources=merged.filter(row=>['amazon-codeguru-profiler','amazon-codeguru-reviewer'].includes(row.id));
      merged[merged.indexOf(codeGuru)]={...codeGuru,description:codeGuru.description+' Profiler runtime profiling and Reviewer source analysis are distinct. New Reviewer repository associations are blocked; existing associations use their own management path. Retired CodeGuru Security is not a new scanning destination.',terraform:[...new Set([...codeGuru.terraform,...sources.flatMap(row=>row.terraform)])],native:[...new Set([...codeGuru.native,...sources.flatMap(row=>row.native)])]};
    }
    // A2I control resources use SageMaker APIs; do not copy unrelated models,
    // training, endpoints or runtime calls into the human review dropdown.
    const a2i=merged.find(row=>row.id==='amazon-augmented-ai'),a2iSource=merged.find(row=>row.id==='amazon-sagemaker-ai');
    if(a2i&&a2iSource){
      const definitions=new Set(['res_aws_sagemaker_flow_definition','res_aws_sagemaker_human_task_ui','res_aws_sagemaker_workforce','res_aws_sagemaker_workteam']);
      const nativeTypes=new Set(['AWS::SageMaker::FlowDefinition','AWS::SageMaker::HumanTaskUi','AWS::SageMaker::Workforce','AWS::SageMaker::Workteam']);
      merged[merged.indexOf(a2i)]={...a2i,terraform:[AWS_A2I_SERVICE,...new Set([...a2iSource.terraform.filter(build=>definitions.has(build.id)),...a2i.terraform])],native:[...new Set([...a2i.native,...a2iSource.native.filter(type=>nativeTypes.has(type))])]};
    }
    for(const [id, runtimeApi] of Object.entries(AWS_RUNTIME_APIS)) {
      const index=merged.findIndex(row=>row.id===id);
      if(index>=0)merged[index]={...merged[index]!,runtimeApi};
    }
    const appConfigData=merged.find(row=>row.id==='aws-appconfig-data');
    if(appConfigData)merged[merged.indexOf(appConfigData)]={...appConfigData,terraform:[AWS_APPCONFIG_SESSION_READ_SERVICE,...appConfigData.terraform],description:'Read one approved exact version from existing hosted/freeform AppConfig resources. Export the bounded one-shot SDK reader; configuration creation and rollout remain in the separate AppConfig setup.'};
    const bedrockRuntime=merged.find(row=>row.id==='amazon-bedrock-runtime');
    if(bedrockRuntime)merged[merged.indexOf(bedrockRuntime)]={...bedrockRuntime,terraform:[AWS_BEDROCK_CLIENT_SERVICE,...bedrockRuntime.terraform],description:'Export a bounded Converse or ConverseStream client for an existing approved application role and regional model. This client-only package creates no IAM policy or infrastructure; related permission setup remains separate.'};
    // The retired Chime application shared a catalog namespace with active SDK resources.
    // Move those resources to their actual SDK capabilities before lifecycle gates apply.
    // Cases has its own CloudFormation namespace; do not alias the whole Connect service.
    const cases=merged.find(row=>row.id==='amazonconnectcases');
    if(cases)merged[merged.indexOf(cases)]={...cases,native:[...new Set([...cases.native,...['Case','CaseRule','Domain','Field','Layout','RelatedItem','Template'].map(name=>'AWS::Cases::'+name)])],description:'Configure Connect Cases domains, schema, templates, rules, cases and related items through their existing native resource forms. Review existing domain ownership, Connect integration, permissions and data handling before creating or adopting resources. Case history, attachments, contact associations, identity and cutover migration require separate reviewed work; this routing does not create a contact center or perform a migration.'};
    // Contact Lens configuration reuses only the relevant Connect primitives.
    // A Rule can target other event sources; these routes do not imply analytics enablement.
    const connectCustomer=merged.find(row=>row.id==='amazon-connect-customer');
    if(connectCustomer){
      const lensTypes=new Set(['AWS::Connect::Rule','AWS::Connect::EvaluationForm']);
      for(const id of ['amazon-connect-contact-lens','contact-lens-for-amazon-connect']){
        const lens=merged.find(row=>row.id===id);
        if(lens)merged[merged.indexOf(lens)]={...lens,native:[...new Set([...lens.native,...connectCustomer.native.filter(type=>lensTypes.has(type))])],description:'Configure Connect rules and evaluation forms through their existing native resource forms. Rules support event sources beyond Contact Lens; choose the intended analytics event and action configuration. Reuse an approved existing Connect Customer instance. Feature availability, recording and analytics enablement, storage/key access, consent, redaction and retention are separate prerequisites. This routing enables no recording or analytics and does not implement a conversation-stream client or a complete migration.'};
      }
    }
    // Shared IoT namespace resources also belong in their actual product workflows.
    // Keep IoT Core intact; Device Defender Detect eligibility is resource-specific.
    const iotCore=merged.find(row=>row.id==='aws-iot-core');
    if(iotCore){
      const defenderTypes=new Set(['AWS::IoT::AccountAuditConfiguration','AWS::IoT::ScheduledAudit','AWS::IoT::MitigationAction','AWS::IoT::SecurityProfile','AWS::IoT::CustomMetric','AWS::IoT::Dimension']);
      const defender=merged.find(row=>row.id==='aws-iot-device-defender');
      if(defender)merged[merged.indexOf(defender)]={...defender,native:[...new Set([...defender.native,...iotCore.native.filter(type=>defenderTypes.has(type))])],description:'Configure Device Defender Audit and, for eligible existing Detect customers, security profiles and their metric resources. Audit availability is separate from Detect eligibility. Review existing account audit settings, IAM roles, notifications, telemetry handling and mitigation effects before applying a change.'};
      const management=merged.find(row=>row.id==='aws-iot-device-management');
      const managementTypes=new Set(['AWS::IoT::Job','AWS::IoT::JobTemplate']);
      if(management)merged[merged.indexOf(management)]={...management,native:[...new Set([...management.native,...iotCore.native.filter(type=>managementTypes.has(type))])],description:'Configure IoT jobs and job templates through their existing native resource forms. Review the approved device targets, job document, rollout and abort/retry behavior before deployment. This routing does not execute a remote operation or qualify a complete device-management migration.'};
    }
    const linuxSubscriptions=merged.find(row=>row.id==='aws-license-manager-linux-subscriptions');
    if(linuxSubscriptions)merged[merged.indexOf(linuxSubscriptions)]={...linuxSubscriptions,terraform:[AWS_LINUX_SUBSCRIPTIONS_SERVICE,...linuxSubscriptions.terraform],description:'Inspect existing single-account commercial Linux subscription discovery for exact approved EC2 IDs. Separate from traditional license configurations and Windows/AD user subscriptions. No discovery enablement, provider secrets, subscription purchase or licensing/BYOL/migration-rights inference.'};
    const userSubscriptions=merged.find(row=>row.id==='aws-license-manager-user-subscriptions');
    if(userSubscriptions)merged[merged.indexOf(userSubscriptions)]={...userSubscriptions,terraform:[AWS_USER_SUBSCRIPTIONS_SERVICE,...userSubscriptions.terraform],description:'Prepare an offline exact-instance request and owner-run read-only inspection of one existing commercial user-subscription instance. Verify expected account and existing Managed Microsoft AD directory from returned metadata. No user records, subscription changes, credentials or licensing/entitlement inference.'};
    const migrationHubHome=merged.find(row=>row.id==='aws-migration-hub-config');
    if(migrationHubHome)merged[merged.indexOf(migrationHubHome)]={...migrationHubHome,terraform:[AWS_MIGRATION_HUB_HOME_SERVICE,...migrationHubHome.terraform],description:'Existing-customer-only offline preparation and owner-run read-only verification of an existing Migration Hub home region before March 31, 2027 retirement. No home-region creation, discovery collection, migration execution or service access grant.'};
    const entitlement=merged.find(row=>row.id==='aws-marketplace-entitlement-service');
    if(entitlement)merged[merged.indexOf(entitlement)]={...entitlement,terraform:[AWS_MARKETPLACE_ENTITLEMENT_SERVICE,...entitlement.terraform],description:'Read all matching entitlement rows for one existing registered seller product and exact customer AWS account, using the published commercial standard endpoint. Explicit metadata-boundary decisions and source binding required; no seller registration, purchase, metering, prices or legal-rights inference.'};
    const rdsData=merged.find(row=>row.id==='aws-rds-dataservice');
    if(rdsData)merged[merged.indexOf(rdsData)]={...rdsData,terraform:[AWS_RDS_DATA_SERVICE,...rdsData.terraform],description:'Prepare or explicitly owner-run one reviewed statement against an existing compatible Aurora cluster with Data API already enabled. Exact cluster/secret/account/region and external SQL request digest required; not ordinary RDS creation, transactions, batch execution or an authorization grant.'};
    const stsIdentity=merged.find(row=>row.id==='aws-security-token-service');
    if(stsIdentity)merged[merged.indexOf(stsIdentity)]={...stsIdentity,terraform:[AWS_STS_IDENTITY_SERVICE,AWS_STS_ASSUME_ROLE_SERVICE,...stsIdentity.terraform],description:'Choose an existing role-session identity check or a separate reviewed AssumeRole credential-acquisition package with protected local NTFS Windows or POSIX output. IAM role/trust and federation prerequisites remain separate. Exact caller identity does not prove permissions or authorization.',runtimeApi:{setupService:'aws-identity-and-access-management',setupEngine:'terraform',setupBlueprint:'aws_service_iam',message:'IAM role/trust configuration is a separate prerequisite. The identity reader issues no credentials. The separate AssumeRole package issues one reviewed session when run with supported protected local NTFS Windows or POSIX output; no automatic refresh or federation workflow is supplied.',reference:'https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html'}};
    const qConnect=merged.find(row=>row.id==='amazon-q-connect'),qInConnect=merged.find(row=>row.id==='q-in-connect');
    if(qConnect&&qInConnect){
      const wisdomTypes=new Set(['AIAgent','AIAgentVersion','AIGuardrail','AIGuardrailVersion','AIPrompt','AIPromptVersion','Assistant','AssistantAssociation','KnowledgeBase','MessageTemplate','MessageTemplateVersion','QuickResponse'].map(name=>'AWS::Wisdom::'+name));
      const description='Amazon Q in Connect uses the shared Wisdom API namespace, now documented with Connect Customer AI agents; it is separate from other Amazon Q products. Assistant is a foundation domain resource only. Knowledge sources, instance association, encryption/key access, flow configuration, permissions, prompts/model selection, consent and data/inference boundaries require separate qualification. Other native forms remain raw setup, not a qualified AI-agent workflow. Exporting an assistant does not ingest content, invoke a model, process a contact or establish a complete migration.';
      merged[merged.indexOf(qConnect)]={...qConnect,name:'Amazon Q in Connect (QConnect API)',native:[...new Set([...qConnect.native,...qInConnect.native.filter(type=>wisdomTypes.has(type))])],description};
      merged[merged.indexOf(qInConnect)]={...qInConnect,description};
    }
    const smsLegacy=merged.find(row=>row.id==='amazon-pinpoint-sms-and-voice-service'),smsV2=merged.find(row=>row.id==='amazon-pinpoint-sms-voice-v2');
    if(smsLegacy&&smsV2){
      const smsTypes=smsLegacy.native.filter(type=>type.startsWith('AWS::SMSVOICE::'));
      merged[merged.indexOf(smsV2)]={...smsV2,name:'AWS End User Messaging SMS and Voice v2',native:[...new Set([...smsV2.native,...smsTypes])],description:'Current SMS and Voice v2 API (pinpoint-sms-voice-v2), separate from retired Pinpoint engagement analytics and the legacy v1 API. ConfigurationSet and OptOutList provide initial configuration structures; existing consent/suppression records and application callers require separate migration. Other native forms are raw, unqualified setup: phone-number/sender-ID/registration/pool operations can incur charges or regulatory effects. ProtectConfiguration defaults all country capabilities to ALLOW: explicitly review country rules before deployment. No message sending or number purchase is executed by this toolkit.'};
      merged[merged.indexOf(smsLegacy)]={...smsLegacy,native:smsLegacy.native.filter(type=>!smsTypes.includes(type)),description:'Legacy SMS and Voice v1 API uses its own endpoint and request model. The SMSVOICE native resources belong to current AWS End User Messaging SMS and Voice v2, not a compatible v1 resource API. Existing v1 callers require separate reviewed API migration; this is not retired Pinpoint engagement analytics.',runtimeApi:{setupService:smsV2.id,setupEngine:'cloudformation',message:'Choose AWS End User Messaging SMS and Voice v2 for explicit native configuration setup. Legacy v1 and v2 are distinct APIs; changing setup does not migrate callers, consent, opt-outs or delivery behavior. No sending, number purchase or automatic migration is performed.',reference:'https://docs.aws.amazon.com/sms-voice/latest/userguide/'}};
    }
    const sap=merged.find(row=>row.id==='aws-systems-manager-for-sap');
    if(sap)merged[merged.indexOf(sap)]={...sap,native:[...new Set([...sap.native,'AWS::SystemsManagerSAP::Application'])],description:'Register an existing SAP HANA or SAP ABAP application with Systems Manager for SAP. Supply the existing EC2 instances and approved application credential references as required. This resource does not provision SAP servers, install SAP, move a database or execute a migration.'};
    const refactor=merged.find(row=>row.id==='aws-migration-hub-refactor-spaces');
    if(refactor)merged[merged.indexOf(refactor)]={...refactor,native:[...new Set([...refactor.native,...['Application','Environment','Route','Service'].map(name=>'AWS::RefactorSpaces::'+name)])],description:'Configure Refactor Spaces environments, applications, services and routes for eligible existing customers completing ongoing projects. Review network ownership, transit gateway, VPC connectivity and API routing effects. These individual resources do not implement application refactoring or a complete migration.'};
    const chime=merged.find(row=>row.id==='amazon-chime');
    if(chime){
      const capabilities:Record<string,string[]>={
        'amazon-chime-sdk-identity':['AppInstance','AppInstanceBot','AppInstanceUser'],
        'amazon-chime-sdk-messaging':['Channel','ChannelFlow'],
        'amazon-chime-sdk-media-pipelines':['MediaInsightsPipelineConfiguration','MediaPipelineKinesisVideoStreamPool'],
        'amazon-chime-sdk-voice':['SipMediaApplication','VoiceConnector'],
      };
      for(const [id,names] of Object.entries(capabilities)){
        const index=merged.findIndex(row=>row.id===id);if(index<0)continue;
        const row=merged[index]!;
        merged[index]={...row,native:[...new Set([...row.native,...chime.native.filter(type=>names.some(name=>type==='AWS::Chime::'+name))])],terraform:[...new Set([...row.terraform,...(id==='amazon-chime-sdk-voice'?chime.terraform:[])])],description:'Active Amazon Chime SDK capability, separate from the retired Chime application. '+(id==='amazon-chime-sdk-identity'?'Configure AppInstance identity resources; user registration and scoped client credentials require separate application integration.':id==='amazon-chime-sdk-messaging'?'Configure channels and channel flows for an existing AppInstance. Membership, scoped end-user identity, WebSocket/message clients, retention and message migration require separate qualification.':id==='amazon-chime-sdk-media-pipelines'?'Configure media insights and stream-pool resources. Recording/transcription consent, data destinations, permissions, retention and actual processing require separate qualification.':'Configure voice resources; PSTN Audio eligibility applies only to its restricted resources. Number ownership, carrier routing, emergency calling, recording consent and actual calls require separate qualification.')};
      }
      const meetingsIndex=merged.findIndex(row=>row.id==='amazon-chime-sdk-meetings');
      if(meetingsIndex>=0){const row=merged[meetingsIndex]!;merged[meetingsIndex]={...row,terraform:[AWS_CHIME_MEETINGS_SERVICE,...row.terraform],description:'Active Chime SDK Meetings dedicated namespace. Inspect one approved existing meeting with exact account/control/media checks; no attendee/token reads, media operations, session creation or migration execution.'};}
      const sdkIndex=merged.findIndex(row=>row.id==='amazon-chime-sdk');
      if(sdkIndex>=0){const row=merged[sdkIndex]!,sources=merged.filter(entry=>Object.hasOwn(capabilities,entry.id)||entry.id==='amazon-chime-sdk-meetings');merged[sdkIndex]={...row,description:'Active Chime SDK resources for identity, messaging, media pipelines and voice, plus metadata-only inspection of one existing dedicated-namespace meeting. Select the actual capability; this does not restore the retired Chime application or implement a full Meetings client or migration. Regional availability, authorization, privacy and application integration require separate qualification.',terraform:[...new Set(sources.flatMap(entry=>entry.terraform))],native:[...new Set(sources.flatMap(entry=>entry.native))]};}
      merged[merged.indexOf(chime)]={...chime,terraform:[],ansible:[],native:[]};
    }
    for(const [id, alias] of Object.entries(AWS_SERVICE_SETUP_ALIASES)) {
      const index=merged.findIndex(row=>row.id===id), canonical=merged.find(row=>row.id===alias.canonical);
      if(index>=0&&canonical) {
        const row=merged[index]!;
        const native=canonical.native.filter(type=>!('nativePrefixes' in alias)||alias.nativePrefixes.some(prefix=>type.startsWith(prefix)));
        merged[index]={...row,setupAliasOf:canonical.id,terraform:[...new Set([...canonical.terraform,...row.terraform])],ansible:[...new Set([...canonical.ansible,...row.ansible])],native:[...new Set([...row.native,...native])],...(canonical.availability?{availability:canonical.availability}:{})};
      }
    }
  }
  if(key==='azure'){
    const local=merged.find(row=>row.id==='azure-local');
    if(local){const index=merged.indexOf(local);merged[index]={...local,category:'Hybrid + Multicloud',categories:['Hybrid + Multicloud'],description:'Hybrid infrastructure running on customer-managed hardware, connected to Azure. Configure the site, hosts and networking in the selected build definition.',terraform:[...new Set([...local.terraform,...terraform.filter(blueprint=>blueprint.emits.some(type=>type.startsWith('azurerm_stack_hci_')))])]};}
  }
  for(let index=0;index<merged.length;index++){
    const row=merged[index]!,guidance=SERVICE_ENTRY_GUIDANCE[key]?.[row.id];
    if(guidance&&!row.terraform.length&&!row.ansible.length&&!row.native.length)merged[index]={...row,entryGuidance:guidance};
  }
  merged.sort((a,b)=>a.name.localeCompare(b.name));cache.set(key,merged);return merged;
}

/** Additional targets exposed by the source tools, beyond infrastructure vendors. */
export function additionalServicePlatforms():readonly {value:string;label:string}[]{
  const all=[...TERRAFORM_BLUEPRINTS,...ANSIBLE_BLUEPRINTS].filter(group=>['aws','azure','google','oci','vcf','vsphere',...EXIT_TARGETS.map(target=>target.id)].includes(group.target));
  return [...new Map(all.map(group=>[group.target,{value:group.target,label:group.label}])).values()];
}
