import{commercialNewTwoRdsParts,newTwoRdsGuide,NEW_TWO_RDS_GUIDE_FILE}from'./aws-new-two-rds.js';
import{isCommercialNewOracle}from'./aws-new-oracle.js';import{NEW_ORACLE_GUIDE,NEW_ORACLE_GUIDE_FILE}from'./aws-new-oracle-procedure.js';
import{commercialNewRdsEfsParts,newRdsEfsGuide,NEW_RDS_EFS_GUIDE_FILE}from'./aws-new-rds-efs.js';
import{isCommercialNewMariaDb}from'./aws-new-mariadb.js';
import{NEW_MARIADB_GUIDE,NEW_MARIADB_GUIDE_FILE}from'./aws-new-mariadb-procedure.js';
import{isCommercialNewSqlServer}from'./aws-new-sqlserver.js';
import{NEW_SQLSERVER_GUIDE,NEW_SQLSERVER_GUIDE_FILE}from'./aws-new-sqlserver-procedure.js';
import{commercialNewEfsParts}from'./aws-new-efs.js';import{NEW_EFS_GUIDE,NEW_EFS_GUIDE_FILE}from'./aws-new-efs-procedure.js';
import{commercialNewKafkaParts}from'./aws-new-kafka.js';import{NEW_KAFKA_GUIDE,NEW_KAFKA_GUIDE_FILE}from'./aws-new-kafka-procedure.js';
import{commercialVdiPersonalParts}from'./aws-vdi-personal.js';
import{VDI_PERSONAL_GUIDE,VDI_PERSONAL_GUIDE_FILE}from'./aws-vdi-personal-procedure.js';
import{commercialDefaultFileShareParts}from'./aws-default-file-share.js';
import{DEFAULT_FILE_SHARE_GUIDE,DEFAULT_FILE_SHARE_GUIDE_FILE}from'./aws-default-file-share-procedure.js';
import{commercialDefaultStaticParts}from'./aws-default-static-site.js';
import{STATIC_SITE_GUIDE,STATIC_SITE_GUIDE_FILE}from'./aws-static-site-procedure.js';
import{commercialDefaultMessagingParts}from'./aws-default-messaging.js';
import{defaultMessagingGuide,DEFAULT_MESSAGING_GUIDE_FILE}from'./aws-default-messaging-procedure.js';
import{commercialDefaultBatchParts}from'./aws-default-batch.js';
import{BATCH_PIPELINE_GUIDE,BATCH_PIPELINE_GUIDE_FILE}from'./aws-batch-pipeline-procedure.js';
import{commercialDefaultApiParts}from'./aws-default-api.js';
import{DEFAULT_API_GUIDE_FILE,defaultApiGuide}from'./aws-default-api-procedure.js';
import{eventInfrastructureGuide,commercialNewEventInfrastructure,NEW_EVENT_INFRASTRUCTURE_GUIDE,NEW_EVENT_INFRASTRUCTURE_GUIDE_FILE}from'./aws-new-event-infrastructure.js';
import{commercialDefaultWebAppParts}from'./aws-default-webapp.js';
import{DEFAULT_WEB_APP_GUIDE_FILE,defaultWebAppGuide}from'./aws-default-webapp-procedure.js';
import{commercialNewManagedContainerComposition}from'./aws-new-managed-container-composition.js';
import{NEW_MANAGED_CONTAINER_GUIDE,NEW_MANAGED_CONTAINER_GUIDE_FILE,managedContainerGuide}from'./aws-managed-container-procedure.js';
import{commercialNewLinuxRdsComposition}from'./aws-new-linux-rds-composition.js';
                                      
import{AWS_REGIONS}from'../../kit/regions.js';
import{regionEnvironment}from'../../kit/placement-regions.js';
import{isGovGreenfieldInfrastructure,GOV_GREENFIELD_INFRASTRUCTURE_GUIDE}from'./gov-greenfield-export.js';
import{isCommercialNewLinuxDeployment}from'./aws-new-linux-deployment.js';
import{isCommercialNewWindowsDeployment,AWS_NEW_WINDOWS_GUIDE}from'./aws-new-windows-deployment.js';
/** Finite new-service contract; never use this predicate to lift GovCloud policy. */
                                                                                                                                                                                                                                                                                                                                                                                                                                                                                
