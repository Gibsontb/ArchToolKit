import type{HclBlock}from'../terraform/hcl.ts';
import{blk,dat,output,variable,x,hcl,type DbSpec}from'../terraform/blueprints/migration/common.ts';
import{oracleTlsSecurityGroupResource,oracleTlsOptionGroupResource,oracleManagedInstanceResource}from'./aws-rds-oracle-ir.ts';
/** Source-free non-CDB19c SE2/LI IR. Existing Foundation owns subnets/KMS; no password or client grant is generated. */
export function newOracleResources(db:DbSpec,lz:string,subnetGroup:string):HclBlock[]{
 const id=db.id,ru=id+'_oracle_release_update',sid=id+'_oracle_sid',clients=id+'_oracle_client_security_group_ids';
 const check=(condition:string,error_message:string)=>blk('precondition',{condition:x(condition),error_message});
 const required=(name:string,type:string,description:string,condition:string,message:string):HclBlock=>({...variable(name,type,description,{nullable:false}),blocks:[blk('validation',{condition:x(condition),error_message:message})]});
 return[
 required(ru,'string','Exact owner-reviewed regional Oracle19c non-CDB release update. No release is assumed.',`can(regex("^19[.][A-Za-z0-9._-]+$", var.${ru}))`,'Supply an exact Oracle19c release update available in this region.'),
 required(sid,'string','Owner-approved nonreserved Oracle SID; not an application schema.',`can(regex("^[A-Za-z][A-Za-z0-9]{0,7}$", var.${sid})) && !contains(["SYS","SYSTEM","SELECT","DATABASE","RDSADMIN","DEFAULT","ORACLE"], upper(var.${sid}))`,'Supply a nonreserved1–8character Oracle SID beginning with a letter.'),
 required(clients,'set(string)','Existing approved same-VPC application client security groups; no access or entitlement is inferred.',`length(var.${clients}) >= 1 && length(var.${clients}) <= 5 && alltrue([for id in var.${clients} : can(regex("^sg-([a-f0-9]{8}|[a-f0-9]{17})$", id))])`,'Supply1–5 existing approved client security group IDs.'),
 dat('aws_rds_engine_version',id,{engine:'oracle-se2',version:x('var.'+ru)}),
 dat('aws_rds_orderable_db_instance',id,{engine:'oracle-se2',engine_version:x(`data.aws_rds_engine_version.${id}.version_actual`),instance_class:db.cls,license_model:'license-included',storage_type:'gp3',vpc:true,supports_storage_encryption:true}),
 dat('aws_security_group',id+'_clients',{for_each:x('var.'+clients),id:x('each.value')}),
 oracleTlsSecurityGroupResource(id,{name:x(`"\${${lz}.prefix}-${db.name}-tls"`),vpc_id:x(`${lz}.network_ids[${JSON.stringify(db.network)}]`),description:'Oracle TCPS2484 from owner-approved clients',tags:x(hcl({Name:db.name+'-tls',atk_app:db.app}))},x('var.'+clients)),
 oracleTlsOptionGroupResource(id,{name:x(`"\${${lz}.prefix}-${db.name}-tls"`),engine_name:'oracle-se2',major_engine_version:'19',option_group_description:'Oracle TLS1.2; native1521 is not permitted by the dedicated security group'},x(`[aws_security_group.${id}.id]`),'TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384'),
 oracleManagedInstanceResource(id,{identifier:x(`"\${${lz}.prefix}-${db.name}"`),engine:'oracle-se2',engine_version:x(`data.aws_rds_engine_version.${id}.version_actual`),instance_class:db.cls,license_model:'license-included',db_name:x('var.'+sid),username:'dbadmin',manage_master_user_password:true,master_user_secret_kms_key_id:x(`${lz}.kms_key_id`),db_subnet_group_name:x(`aws_db_subnet_group.${subnetGroup}.name`),vpc_security_group_ids:x(`[aws_security_group.${id}.id]`),option_group_name:x(`aws_db_option_group.${id}.name`),port:1521,network_type:'IPV4',ca_cert_identifier:'rds-ca-rsa2048-g1',publicly_accessible:false,multi_az:false,storage_type:'gp3',allocated_storage:db.storage,storage_encrypted:true,kms_key_id:x(`${lz}.kms_key_id`),backup_retention_period:db.backupDays,copy_tags_to_snapshot:true,deletion_protection:true,skip_final_snapshot:false,final_snapshot_identifier:x(`"\${${lz}.prefix}-${db.name}-final"`),auto_minor_version_upgrade:false,allow_major_version_upgrade:false,apply_immediately:false,character_set_name:'AL32UTF8',tags:x(hcl({Name:db.name,atk_app:db.app,atk_db:'oracle-se2',atk_backup_days:String(db.backupDays)}))},[blk('lifecycle',{prevent_destroy:true},[
 check(`data.aws_rds_engine_version.${id}.parameter_group_family == "oracle-se2-19"`,'This finite workflow requires Oracle19c non-CDB SE2.'),
 check(`${db.storage} >= data.aws_rds_orderable_db_instance.${id}.min_storage_size && ${db.storage} <= data.aws_rds_orderable_db_instance.${id}.max_storage_size`,'Storage must fit the actual regional offering.'),
 check(`alltrue([for group in data.aws_security_group.${id}_clients : group.vpc_id == ${lz}.network_ids[${JSON.stringify(db.network)}]])`,'Approved clients must belong to the actual database VPC.')])]),
 output('master_secrets',`{ ${JSON.stringify(db.name)} = aws_db_instance.${id}.master_user_secret[0].secret_arn }`,'Managed master secret ARN only; no secret value is read.'),
 output(id+'_tcps',`{ address = aws_db_instance.${id}.address, port = 2484, sid = aws_db_instance.${id}.db_name, protocol = "TCPS", server_dn_match = true }`,'Use owner-provided trusted RDS CA wallet and hostname/DN verification. Native1521 is not a client endpoint.'),
 ];
}