export function isCommercialNewManagedRds(plan     )        {
 if(isCommercialNewOracle(plan)||isCommercialNewMariaDb(plan)||isCommercialNewSqlServer(plan))return true;
 const region=plan.requirements.regions.aws?.primary??'',app=plan.apps[0],ap=plan.appPlans?.[0],members=ap?.variants.aws?.flatMap(c=>c.kind==='pattern'?c.databases:[])??[];
 return plan.mode==='new'&&!plan.awsMigrationBoundary&&AWS_REGIONS.includes(region)&&regionEnvironment('aws',region)==='commercial'&&!plan.requirements.regions.aws?.dr&&!plan.sharedStorage&&plan.workloads.length===0&&plan.apps.length===1&&plan.appPlans?.length===1&&app?.route==='new'&&ap?.origin==='new'&&ap.platform==='aws'&&plan.databases.length>0&&new Set(plan.databases.map(d=>d.id)).size===plan.databases.length&&new Set(plan.databases.map(d=>d.name)).size===plan.databases.length&&members.length===plan.databases.length&&new Set(members).size===plan.databases.length&&plan.databases.every(d=>d.source==='manual'&&!d.sourceUid&&!d.sourceKey&&!d.hosts.length&&d.app===app.name&&((d.engine==='postgres'&&plan.databases.every(x=>x.engine==='postgres'))||(d.engine==='mysql'&&d.version==='mysql-8.4'&&plan.databases.every(x=>x.engine==='mysql'&&x.version==='mysql-8.4')))&&(!d.pinService||d.pinService==='aws-rds')&&d.dr==='none')&&!!ap.variants.aws?.length&&ap.variants.aws.every(c=>c.kind==='pattern'&&c.tierPattern==='managed-db'&&!c.servers.length&&c.databases.every(name=>plan.databases.some(d=>d.name===name)));
}
export const isCommercialNewPostgres=(plan     )=>isCommercialNewManagedRds(plan)&&plan.databases.every(d=>d.engine==='postgres');
export const isCommercialNewMysql=(plan     )=>isCommercialNewManagedRds(plan)&&plan.databases.every(d=>d.engine==='mysql');
export const newManagedRdsEngine=(plan     )=>plan.databases[0]?.engine==='oracle'?'oracle':plan.databases[0]?.engine==='mariadb'?'mariadb':plan.databases[0]?.engine==='sqlserver'?'sqlserver':plan.databases[0]?.engine==='mysql'?'mysql':'postgres';
export const isSourceFreeInfrastructure=(plan     )=>!!commercialNewTwoRdsParts(plan)||!!commercialNewRdsEfsParts(plan)||!!commercialNewEfsParts(plan)||!!commercialNewKafkaParts(plan)||!!commercialVdiPersonalParts(plan)||!!commercialDefaultFileShareParts(plan)||!!commercialDefaultStaticParts(plan)||!!commercialDefaultMessagingParts(plan)||!!commercialDefaultBatchParts(plan)||!!commercialDefaultApiParts(plan)||!!commercialNewEventInfrastructure(plan)||!!commercialDefaultWebAppParts(plan)||!!commercialNewManagedContainerComposition(plan)||isGovGreenfieldInfrastructure(plan)||isCommercialNewManagedRds(plan)||isCommercialNewWindowsDeployment(plan);
/** Source-free does not imply no guest automation: commercial Linux retains its bootstrap/site. */
export const isSourceFreeDeployment=(plan     )=>isSourceFreeInfrastructure(plan)||isCommercialNewLinuxDeployment(plan)||!!commercialNewLinuxRdsComposition(plan);
export const infrastructureGuideFile=(plan     )=>commercialNewTwoRdsParts(plan)?NEW_TWO_RDS_GUIDE_FILE:isCommercialNewOracle(plan)?NEW_ORACLE_GUIDE_FILE:commercialNewRdsEfsParts(plan)?NEW_RDS_EFS_GUIDE_FILE:isCommercialNewMariaDb(plan)?NEW_MARIADB_GUIDE_FILE:isCommercialNewSqlServer(plan)?NEW_SQLSERVER_GUIDE_FILE:commercialNewEfsParts(plan)?NEW_EFS_GUIDE_FILE:commercialNewKafkaParts(plan)?NEW_KAFKA_GUIDE_FILE:commercialVdiPersonalParts(plan)?VDI_PERSONAL_GUIDE_FILE:commercialDefaultFileShareParts(plan)?DEFAULT_FILE_SHARE_GUIDE_FILE:commercialDefaultStaticParts(plan)?STATIC_SITE_GUIDE_FILE:commercialDefaultMessagingParts(plan)?DEFAULT_MESSAGING_GUIDE_FILE:commercialDefaultBatchParts(plan)?BATCH_PIPELINE_GUIDE_FILE:commercialDefaultApiParts(plan)?DEFAULT_API_GUIDE_FILE:commercialNewEventInfrastructure(plan)?NEW_EVENT_INFRASTRUCTURE_GUIDE_FILE:commercialDefaultWebAppParts(plan)?DEFAULT_WEB_APP_GUIDE_FILE:commercialNewManagedContainerComposition(plan)?NEW_MANAGED_CONTAINER_GUIDE_FILE:isGovGreenfieldInfrastructure(plan)?'GOV-GREENFIELD-INFRASTRUCTURE.md':isCommercialNewWindowsDeployment(plan)?'AWS-NEW-WINDOWS-INFRASTRUCTURE.md':isCommercialNewMysql(plan)?'AWS-NEW-MYSQL.md':'AWS-NEW-POSTGRESQL.md';
export const infrastructureGuide=(plan     )       =>commercialNewTwoRdsParts(plan)?newTwoRdsGuide(plan):isCommercialNewOracle(plan)?NEW_ORACLE_GUIDE:commercialNewRdsEfsParts(plan)?newRdsEfsGuide(plan):isCommercialNewMariaDb(plan)?NEW_MARIADB_GUIDE:isCommercialNewSqlServer(plan)?NEW_SQLSERVER_GUIDE:commercialNewEfsParts(plan)?NEW_EFS_GUIDE:commercialNewKafkaParts(plan)?NEW_KAFKA_GUIDE:commercialVdiPersonalParts(plan)?VDI_PERSONAL_GUIDE:commercialDefaultFileShareParts(plan)?DEFAULT_FILE_SHARE_GUIDE:commercialDefaultStaticParts(plan)?STATIC_SITE_GUIDE:commercialDefaultMessagingParts(plan)?defaultMessagingGuide(commercialDefaultMessagingParts(plan) .messaging.settings.engine):commercialDefaultBatchParts(plan)?BATCH_PIPELINE_GUIDE:commercialDefaultApiParts(plan)?defaultApiGuide(plan):commercialNewEventInfrastructure(plan)?eventInfrastructureGuide(plan):commercialDefaultWebAppParts(plan)?defaultWebAppGuide(plan):commercialNewManagedContainerComposition(plan)?managedContainerGuide(commercialNewManagedContainerComposition(plan) .messagingKind):isGovGreenfieldInfrastructure(plan)?GOV_GREENFIELD_INFRASTRUCTURE_GUIDE:isCommercialNewWindowsDeployment(plan)?AWS_NEW_WINDOWS_GUIDE:isCommercialNewMysql(plan)?NEW_MYSQL_GUIDE:NEW_POSTGRES_GUIDE;
export function newPostgresEnvironments(plan     ,override                )                                                      {
 if(!isCommercialNewManagedRds(plan))return;
 if(override!==undefined)return{environments:override,source:'explicit generation selection'};
 if(plan.governance)return{environments:plan.governance.environments,source:'saved Governance selection'};
 return{environments:plan.appPlans?.[0]?.load?.environments??['prod'],source:'new-service load profile'};
}
export const NEW_POSTGRES_GUIDE=`# New Amazon RDS for PostgreSQL service

This is creation of an empty managed database, not migration of an existing PostgreSQL source. No AWS DMS, pg_dump, source discovery, freeze, cutover or guest/image configuration is generated. No resource, secret or database session is created by export. GovCloud database deployment is outside this commercial workflow and remains explicitly withheld by the existing boundary controls.

## Provision in order

1. Review the selected commercial AWS account/region, PostgreSQL engine/version, instance class, storage, HA, backup retention and deletion protection. Confirm actual regional support and quotas with the provider. An engine major version is not proof that a particular minor release is available; inspect the Terraform plan and provider result.
2. Review the environment list shown in Reports. Explicit generation settings win, then saved Governance choices; otherwise the new-service load environments are preserved. Create the required production and nonproduction VPC/subnet rows on Foundation, including DB subnets in at least two Availability Zones and an approved private client route/security-group policy. These are separate environment resources, not database migration waves.
3. Prepare the included remote-state backend if selected. Initialize, plan, review and approve the Foundation root at terraform/aws before applying it. Pass its exact landing_zone output to each apps/aws/<environment> root as described in that root README; plan and approve each environment separately. Nonproduction names/sizes are generated from the selected load and scaling policy. Do not apply an environment against an unreviewed network.
4. RDS manages the master credential in Secrets Manager; the export contains no plaintext password or password default. Keep the master identity for approved administration, use a separately approved least-privilege application identity and protected secret integration, and review KMS/secret access policy. This export does not create application users, schemas, extension objects, seed data, grants or connection pools.
5. From the approved private client boundary, verify DNS and network reachability, then connect using PostgreSQL TLS with full certificate/hostname verification and the current AWS RDS CA trust bundle. Do not disable certificate verification. Obtain the actual endpoint/secret reference from Terraform/provider output through your approved process; never commit secret values to the project. Verify the requested engine/version, encrypted storage, parameter settings, backups and access controls on the real service.
The database grid HA declaration maps to an RDS Multi-AZ standby when multi_az is true. This is managed availability infrastructure, not source replication, native replication-user/topology configuration or a read-scaling replica. Inspect the actual multi_az setting for each selected environment; the existing nonproduction projection removes database HA, while production retains the selected HA declaration. Multi-AZ does not establish an RPO/RTO, replace backups or prove failover/restore readiness.

6. Run an owner-approved application connectivity/schema test and a backup/point-in-time restore rehearsal into a separate reviewed recovery target. Record acceptance and retention evidence. Terraform validation does not prove database readiness or recoverability.

## Rollback and cost

There is no existing source to restart or replicate back. For an unsuccessful new deployment, review changes only to the newly created resources, their dependencies and any newly written data. Preserve approved snapshots/records and inspect deletion protection/final-snapshot settings before any destructive change; retain shared Foundation/state/keys. Managed database instances, storage/IO, backups beyond the allowance, data transfer, support and overlapping environment capacity are separate costs. No quote or savings is inferred.

Primary references: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/PostgreSQL.Concepts.General.SSL.html ; https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/rds-secrets-manager.html ; https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_VPC.WorkingWithRDSInstanceinaVPC.html .

Infrastructure Terraform/CI and a source-free deployment manifest are included. Guest Ansible, Packer, source collectors and migration runners are intentionally absent. Local evidence establishes generated workflow behavior only: no deployment, authentication, SQL operation, live backup/restore, license entitlement or authorization is verified.
`;

export const NEW_MYSQL_GUIDE=NEW_POSTGRES_GUIDE.replace('PostgreSQL.Concepts.General.SSL.html','mysql-ssl-connections.require-ssl.html').replaceAll('PostgreSQL','MySQL 8.4').replace('pg_dump','mysqldump').replace('connect using MySQL 8.4 TLS with full certificate/hostname verification','connect using MySQL TLS with ssl-mode=VERIFY_IDENTITY and the generated require_secure_transport setting enabled');



