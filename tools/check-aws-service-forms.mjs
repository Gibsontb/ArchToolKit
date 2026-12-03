/** Local browser-to-export regression checks. No cloud access.
 * PLAYWRIGHT_CORE may name an installed Playwright package; CHROME_PATH may select Chrome.
 * node tools/check-aws-service-forms.mjs
 * Optional --validate uses TERRAFORM_PATH to validate downloaded packages afterward.
 * --runtime-only [--region us-gov-west-1] checks navigation/retirement/eligibility without repeating exports.
 * --exports-only --only ID checks selected exports without repeating unrelated routing/lifecycle suites.
 * --from-entry ID further selects exports opened through one reviewed catalog feature/runtime entry.
 * --feature-routes-only checks multi-workflow feature navigation without repeating exports.
 */
import { createRequire } from 'node:module';
import { readFile, mkdir, mkdtemp } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import { openZip } from '../src/core/zip.ts';
import { ROOT, WORK_TMP } from './work.mjs';
import { publicTestKey } from './service-test-ssh.mjs';
import { AWS_SERVICE_AVAILABILITY, awsAvailabilityForResource } from '../src/cloud/aws-service-availability.ts';
import { AWS_RUNTIME_APIS } from '../src/cloud/aws-runtime-apis.ts';
import { AWS_KEYSPACES_CDC_SERVICE } from '../src/cloud/aws-keyspaces-cdc-service.ts';
import { AWS_ARC_SERVICE } from '../src/cloud/aws-arc-service.ts';
import { AWS_ARC_ZONAL_SERVICE,ARC_ZONAL_DURATIONS } from '../src/cloud/aws-arc-zonal-service.ts';
import { AWS_ARC_REGION_PLAN_SERVICE,ARC_PLAN_REGIONS } from '../src/cloud/aws-arc-region-plan-service.ts';
import { AWS_GAMELIFT_QUEUE_SERVICE,GAMELIFT_QUEUE_REGIONS } from '../src/cloud/aws-gamelift-queue-service.ts';
import { AWS_RDS_SQLSERVER_SERVICE } from '../src/cloud/aws-rds-sqlserver-service.ts';
import { AWS_PRICELIST_SERVICE } from '../src/cloud/aws-pricelist-service.ts';
import { AWS_EBS_PRICELIST_SERVICE } from '../src/cloud/aws-pricelist-ebs-service.ts';
import { AWS_CHIME_MEETINGS_SERVICE } from '../src/cloud/aws-chime-meetings-service.ts';
import { AWS_BLOCKCHAIN_QUERY_SERVICE } from '../src/cloud/aws-blockchain-query-service.ts';
import { AWS_LEGACY_ML_SERVICE } from '../src/cloud/aws-legacy-ml-service.ts';
import { AWS_SAGEMAKER_SERVICE } from '../src/cloud/aws-sagemaker-service.ts';
import { AWS_MGN_CUTOVER_SERVICE } from '../src/cloud/aws-mgn-cutover-service.ts';
import { AWS_MGN_SERVICE } from '../src/cloud/aws-mgn-service.ts';
import { AWS_AUTOSCALING_SERVICE } from '../src/cloud/aws-autoscaling-service.ts';
import { AWS_EBS_SERVICE } from '../src/cloud/aws-ebs-service.ts';
import { AWS_EFS_SERVICE } from '../src/cloud/aws-efs-service.ts';
import { AWS_ECS_SERVICE } from '../src/cloud/aws-ecs-service.ts';
import { AWS_ECS_APP_SERVICE } from '../src/cloud/aws-ecs-app-service.ts';
import { AWS_ECR_SERVICE,AWS_DYNAMODB_SERVICE } from '../src/cloud/aws-data-services.ts';
import { AWS_KMS_SERVICE,AWS_SECRETS_SERVICE } from '../src/cloud/aws-security-services.ts';
import { AWS_SQS_SERVICE,AWS_SNS_SERVICE } from '../src/cloud/aws-messaging-services.ts';
import { AWS_IAM_SERVICE } from '../src/cloud/aws-iam-service.ts';
import { AWS_LAMBDA_SERVICE } from '../src/cloud/aws-lambda-service.ts';
import { AWS_S3_SERVICE } from '../src/cloud/aws-s3-service.ts';
import { AWS_ROUTE53_SERVICE } from '../src/cloud/aws-route53-service.ts';
import { AWS_CLOUDWATCH_SERVICE,AWS_CLOUDWATCH_LOGS_SERVICE } from '../src/cloud/aws-observability-services.ts';
import { AWS_RDS_SERVICE } from '../src/cloud/aws-rds-service.ts';
import { AWS_ELASTICACHE_SERVICE } from '../src/cloud/aws-elasticache-service.ts';
import { AWS_EKS_SERVICE } from '../src/cloud/aws-eks-service.ts';
import { AWS_APPRUNNER_SERVICE,APP_RUNNER_REGIONS } from '../src/cloud/aws-apprunner-service.ts';
import { AWS_CLOUDFRONT_SERVICE } from '../src/cloud/aws-cloudfront-service.ts';
import { AWS_BACKUP_SERVICE } from '../src/cloud/aws-backup-service.ts';
import { AWS_ALB_SERVICE } from '../src/cloud/aws-alb-service.ts';
import { AWS_ACM_SERVICE } from '../src/cloud/aws-acm-service.ts';
import { AWS_WAF_SERVICE } from '../src/cloud/aws-waf-service.ts';
import { AWS_API_SERVICE } from '../src/cloud/aws-api-service.ts';
import { AWS_PRIVATE_API_SERVICE } from '../src/cloud/aws-private-api-service.ts';
import { AWS_EVENTBRIDGE_SERVICE } from '../src/cloud/aws-eventbridge-service.ts';
import { AWS_STEPFUNCTIONS_SERVICE } from '../src/cloud/aws-stepfunctions-service.ts';
import { AWS_SSM_SESSION_SERVICE } from '../src/cloud/aws-ssm-session-service.ts';
import { AWS_SSM_PATCHING_SERVICE } from '../src/cloud/aws-ssm-patching-service.ts';
import { AWS_ATHENA_SERVICE } from '../src/cloud/aws-athena-service.ts';
import { AWS_AURORA_SERVICE } from '../src/cloud/aws-aurora-service.ts';
import { AWS_SCHEDULER_SERVICE } from '../src/cloud/aws-scheduler-service.ts';
import { AWS_PIPES_SERVICE } from '../src/cloud/aws-pipes-service.ts';
import { AWS_REDSHIFT_PROVISIONED_SERVICE } from '../src/cloud/aws-redshift-provisioned-service.ts';
import { AWS_DRS_SERVICE } from '../src/cloud/aws-drs-service.ts';
import { AWS_DIRECTCONNECT_SERVICE } from '../src/cloud/aws-directconnect-service.ts';
import { AWS_STORAGEGATEWAY_SERVICE } from '../src/cloud/aws-storagegateway-service.ts';
import { AWS_MWAA_SERVICE } from '../src/cloud/aws-mwaa-service.ts';
import { AWS_ACCESS_ANALYZER_SERVICE } from '../src/cloud/aws-access-analyzer-service.ts';
import { AWS_APPFLOW_SERVICE } from '../src/cloud/aws-appflow-service.ts';
import { AWS_DSQL_SERVICE } from '../src/cloud/aws-dsql-service.ts';
import {AWS_BEDROCK_SERVICE} from '../src/cloud/aws-bedrock-service.ts';
import {bedrockInferenceRegions,bedrockFipsRegions} from '../src/cloud/aws-bedrock-files.ts';
import { AWS_DLM_SERVICE } from '../src/cloud/aws-dlm-service.ts';
import { AWS_NETWORKMONITOR_SERVICE } from '../src/cloud/aws-networkmonitor-service.ts';
import { AWS_INTERNETMONITOR_SERVICE } from '../src/cloud/aws-internetmonitor-service.ts';
import { AWS_CLOUDFRONT_KVS_SERVICE } from '../src/cloud/aws-cloudfront-kvs-service.ts';
import { AWS_APPINSIGHTS_SERVICE } from '../src/cloud/aws-appinsights-service.ts';
import { AWS_COGNITO_IDENTITY_SERVICE } from '../src/cloud/aws-cognito-identity-service.ts';
import { AWS_COGNITO_SERVICE } from '../src/cloud/aws-cognito-service.ts';
import { AWS_COGNITO_M2M_SERVICE } from '../src/cloud/aws-cognito-m2m-service.ts';
import { AWS_FIREHOSE_SERVICE } from '../src/cloud/aws-firehose-service.ts';
import { AWS_DOCDB_SERVICE } from '../src/cloud/aws-docdb-service.ts';
import { AWS_FSX_WINDOWS_SERVICE } from '../src/cloud/aws-fsx-windows-service.ts';
import { AWS_EMR_SERVERLESS_SERVICE,emrServerlessReleases } from '../src/cloud/aws-emr-serverless-service.ts';
import { emrServerlessZones } from '../src/cloud/aws-emr-serverless-regions.ts';
import { AWS_PRIVATECA_SERVICE } from '../src/cloud/aws-privateca-service.ts';
import { AWS_RBIN_SERVICE } from '../src/cloud/aws-rbin-service.ts';
import { AWS_PROFILER_SERVICE,profilerRegions } from '../src/cloud/aws-profiler-service.ts';
import { AWS_SWF_SERVICE } from '../src/cloud/aws-swf-service.ts';
import { AWS_LICENSEMANAGER_SERVICE } from '../src/cloud/aws-licensemanager-service.ts';
import { AWS_COST_ANOMALY_SERVICE } from '../src/cloud/aws-cost-anomaly-service.ts';
import { AWS_QUOTA_SERVICE,EC2_QUOTA_PROFILES } from '../src/cloud/aws-quota-service.ts';
import { AWS_SERVICECATALOG_SERVICE } from '../src/cloud/aws-servicecatalog-service.ts';
import { AWS_COSTHUB_SERVICE } from '../src/cloud/aws-costhub-service.ts';
import { AWS_COSTHUB_ENROLLMENT_SERVICE } from '../src/cloud/aws-costhub-enrollment-service.ts';
import { AWS_COSTHUB_DELEGATE_SERVICE } from '../src/cloud/aws-costhub-delegate-service.ts';
import { AWS_HEALTH_SERVICE } from '../src/cloud/aws-health-service.ts';
import { AWS_TAGGING_SERVICE } from '../src/cloud/aws-tagging-service.ts';
import { AWS_SUSTAINABILITY_SERVICE } from '../src/cloud/aws-sustainability-service.ts';
import { AWS_SECURITYIR_SERVICE } from '../src/cloud/aws-securityir-service.ts';
import { AWS_CLOUDDIRECTORY_SERVICE } from '../src/cloud/aws-clouddirectory-service.ts';
import { AWS_CLOUDDIRECTORY_SCHEMA_SERVICE } from '../src/cloud/aws-clouddirectory-schema-service.ts';
import { AWS_POLLY_SERVICE } from '../src/cloud/aws-polly-service.ts';
import { AWS_COMPREHENDMEDICAL_SERVICE } from '../src/cloud/aws-comprehendmedical-service.ts';
import { AWS_A2I_SERVICE } from '../src/cloud/aws-a2i-service.ts';
import { AWS_RAM_SERVICE } from '../src/cloud/aws-ram-service.ts';
import {SERVICE_ENTRY_GUIDANCE,setupRoutesForRegion} from '../src/cloud/service-entry-guidance.ts';
import { AWS_CODEARTIFACT_SERVICE } from '../src/cloud/aws-codeartifact-service.ts';
import { AWS_RESOURCE_EXPLORER_SERVICE } from '../src/cloud/aws-resource-explorer-service.ts';
import { AWS_COMPUTEOPTIMIZER_SERVICE } from '../src/cloud/aws-computeoptimizer-service.ts';
import { AWS_CODECONNECTIONS_SERVICE } from '../src/cloud/aws-codeconnections-service.ts';
import { AWS_ECS_SCALING_SERVICE } from '../src/cloud/aws-ecs-scaling-service.ts';
import { AWS_KINESIS_SERVICE } from '../src/cloud/aws-kinesis-service.ts';
import { AWS_DETECTIVE_SERVICE } from '../src/cloud/aws-detective-service.ts';
import { AWS_FSX_ONTAP_SERVICE } from '../src/cloud/aws-fsx-ontap-service.ts';
import {AWS_GUARDDUTY_SERVICE} from '../src/cloud/aws-guardduty-service.ts';
import {AWS_ACCOUNT_REGION_SERVICE}from'../src/cloud/aws-account-region-service.ts';
import {AWS_FSX_LUSTRE_SERVICE} from '../src/cloud/aws-fsx-lustre-service.ts';
import {AWS_FSX_OPENZFS_SERVICE} from '../src/cloud/aws-fsx-openzfs-service.ts';
import { AWS_DSQL_MULTIREGION_SERVICE } from '../src/cloud/aws-dsql-multiregion-service.ts';
import { AWS_CLOUDWAN_SERVICE } from '../src/cloud/aws-cloudwan-service.ts';
import { AWS_EKS_POD_IDENTITY_SERVICE } from '../src/cloud/aws-eks-pod-identity-service.ts';
import { AWS_INSTANCE_CONNECT_SERVICE } from '../src/cloud/aws-instance-connect-service.ts';
import { AWS_IVS_SERVICE } from '../src/cloud/aws-ivs-service.ts';
import { AWS_IVS_CHAT_SERVICE } from '../src/cloud/aws-ivs-chat-service.ts';
import { AWS_KINESIS_VIDEO_SERVICE } from '../src/cloud/aws-kinesis-video-service.ts';
import { AWS_WEBRTC_SERVICE } from '../src/cloud/aws-webrtc-service.ts';
import { AWS_WEBRTC_STORAGE_SERVICE } from '../src/cloud/aws-webrtc-storage-service.ts';
import { AWS_ELASTICACHE_SERVERLESS_SERVICE } from '../src/cloud/aws-elasticache-serverless-service.ts';
import { AWS_ELASTICACHE_SHARDED_SERVICE } from '../src/cloud/aws-elasticache-sharded-service.ts';
import { defaultValues } from '../src/kit/blueprint.ts';
import { addServicesFor } from '../src/cloud/add-service-catalog.ts';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright');
const subnet = 'subnet-0123456789abcdef0', secondSubnet = 'subnet-0123456789abcdef1', group = 'sg-0123456789abcdef0';
const role = name => 'arn:aws:iam::123456789012:role/' + name;
const regionPlanFixture=(primary,secondary,overrides={},service='arc-region-switch')=>[service,'aws_service_arc_region_asg_plan',{account:'123456789012',name:'approved-capacity',secondary,primaryAsg:'arn:aws:autoscaling:'+primary+':123456789012:autoScalingGroup:12345678-abcd-4bcd-8bcd-123456789abc:autoScalingGroupName/approved-primary',secondaryAsg:'arn:aws:autoscaling:'+secondary+':123456789012:autoScalingGroup:12345678-abcd-4bcd-8bcd-123456789abc:autoScalingGroupName/approved-secondary',executionRole:role('ApprovedExecution'),approvalRole:role('ApprovedHuman'),approved:'true',...overrides},'aws_caller_identity',undefined,primary];
const gameLiftFleet=(region,n=1)=>'arn:aws:gamelift:'+region+':123456789012:fleet/fleet-12345678-abcd-4bcd-8bcd-'+String(n).padStart(12,'0');
const gameLiftQueueFixture=(region,overrides={},service='amazon-gamelift')=>[service,'aws_service_gamelift_queue',{account:'123456789012',name:'approved-placements',fleets:GAMELIFT_QUEUE_REGIONS.map((r,i)=>gameLiftFleet(r,i+1)).join(','),topic:'arn:aws:sns:'+region+':123456789012:approved-events',key:'arn:aws:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true',...overrides},'aws_caller_identity',undefined,region];
const identityOnlyBlueprints=new Set(['aws_service_costhub_preferences','aws_service_costhub_enrollment','aws_service_costhub_delegate','aws_service_health_report','aws_service_tagging_report','aws_service_sustainability_carbon','aws_service_securityir_memberships','aws_service_clouddirectory_inventory','aws_service_clouddirectory_schema','aws_service_polly_speech','aws_service_comprehendmedical_sync','aws_service_a2i_private_loop','aws_service_keyspaces_cdc','aws_service_arc_zonal_shift','aws_service_arc_region_asg_plan','aws_service_gamelift_queue','aws_service_pricelist_ec2','aws_service_pricelist_ebs_gp3']);
const fixtures = [
  ...APP_RUNNER_REGIONS.flatMap((region,regionIndex)=>['digest','automatic','public'].map((mode,modeIndex)=>['aws-app-runner','aws_service_apprunner',{eligible:true,name:'app-check-'+regionIndex+'-'+modeIndex,repository:mode==='public'?'ECR_PUBLIC':'ECR',image:mode==='public'?'public.ecr.aws/example/application:release':'123456789012.dkr.ecr.'+region+'.amazonaws.com/application'+(mode==='automatic'?':release':'@sha256:'+'a'.repeat(64)),...(mode==='public'?{}:{automatic:mode==='automatic'}),size:AWS_APPRUNNER_SERVICE.inputs.find(i=>i.id==='size').options[(regionIndex*3+modeIndex)%11].value,health:mode==='public'?'TCP':'HTTP',environment:'{"APP_PATH":"${literal}","APP_MODE":"qualification"}',...(mode==='public'?{role:'arn:aws:iam::123456789012:role/AppRuntime',connector:'arn:aws:apprunner:'+region+':123456789012:vpcconnector/application/1/0123456789abcdef0123456789abcdef'}:{})},'aws_apprunner_service',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['EXTENDED','STANDARD'].flatMap(support_type=>['private','both'].flatMap(endpoint=>['ON_DEMAND','SPOT'].map(capacity=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',role=(name,account='123456789012')=>'arn:'+partition+':iam::'+account+':role/'+name,zero=support_type==='STANDARD'&&endpoint==='both'&&capacity==='SPOT';return['amazon-elastic-kubernetes-service','aws_service_eks',{name:'application-cluster',version:'1.34',support_type,subnets:'subnet-12345678,subnet-abcdef12',cluster_role:role('EksCluster'),node_role:role('EksNode'),admin:role('EksAdmin',capacity==='SPOT'?'234567890123':'123456789012'),endpoint,...(endpoint==='both'?{public_cidrs:'192.0.2.0/24'}:{}),capacity,...(zero?{minimum:0,desired:0,maximum:1}:{})},'aws_eks_node_group',undefined,region];})))),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['valkey','redis'].flatMap(engine=>[1,5].map(replicas=>['amazon-elasticache','aws_service_elasticache',{name:'application-cache',engine,version:engine==='redis'?'7.1':replicas===1?'7.2':'8.0',replicas,subnets:'subnet-12345678,subnet-abcdef12',groups:'sg-12345678',user_group:'application-users',port:replicas===5?6380:6379,snapshots:replicas===5?35:7,...(replicas===5?{kms:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}:{})},'aws_elasticache_replication_group',undefined,region]))),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['postgres','mysql','mariadb'].flatMap(engine=>['new','existing'].map(subnet_mode=>{const storage_type=engine==='postgres'?(subnet_mode==='new'?'gp3':'io1'):engine==='mysql'?(subnet_mode==='new'?'gp2':'io2'):'gp3';return['amazon-relational-database-service','aws_service_rds',{identifier:'application-database',engine,subnet_mode,...(subnet_mode==='new'?{subnet_ids:'subnet-12345678,subnet-abcdef12'}:{subnet_group:'application-subnets'}),security_group_ids:'sg-12345678',storage_type,...(['io1','io2'].includes(storage_type)?{iops:3000,max_storage_gib:200}:{max_storage_gib:110}),multi_az:engine==='mysql'?'true':'false',deletion_protection:subnet_mode==='existing'?'false':'true',kms_key:'alias/database',secret_kms_key:'alias/credentials',backup_window:'23:30-00:00',maintenance_window:'mon:00:00-mon:00:30'},'aws_db_instance',undefined,region];}))),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['linux','arm-ssh','windows-rdp','custom-existing','custom-existing-cpu'].map(mode=>['amazon-elastic-compute-cloud','aws_service_ec2',{instance_name:'application-server',subnet_id:'subnet-12345678',...(mode==='arm-ssh'?{architecture:'arm64',instance_type:'t4g.small',admin_access:'ssh',admin_cidrs:'192.0.2.0/24'}:{}),...(mode==='windows-rdp'?{image_source:'windows2022',admin_access:'rdp',admin_cidrs:'10.20.0.0/16',public_ip:'true',protect:'false',delete_root:'true',root_type:'gp2'}:{}),...(mode.startsWith('custom-existing')?{image_source:'custom',ami_id:'ami-12345678',security_mode:'existing',security_group_ids:'sg-12345678,sg-abcdef12',kms_key:'alias/application-root',key_name:'${literal}'}:{}),...(mode==='custom-existing-cpu'?{cpu_mode:'custom',cpu_cores:4,cpu_threads:'1',instance_type:'r7i.4xlarge'}:{})},'aws_instance',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>[false,true].flatMap(privateSubnets=>[false,true].flatMap(ipv6=>(privateSubnets?['none','single','per-az']:['none']).map(nat=>['amazon-virtual-private-cloud','aws_service_vpc',{name_prefix:'qualification-network',private_subnets:String(privateSubnets),...(privateSubnets?{nat_mode:nat}:{}),enable_ipv6:String(ipv6)},'aws_vpc',undefined,region])))),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>[60,10,20,30,3600].map((period,i)=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-cloudwatch','aws_service_cloudwatch',{name:'application-latency',namespace:'CWAgent',metric:'Latency',dimensions:'Service=application\nRoute=${literal}',period,threshold:0,statistic:['Average','Sum','Minimum','Maximum','SampleCount'][i],comparison:['GreaterThanThreshold','GreaterThanOrEqualToThreshold','LessThanThreshold','LessThanOrEqualToThreshold','GreaterThanThreshold'][i],missing:['missing','breaching','notBreaching','ignore','missing'][i],...(i===4?{evaluation:168,datapoints:168}:{}),...(i===1||i===2?{topic:'arn:'+partition+':sns:'+region+':234567890123:application-alerts'+(i===1?'.fifo':'')}:{})},'aws_cloudwatch_metric_alarm',undefined,region];})),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['default','no-expiry','key'].map(mode=>['amazon-cloudwatch-logs','aws_service_cloudwatch_logs',{name:'/apps/application',...(mode==='no-expiry'?{retention:'0'}:{}),...(mode==='key'?{retention:'90',kms_key:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}:{})},'aws_cloudwatch_log_group',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['public','private','A','AAAA','CNAME','MX','TXT','alias-A','alias-AAAA'].map(mode=>['amazon-route-53','aws_service_route53',...(()=>{const common={zone_id:'Z123456',owner:mode==='TXT'?'_domainkey':'application'};return[['public','private'].includes(mode)?{mode,zone_name:mode==='private'?'internal':'example.org',...(mode==='private'?{vpc_id:'vpc-12345678'}:{})}:mode.startsWith('alias-')?{mode:'alias',...common,alias_type:mode.slice(6),alias_name:'application.'+region+'.elb.amazonaws.com',alias_zone:'Z123789',alias_health:true}:{mode:'record',...common,record_type:mode,ttl:0,records:({A:'192.0.2.1\n192.0.2.2',AAAA:'2001:db8::1',CNAME:'application.example.net.',MX:'10 mail.example.net.',TXT:'a'.repeat(255)+'b'.repeat(255)+'c\nv=spf1 -all'})[mode]},['public','private'].includes(mode)?'aws_route53_zone':'aws_route53_record',undefined,region];})()])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['default','kms','dsse','governance','compliance','STANDARD_IA','ONEZONE_IA','INTELLIGENT_TIERING','GLACIER_IR','GLACIER','DEEP_ARCHIVE'].map(mode=>['amazon-simple-storage-service','aws_service_s3',{bucket_name:'application-storage-qualification',...(mode==='kms'?{encryption:'aws:kms',kms_key:'alias/storage',bucket_key:'false'}:{}),...(mode==='dsse'?{encryption:'aws:kms:dsse',kms_key:'alias/storage'}:{}),...(['governance','compliance'].includes(mode)?{lock_mode:mode.toUpperCase(),lock_days:365}:{}),...(mode==='governance'?{logging:'true',log_bucket:'application-access-logs',log_prefix:'${literal}/'}:{}),...(['STANDARD_IA','ONEZONE_IA','INTELLIGENT_TIERING','GLACIER_IR','GLACIER','DEEP_ARCHIVE'].includes(mode)?{transition_class:mode,transition_days:90,expire_days:400,noncurrent_days:30}:{})},'aws_s3_bucket',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['zip','zip-vpc','image'].map(mode=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['aws-lambda','aws_service_lambda',{function_name:'application-function',role_arn:'arn:'+partition+':iam::123456789012:role/application',package_type:mode==='image'?'Image':'Zip',...(mode==='image'?{image_uri:'234567890123.dkr.ecr.'+region+'.amazonaws.com/application@sha256:'+'a'.repeat(64),architecture:'arm64'}:{s3_bucket:'application-artifacts',s3_key:'function.zip',s3_version:'approved-version',runtime:'python3.13',handler:'app.handler'}),vpc:mode==='zip-vpc'?'true':'false',...(mode==='zip-vpc'?{subnet_ids:'subnet-12345678,subnet-abcdef12',security_group_ids:'sg-12345678'}:{}),reserved_concurrency:0,environment_json:'{"APP_MODE":"qualification","APP_PATH":"${literal}"}'},'aws_lambda_function',undefined,region];})),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['role','user','group','policy'].map(kind=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return ['aws-identity-and-access-management','aws_service_iam',{kind,name:'application-identity',path:'/application/',...(kind==='role'?{trust_json:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{Service:'lambda.amazonaws.com'},Action:'sts:AssumeRole'}]}),max_session_seconds:7200}:{}),permissions_json:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Action:'s3:GetObject',Resource:'arn:'+partition+':s3:::application-artifacts/*'}]}),...(kind!=='policy'?{policy_arns:'arn:'+partition+':iam::123456789012:policy/application/ReadOnly'}:{}),...(['role','user'].includes(kind)?{permissions_boundary:'arn:'+partition+':iam::123456789012:policy/application/Boundary'}:{})},'aws_iam_'+kind,undefined,region];})),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['standard','fifo-high','large'].map(mode=>['amazon-simple-queue-service','aws_service_sqs',{name:'application-work',...(mode==='fifo-high'?{queue_type:'fifo',fifo_throughput:'high',content_deduplication:'false',encryption:'kms',kms_key:'alias/application/messages',dlq:'new'}:{}),...(mode==='large'?{max_message_bytes:1048576,dlq:'new'}:{})},'aws_sqs_queue',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['default','https','fifo-standard-queue','fifo-group-queue','large-lambda','firehose'].map(mode=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-simple-notification-service','aws_service_sns',{name:'application-notifications',...(mode==='https'?{subscription_protocol:'https',endpoint:'https://example.org/notify',raw_delivery:'true'}:{}),...(['fifo-standard-queue','fifo-group-queue'].includes(mode)?{topic_type:'fifo',fifo_scope:mode==='fifo-group-queue'?'MessageGroup':'Topic',content_deduplication:mode==='fifo-group-queue'?'false':'true',subscription_protocol:'sqs',endpoint:'arn:'+partition+':sqs:'+region+':123456789012:application'+(mode==='fifo-group-queue'?'.fifo':''),raw_delivery:'true'}:{}),...(mode==='large-lambda'?{max_message_bytes:1048576,subscription_protocol:'lambda',endpoint:'arn:'+partition+':lambda:'+region+':123456789012:function:handler'}:{}),...(mode==='firehose'?{max_message_bytes:1000000,subscription_protocol:'firehose',endpoint:'arn:'+partition+':firehose:'+region+':123456789012:deliverystream/application',subscription_role:'arn:'+partition+':iam::123456789012:role/SnsFirehose'}:{})},'aws_sns_topic',undefined,region];})),
  ['amazon-simple-notification-service','aws_service_sns',{name:'email-notifications',subscription_protocol:'email',endpoint:'owner@example.org'},'aws_sns_topic'],
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['symmetric','multi-policy','signing','hmac'].map(mode=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['aws-key-management-service','aws_service_kms',{alias:'application/key',...(mode==='multi-policy'?{rotation:'false',multi_region:'true',policy_json:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{AWS:'arn:'+partition+':iam::123456789012:root'},Action:'kms:*',Resource:'*'}]})}:{}),...(mode==='signing'?{usage:'SIGN_VERIFY',signing_spec:'ECC_NIST_P256'}:{}),...(mode==='hmac'?{usage:'GENERATE_VERIFY_MAC',hmac_spec:'HMAC_256'}:{})},'aws_kms_key',undefined,region];})),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['container','initial','rotation'].map(mode=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['aws-secrets-manager','aws_service_secretsmanager',{secret_name:'application/credential',...(mode==='initial'?{initial_version:'true',recovery_days:7,kms_key:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}:{}),...(mode==='rotation'?{initial_version:'true',rotation:'true',rotation_lambda:'arn:'+partition+':lambda:'+region+':123456789012:function:rotate',kms_key:'alias/application/secret'}:{})},'aws_secretsmanager_secret',undefined,region];})),
  ...['us-east-1','eu-west-1'].map(region=>['amazon-machine-learning','aws_service_legacy_ml_inventory',{account:'123456789012',service_existing_customer:true,approved:'true'},'aws_caller_identity',undefined,region]),
  ...['current','historical'].map(time_mode=>['amazon-managed-blockchain-query','aws_service_blockchain_query_balance',{account:'123456789012',address:'0x1234567890aBCdEf1234567890abcdef12345678',time_mode,...(time_mode==='historical'?{at:'2025-01-01T00:00:00Z'}:{}),service_existing_customer:true,approved:'true'},'aws_caller_identity']),
  ...['amazon-chime-sdk-meetings','amazon-chime-sdk'].flatMap(service=>['us-east-1','us-west-2'].flatMap(region=>['us-east-1','us-east-2','us-west-1','us-west-2'].map(media_region=>[service,'aws_service_chime_meeting_inspect',{account:'123456789012',meeting:'arn:aws:chime:'+region+':123456789012:meeting/12345678-abcd-abcd-abcd-123456789abc',media_region,approved:'true'},'aws_caller_identity',undefined,region]))),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].map(region=>['aws-price-list-service','aws_service_pricelist_ec2',{account:'123456789012',instance:'m6i.large',approved:'true'},'aws_caller_identity',undefined,region]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].map(region=>['aws-price-list-service','aws_service_pricelist_ebs_gp3',{account:'123456789012',approved:'true'},'aws_caller_identity',undefined,region]),
  ...['c7g.xlarge','r7i.4xlarge'].map(instance=>['aws-price-list-service','aws_service_pricelist_ec2',{account:'123456789012',instance,approved:'true'},'aws_caller_identity']),
  ...[1,672,696,720,744].map(hours=>['aws-price-list-service','aws_service_pricelist_ec2',{account:'123456789012',hours,approved:'true'},'aws_caller_identity']),
  ...['us-east-1','us-gov-west-1'].flatMap(region=>['1','2'].map(cpu_threads=>['amazon-elastic-compute-cloud','aws_service_ec2',{instance_name:'approved-cpu-server',instance_type:'r7i.4xlarge',subnet_id:'subnet-0123456789abcdef0',cpu_mode:'custom',cpu_cores:4,cpu_threads},'aws_instance',undefined,region])),
  ['amazon-elastic-compute-cloud','aws_service_ec2',{instance_name:'default-cpu-server',subnet_id:'subnet-0123456789abcdef0',cpu_mode:'default'},'aws_instance'],
  ['amazon-elastic-compute-cloud','aws_service_ec2',{instance_name:'licensed-cpu-server',instance_type:'r7i.4xlarge',subnet_id:'subnet-0123456789abcdef0',image_source:'windows2022',cpu_mode:'custom',cpu_cores:4,cpu_threads:'2'},'aws_instance'],
  ['amazon-elastic-compute-cloud','aws_service_ec2',{instance_name:'custom-image-cpu',instance_type:'r7i.4xlarge',subnet_id:'subnet-0123456789abcdef0',image_source:'custom',ami_id:'ami-0123456789abcdef0',cpu_mode:'custom',cpu_cores:4,cpu_threads:'1'},'aws_instance'],
  ...GAMELIFT_QUEUE_REGIONS.flatMap(region=>['LATENCY','COST'].map(priority=>gameLiftQueueFixture(region,{priority}))),
  ...['60','120','600'].map(timeout=>gameLiftQueueFixture('us-east-1',{timeout})),
  ...['50','150','200'].map(latency=>gameLiftQueueFixture('us-east-1',{latency})),
  gameLiftQueueFixture('us-east-1',{fleets:gameLiftFleet('us-west-2')}),
  gameLiftQueueFixture('us-east-1',{fleets:[...GAMELIFT_QUEUE_REGIONS.map((r,i)=>gameLiftFleet(r,i+1)),gameLiftFleet('us-east-1',5)].join(',')}),
  gameLiftQueueFixture('us-west-2',{},'amazon-gamelift-servers'),
  ...ARC_PLAN_REGIONS.flatMap(primary=>ARC_PLAN_REGIONS.filter(secondary=>secondary!==primary).map(secondary=>regionPlanFixture(primary,secondary))),
  ...['50','75','125','150','200'].map(percent=>regionPlanFixture('us-east-1','us-west-2',{percent})),
  regionPlanFixture('us-east-1','us-west-2',{monitor:'autoscalingMaxInLast24Hours'}),
  ...[{approvalTimeout:1,scaleTimeout:1,rto:1},{approvalTimeout:240,scaleTimeout:240,rto:10080}].map(limits=>regionPlanFixture('us-east-1','us-west-2',limits)),
  ...['amazon-application-recovery-controller-arc','aws-route-53-application-recovery-controller'].map(service=>regionPlanFixture('us-east-1','us-west-2',{},service)),
  ...[['us-east-1','use1'],['us-east-2','use2'],['us-west-1','usw1'],['us-west-2','usw2']].flatMap(([region,zone])=>['app','net'].map(type=>['aws-arc-zonal-shift','aws_service_arc_zonal_shift',{account:'123456789012',resource:'arn:aws:elasticloadbalancing:'+region+':123456789012:loadbalancer/'+type+'/approved-lb/0123456789abcdef',away:zone+'-az1',duration:'15m',change:'CHG_12345',approved:'true'},'aws_caller_identity',undefined,region])),
  ...ARC_ZONAL_DURATIONS.filter(duration=>duration!=='15m').map(duration=>['aws-arc-zonal-shift','aws_service_arc_zonal_shift',{account:'123456789012',resource:'arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/approved-lb/0123456789abcdef',away:'use1-az1',duration,change:'CHG_12345',approved:'true'},'aws_caller_identity']),
  ...['amazon-application-recovery-controller-arc','aws-route-53-application-recovery-controller'].map(service=>[service,'aws_service_arc_zonal_shift',{account:'123456789012',resource:'arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/net/approved-lb/0123456789abcdef',away:'use1-az1',duration:'15m',change:'CHG_12345',approved:'true'},'aws_caller_identity']),
  ...['amazon-application-recovery-controller-arc','aws-route-53-application-recovery-controller','aws-route53-recovery-control-config'].flatMap(service=>['NEW','EXISTING'].map(cluster_mode=>[service,'aws_service_arc_routing_foundation',{account:'123456789012',name:'payments',cluster_mode,...(cluster_mode==='EXISTING'?{cluster:'arn:aws:route53-recovery-control::123456789012:cluster/12345678-abcd-4bcd-8bcd-123456789abc'}:{}),approved:'true'},'aws_route53recoverycontrolconfig_routing_control',undefined,'us-west-2'])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>['KEYS_ONLY','NEW_IMAGE','OLD_IMAGE','NEW_AND_OLD_IMAGES'].map(view=>['amazon-keyspaces-for-apache-cassandra','aws_service_keyspaces_cdc',{account:'123456789012',keyspace:'application',table:'records',view,approved:'true'},'aws_caller_identity',view==='KEYS_ONLY'?'amazon-keyspaces-streams':undefined,region])),
  ...['us-east-1','us-east-2','us-west-2'].flatMap(region=>[false,true].map(runtime=>{const account='123456789012',prefix='arn:aws:sagemaker:'+region+':'+account+':';return ['amazon-augmented-ai','aws_service_a2i_private_loop',{service_existing_customer:true,account,flow:prefix+'flow-definition/approved-flow',workteam:prefix+'workteam/private-crowd/approved-team',kms:'arn:aws:kms:'+region+':'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',loop:'approved-task-1',approved:'true'},'aws_caller_identity',runtime?'amazon-augmented-ai-runtime':undefined,region];})),
  ['amazon-a2i','aws_service_a2i_private_loop',{service_existing_customer:true,account:'123456789012',flow:'arn:aws:sagemaker:us-east-1:123456789012:flow-definition/approved-flow',workteam:'arn:aws:sagemaker:us-east-1:123456789012:workteam/private-crowd/approved-team',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',loop:'approved-task-1',approved:'true'},'aws_caller_identity'],
  ...['us-east-1','us-east-2','us-west-2'].flatMap(region=>['entities','phi','icd10cm','rxnorm','snomedct'].map((operation,i)=>['amazon-comprehend-medical','aws_service_comprehendmedical_sync',{account:'123456789012',operation,data:i%2?'health':'synthetic',...(i%2?{health_approved:'true'}:{}),approved:'true'},'aws_caller_identity',undefined,region])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap((region,i)=>['mp3','ogg_vorbis','pcm'].map((audio,j)=>['amazon-polly','aws_service_polly_speech',{account:'123456789012',engine:(i+j)%2?'neural':'standard',voice:(i+j)%2?'Matthew':'Joanna',audio,text_type:(i+j)%2?'ssml':'text',approved:'true'},'aws_caller_identity',undefined,region])),
  ...['us-east-1','us-east-2','us-west-2'].map(region=>['amazon-cloud-directory','aws_service_clouddirectory_schema',{service_existing_customer:true,account:'123456789012',schema:'arn:aws:clouddirectory:'+region+':123456789012:directory/Directory_1/schema/org/1',approved:'true'},'aws_caller_identity',undefined,region]),
  ...['us-east-1','us-east-2','us-west-2'].flatMap(region=>['identity','names'].map(content=>['amazon-cloud-directory','aws_service_clouddirectory_inventory',{service_existing_customer:true,account:'123456789012',states:'ENABLED,DISABLED,DELETED',content,approved:'true',...(content==='names'?{names_approved:'true'}:{})},'aws_caller_identity',undefined,region])),
  ...['us-east-1','us-east-2','us-west-2'].map(region=>['aws-security-incident-response','aws_service_securityir_memberships',{account:'123456789012',approved:'true'},'aws_caller_identity',undefined,region]),
  ...['both','lbm','mbm'].flatMap(method=>['none','service-region'].map(group=>['aws-sustainability','aws_service_sustainability_carbon',{account:'123456789012',start:'2025-01',end:'2026-01',method,group,approved:'true'},'aws_caller_identity'])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>['keys','values'].map(content=>['aws-resource-groups-tagging-api','aws_service_tagging_report',{account:'123456789012',types:'ec2:instance,s3:bucket',keys:'Environment',content,approved:'true',...(content==='values'?{values_approved:'true'}:{})},'aws_caller_identity',undefined,region])),
  ['tag-editor','aws_service_tagging_report',{account:'123456789012',content:'keys',approved:'true'},'aws_caller_identity'],
  ['taxonomy:resourcegroupstageditor','aws_service_tagging_report',{account:'123456789012',content:'values',approved:'true',values_approved:'true'},'aws_caller_identity'],
  ...['us-east-1','us-east-2'].flatMap(region=>['open,upcoming','closed'].map(statuses=>['aws-health','aws_service_health_report',{account:'123456789012',statuses,categories:'issue,scheduledChange,accountNotification',services:'EC2,RDS',approved:'true'},'aws_caller_identity',undefined,region])),
  ['cost-optimization-hub','aws_service_costhub_delegate',{account:'123456789012',organization:'o-abcdefghij',delegate:'210987654321',approved:'true'},'aws_caller_identity'],
  ...['standalone','member','management-account','organization'].flatMap(scope=>['existing','service-managed'].map(role=>['cost-optimization-hub','aws_service_costhub_enrollment',{account:'123456789012',scope,role,...(scope==='standalone'?{}:{organization:'o-abcdefghij'}),approved:'true',...(scope==='organization'?{organization_approved:'true'}:{})},'aws_caller_identity'])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>['staged','shared'].map(mode=>['aws-resource-access-manager','aws_service_ram_private_subnet',{name:'pilot-subnet',account:'123456789012',organization:'o-abcdefghij',vpc:'vpc-0123456789abcdef0',subnet:'subnet-0123456789abcdef0',version:'1',mode,...(mode==='shared'?{recipient:'210987654321',grant_approved:'true'}:{}),approved:'true'},'aws_ram_resource_share',undefined,region])),
  ...['BeforeDiscounts','AfterDiscounts'].flatMap(mode=>['None','All'].map((visibility,i)=>['cost-optimization-hub','aws_service_costhub_preferences',{account:'123456789012',billing:'regular',mode,visibility,term:i?'OneYear':'highest',payment:i?'NoUpfront':'highest',approved:'true'},'aws_caller_identity'])),
  ['cost-optimization-hub','aws_service_costhub_preferences',{account:'123456789012',billing:'bill-source',mode:'BeforeDiscounts',visibility:'None',term:'ThreeYears',payment:'PartialUpfront',approved:'true'},'aws_caller_identity'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].flatMap(region=>['staged','active'].flatMap(activation=>['out_only','in_out'].map(direction=>['application-auto-scaling','aws_service_ecs_cpu_scaling',{name:'migration-cpu',account:'123456789012',cluster:'existing-cluster',service:'existing-service',activation,direction,approved:'true'},'aws_appautoscaling_policy',undefined,region]))),
  ...['taxonomy:autoscaling','amazon-elastic-container-service'].map(service=>[service,'aws_service_ecs_cpu_scaling',{name:'migration-cpu',account:'123456789012',cluster:'existing-cluster',service:'existing-service',approved:'true'},'aws_appautoscaling_policy']),
  ...['us-east-1','us-east-2','us-west-2'].flatMap(region=>['GitHub','GitLab','Bitbucket'].map(provider=>['aws-codeconnections','aws_service_codeconnections_pending',{name:'migration-source',account:'123456789012',provider,approved:'true'},'aws_codeconnections_connection',undefined,region])),
  ['aws-codestar-connections','aws_service_codeconnections_pending',{name:'modern-source',account:'123456789012',provider:'GitLab',approved:'true'},'aws_codeconnections_connection'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>['baseline','enhanced'].map(history=>['aws-compute-optimizer','aws_service_computeoptimizer_ec2',{account:'123456789012',instance:'i-0123456789abcdef0',history,approved:'true'},'aws_computeoptimizer_recommendation_preferences',undefined,region])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map(region=>['aws-resource-explorer','aws_service_resource_explorer_local',{name:'migration-inventory',account:'123456789012',tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'},'aws_resourceexplorer2_view',undefined,region]),
  ...['npm','pypi','maven','nuget'].map((format,i)=>['aws-codeartifact','aws_service_codeartifact_repository',{domain:'migration-packages',repository:'approved-pilot',account:'123456789012',key:'arn:aws:kms:'+['us-east-1','us-east-2','us-west-2','us-east-1'][i]+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',format,approved:'true'},'aws_codeartifact_repository',undefined,['us-east-1','us-east-2','us-west-2','us-east-1'][i]]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map((region,i)=>['amazon-recycle-bin','aws_service_rbin_retention',{name:'migration-recovery',account:'123456789012',resource_type:i%2?'EC2_IMAGE':'EBS_SNAPSHOT',scope:i%2?'region_locked':'tag',...(i%2?{}:{tag_key:'MigrationWave',tag_value:'pilot-1'}),approved:'true'},'aws_rbin_rule',undefined,region]),
  ...['us-east-1','us-east-2','us-west-2'].flatMap(region=>['Default','AWSLambda'].map(platform=>['amazon-codeguru-profiler','aws_service_profiler_staged',{name:'migration-profiler',account:'123456789012',platform,approved:'true'},'aws_codeguruprofiler_profiling_group',undefined,region])),
  ...profilerRegions.flatMap(region=>['Default','AWSLambda'].map(platform=>['amazon-codeguru-profiler','aws_service_profiler_staged',{name:platform==='Default'?'A':'_'+'n'.repeat(254),account:'234567890123',platform,approved:'true'},'aws_codeguruprofiler_profiling_group',undefined,region])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map((region,i)=>['amazon-simple-workflow-service','aws_service_swf_domain',{name:'migration-workflow',account:'123456789012',days:['7','30','60','90','30','90'][i],approved:'true'},'aws_swf_domain',undefined,region]),
  ...['vCPU','Instance','Core','Socket'].flatMap((type,i)=>['soft','hard'].map((limit,j)=>['aws-license-manager','aws_service_licensemanager_manual',{name:'approved-entitlement',account:'123456789012',type,count:'256',limit,tenancy:type==='vCPU'?'EC2-Default':type==='Instance'?'EC2-DedicatedInstance':'EC2-DedicatedHost',...(type==='Core'?{min_cores:'8',max_cores:'32',affinity:'90'}:type==='Socket'?{min_sockets:'1',max_sockets:'4',affinity:'30'}:{min_vcpus:'4',max_vcpus:'64'}),...(type==='vCPU'?{optimized:'true'}:{}),stopped:'true',approved:'true'},'aws_licensemanager_license_configuration',undefined,['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1','us-east-1','us-gov-west-1'][i*2+j]])),
  ...['DAILY','WEEKLY','IMMEDIATE'].flatMap(frequency=>['absolute','percentage','and','or'].map(mode=>['taxonomy:costanomalydetection','aws_service_cost_anomaly_alert',{name:'migration-cost-alerts',account:'123456789012',monitor:'arn:aws:ce::123456789012:anomalymonitor/abcdef12-1234-4ea0-84cc-918a97d736ef',frequency,...(frequency==='IMMEDIATE'?{topic:'arn:aws:sns:us-east-1:123456789012:approved-cost-alerts'}:{emails:'billing-owner@example.com,platform-owner@example.com'}),mode,approved:'true'},'aws_ce_anomaly_subscription'])),
  ['aws-cost-explorer','aws_service_cost_anomaly_alert',{name:'billing-cost-alerts',account:'123456789012',monitor:'arn:aws:ce::123456789012:anomalymonitor/abcdef12-1234-4ea0-84cc-918a97d736ef',emails:'billing-owner@example.com',approved:'true'},'aws_ce_anomaly_subscription'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>['ondemand','spot'].map(profile=>['service-quotas','aws_service_ec2_quota',{account:'123456789012',profile,desired:'256',approved:'true'},'aws_servicequotas_service_quota',undefined,region])),
  ...Object.keys(EC2_QUOTA_PROFILES).filter(profile=>!['ondemand','spot'].includes(profile)).map((profile,i)=>['service-quotas','aws_service_ec2_quota',{account:'123456789012',profile,desired:'256',approved:'true'},'aws_servicequotas_service_quota',undefined,['us-east-1','us-east-2','us-west-1','us-west-2'][i%4]]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].flatMap(region=>['staged','consumer'].map(access=>['aws-service-catalog','aws_service_catalog_portfolio',{name:'migration-products',provider:'Approved Platform Team',product:'prod-abcdefghijklm',account:'123456789012',launch_role:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':iam::123456789012:role/catalog/ApprovedLaunch',access,...(access==='consumer'?{consumer_role:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':iam::123456789012:role/catalog/ApprovedConsumer',grant_approved:'true'}:{}),approved:'true'},'aws_servicecatalog_constraint',undefined,region])),
  ...['rsa2048','rsa4096','p256','p384'].map((profile,i)=>['aws-private-certificate-authority','aws_service_privateca_subordinate',{name:'reviewed-subordinate',account:'123456789012',common_name:'Approved Issuing CA G2',organization:'Approved Organization',profile,approved:'true'},'aws_acmpca_certificate_authority',undefined,['us-east-1','us-east-2','us-west-1','us-west-2'][i]]),
  ['aws-certificate-manager-private-certificate-authority','aws_service_privateca_subordinate',{name:'historical-ca',account:'123456789012',common_name:'Approved Issuing CA G2',organization:'Approved Organization',unit:'Platform PKI',approved:'true'},'aws_acmpca_certificate_authority'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map(location=>['amazon-cognito-identity','aws_service_cognito_identity_read',{name:'reviewed-identity',account:'123456789012',user_pool:location+'_Approved123',client:'approvedclient12345',bucket:'approved-shared-documents',kms:'arn:'+(location.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+location+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true'},'aws_cognito_identity_pool_roles_attachment',undefined,location]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map(location=>['amazon-cognito-identity','aws_service_cognito_identity_read',{name:'a'+'b'.repeat(38)+'c',account:'234567890123',user_pool:location+'_'+'A'.repeat(32),client:'a'.repeat(128),bucket:'a'.repeat(63),prefix:'a'.repeat(127)+'/',kms:'arn:'+(location.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+location+':234567890123:key/mrk-'+'a'.repeat(32),approved:'true'},'aws_cognito_identity_pool_roles_attachment',undefined,location]),
  ['amazon-cognito-identity-provider','aws_service_cognito',{name:'alias-web-auth',domain:'alias-web-signin-123456789012',callbacks:['https://app.example.com/callback']},'aws_cognito_user_pool'],
  ['amazon-cognito-identity-provider','aws_service_cognito_m2m',{name:'alias-machine-auth',domain:'alias-machine-123456789012',scopes:'read,write'},'aws_cognito_resource_server'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].map(location=>['amazon-cloudwatch-application-insights','aws_service_appinsights_ec2',{account:'123456789012',group:'reviewed-compute',instances:'i-12345678,i-abcdef12',tag_key:'MonitoringScope',tag_value:'reviewed-compute',approved:'true'},'aws_applicationinsights_application',undefined,location]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].flatMap(location=>[1,20].map(count=>['amazon-cloudwatch-application-insights','aws_service_appinsights_ec2',{account:'234567890123',group:count===1?'abc':'g'+'a'.repeat(63),instances:Array.from({length:count},(_,i)=>'i-'+String(i+1).padStart(17,'0')).join(','),tag_key:count===1?'Scope/Production:Team+Ops@':'T'+'k'.repeat(126),tag_value:count===1?'approved:production/v1':'v'.repeat(128),approved:'true'},'aws_applicationinsights_application',undefined,location])),
  ...['false','true'].map(enabled=>['amazon-cloudfront-keyvaluestore','aws_service_cloudfront_kvs_flag',{name:'reviewed-edge',account:'123456789012',enabled,approved:'true'},'aws_cloudfrontkeyvaluestore_key']),
  ...['abc','a'.repeat(50)].flatMap(name=>['false','true'].map(enabled=>['amazon-cloudfront-keyvaluestore','aws_service_cloudfront_kvs_flag',{name,account:'234567890123',enabled,approved:'true'},'aws_cloudfrontkeyvaluestore_key'])),
  ['amazon-cloudfront','aws_service_cloudfront_kvs_flag',{name:'reviewed-edge',account:'123456789012',approved:'true'},'aws_cloudfront_function'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].map((location,i)=>['amazon-cloudwatch-internet-monitor','aws_service_internetmonitor_vpc',{name:'reviewed-internet',account:'123456789012',vpcs:i%2?'vpc-12345678,vpc-abcdef12':'vpc-12345678',cities:i===3?500000:500,percentage:i===3?1:100,approved:'true'},'aws_internetmonitor_monitor',undefined,location]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(location=>[{percentage:1,cities:1,availability:0.125,performance:0.125},{percentage:37,cities:500000,availability:99.5,performance:0.25},{percentage:100,cities:500,availability:95,performance:95},{percentage:100,cities:500000,availability:100,performance:100}].map((profile,index)=>['amazon-cloudwatch-internet-monitor','aws_service_internetmonitor_vpc',{name:index%2?'a'.repeat(64):'abc',account:'234567890123',vpcs:Array.from({length:index%2?10:1},(_,i)=>'vpc-'+String(i+1).padStart(17,'0')).join(','),approved:'true',...profile},'aws_internetmonitor_monitor',undefined,location])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(location=>['TCP','ICMP'].map(protocol=>['amazon-cloudwatch-network-monitor','aws_service_networkmonitor_probe',{name:'reviewed-hybrid',account:'123456789012',subnet:'subnet-12345678',destination:'10.200.0.10',protocol,packet:protocol==='TCP'?1500:56,aggregation:protocol==='TCP'?'30':'60',approved:'true'},'aws_networkmonitor_probe',undefined,location])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(location=>['TCP','ICMP'].flatMap(protocol=>[56,1500,8500].map((packet,index)=>['amazon-cloudwatch-network-monitor','aws_service_networkmonitor_probe',{name:index===2?'_'+'n'.repeat(199):'A',account:'234567890123',subnet:'subnet-0123456789abcdef0',destination:['10.200.0.10','172.20.0.10','192.168.20.10'][index],protocol,...(protocol==='TCP'?{port:index===0?443:index===1?65535:1}:{}),packet,aggregation:index===1?'60':'30',approved:'true'},'aws_networkmonitor_probe',undefined,location]))),
  ['amazon-kinesis','aws_service_kinesis',{name:'alias-events',account:'123456789012',mode:'PROVISIONED',shards:2,consumer:'reviewed-consumer',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},'aws_kinesis_stream'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].map(location=>['amazon-detective','aws_service_detective_graph',{name:'reviewed-investigation',account:'123456789012',approved:'true'},'aws_detective_graph',undefined,location]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(location=>['abc','a'+'b'.repeat(38)+'c'].map(name=>['amazon-detective','aws_service_detective_graph',{name,account:'234567890123',approved:'true'},'aws_detective_graph',undefined,location])),
  ['taxonomy:fsxfornetappontap','aws_service_fsx_ontap',{account:'123456789012',name:'dedicated-ontap',deployment:'SINGLE_AZ_1',subnets:'subnet-0123456789abcdef0',clients:'sg-0123456789abcdef0',admins:'sg-0123456789abcdef1',client_cidrs:'10.20.0.0/24'},'aws_fsx_ontap_file_system'],
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].map((location,i)=>['amazon-data-lifecycle-manager','aws_service_dlm_volume_snapshots',{name:'reviewed-backups',account:'123456789012',volumes:'vol-12345678,vol-abcdef12',keys:'arn:aws:kms:'+location+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',role:'arn:aws:iam::123456789012:role/service-role/dlm-execution',tag_value:'reviewed-estate',interval:String([1,6,12,24][i]),retain:String([1,7,30,1000][i])},'aws_dlm_lifecycle_policy',undefined,location]),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap(region=>[1,2,3,4,6,8,12,24].map(interval=>['amazon-data-lifecycle-manager','aws_service_dlm_volume_snapshots',{name:interval===24?'a'+'b'.repeat(38)+'c':'abc',account:'234567890123',volumes:Array.from({length:interval===24?50:1},(_,i)=>'vol-'+(i+1).toString(16).padStart(17,'0')).join(','),keys:Array.from({length:interval===24?20:1},(_,i)=>'arn:aws:kms:'+region+':234567890123:key/mrk-'+(i+1).toString(16).padStart(32,'0')).join(','),role:'arn:aws:iam::234567890123:role/service-role/dlm-execution',tag_key:'BackupPlan',tag_value:'reviewed-estate',interval:String(interval),time:interval===24?'23:59':'00:00',retain:interval===24?'1000':'1'},'aws_dlm_lifecycle_policy',undefined,region])),
  ...['us-east-1','us-east-2','us-west-2'].flatMap(location=>['us-east-1','us-east-2','us-west-2'].filter(peer=>peer!==location).map(peer=>{const witness=['us-east-1','us-east-2','us-west-2'].find(region=>![location,peer].includes(region));const key=region=>'arn:aws:kms:'+region+':123456789012:key/'+(location==='us-west-2'&&peer==='us-east-2'?'mrk-'+'a'.repeat(32):'12345678-abcd-4bcd-8bcd-123456789abc');return ['amazon-aurora-dsql','aws_service_dsql_private_pair',{name:'reviewed-pair',account:'123456789012',kms:key(location),peer_kms:key(peer),subnets:['subnet-12345678','subnet-abcdef12'],clients:'sg-12345678',peer_subnets:['subnet-12345679','subnet-abcdef13'],peer_clients:'sg-12345679',role:'arn:aws:iam::123456789012:role/application',peer_region:peer,witness_region:witness},'aws_dsql_cluster_peering',undefined,location];})),
  ...['us-east-1','us-east-2','us-west-2'].map(location=>['amazon-aurora-dsql','aws_service_dsql_private_single',{name:'reviewed-database',account:'123456789012',kms:'arn:aws:kms:'+location+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:['subnet-12345678','subnet-abcdef12'],clients:location==='us-west-2'?'sg-12345678,sg-abcdef12':'sg-12345678',role:'arn:aws:iam::123456789012:role/application'},'aws_dsql_cluster',undefined,location]),
  ...['us-east-1','us-west-2'].flatMap(region=>['Account','Contact','Opportunity'].flatMap(object=>[['Id'],['Name'],['Id','Name']].flatMap(fields=>['JSON','CSV'].map(format=>['amazon-appflow','aws_service_appflow_salesforce_s3',{name:'reviewed-export',account:'123456789012',profile:'approved-private-salesforce',instance:'https://approved.my.salesforce.com',bucket:'approved-flow-output',kms:'arn:aws:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',object,fields,format},'aws_appflow_flow',undefined,region])))),
  ...[['2.11.2','mw1.small'],['2.11.0','mw1.medium'],['2.10.3','mw1.large']].map(([version,size])=>['amazon-mwaa','aws_service_mwaa_private',{name:'reviewed-workflows',account:'123456789012',bucket:'approved-airflow-dags',role:'approved-airflow-execution',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:['subnet-12345678','subnet-abcdef12'],group:'sg-12345678',version,size},'aws_mwaa_environment']),
  ...['READ_ONLY','READ_WRITE'].flatMap(mode=>['RootSquash','AllSquash'].map(squash=>['aws-storage-gateway','aws_service_storagegateway_nfs',{name:'approved-files',account:'123456789012',gateway:'arn:aws:storagegateway:us-east-1:123456789012:gateway/sgw-1234ABCD',bucket:'approved-file-storage',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',audit:'/approved/file-audit',clients:'10.20.0.0/24',mode,squash,...(squash==='AllSquash'?{permissions:'OWNER',storage:'S3_INTELLIGENT_TIERING'}:{})},'aws_storagegateway_nfs_file_share'])),
  ...['none','vpc'].map(attachment=>['aws-cloud-wan','aws_service_cloudwan_isolated_core',{name:'isolated-core',account:'123456789012',attachment,edges:['us-east-1','us-west-2'],...(attachment==='vpc'?{vpc:'vpc-12345678',subnets:['subnet-12345678','subnet-abcdef12']}:{})},'aws_networkmanager_core_network']),
  ...[['FRR','eth0'],['CISCO','TenGigabitEthernet0/0/0'],['JUNOS','xe-0/0/0']].map(([vendor,port])=>['aws-direct-connect','aws_service_directconnect_private_vif',{name:'private-vif',account:'123456789012',connection:'dxcon-1234abcd',connection_name:'approved-circuit',gateway:'12345678-abcd-4bcd-8bcd-123456789abc',gateway_name:'approved-gateway',onprem:'10.20.0.0/16',cloud:'10.100.0.0/16',vendor,port},'aws_dx_private_virtual_interface']),
  ...['us-east-1','us-gov-west-1'].flatMap(location=>['DRILL','RECOVERY'].map(mode=>{const partition=location.startsWith('us-gov-')?'aws-us-gov':'aws';return ['aws-elastic-disaster-recovery','aws_service_drs_recovery',{name:'recovery',mode,source:'arn:'+partition+':drs:'+location+':123456789012:source-server/s-0123456789abcdef0',snapshot:'pit-0123456789abcdef0',template:'lt-0123456789abcdef0',subnet,staging:secondSubnet,groups:group,staging_groups:'sg-0123456789abcdef1',kms:'arn:'+partition+':kms:'+location+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},'terraform_data',undefined,location];})),
  ...['ra3.xlplus','ra3.4xlarge','ra3.16xlarge'].map(node=>['amazon-redshift','aws_service_redshift_provisioned',{name:'warehouse',subnets:[subnet,secondSubnet],clients:[group],kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',secret_kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abd',log_kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abe',node},'aws_redshift_cluster']),
  ...['SSE-SQS','KMS'].flatMap(encryption=>[false,true].map(fifo=>['amazon-eventbridge-pipes','aws_service_pipes_sqs_lambda',{name:'application',source:'arn:aws:sqs:us-east-1:123456789012:source'+(fifo?'.fifo':''),dlq:'arn:aws:sqs:us-east-1:123456789012:failed'+(fifo?'.fifo':''),target:'arn:aws:lambda:us-east-1:123456789012:function:ApprovedBatch:3',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',encryption,...(encryption==='KMS'?{queue_key:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abd'}:{})},'aws_pipes_pipe'])),
  ...['us-east-1','us-east-2','us-west-1','us-west-2'].flatMap((region,index)=>['SSE-SQS','KMS'].flatMap(encryption=>[false,true].map(fifo=>{
    const key='arn:aws:kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32);
    return ['amazon-eventbridge-pipes','aws_service_pipes_sqs_lambda',{name:index===0?'a'.repeat(48):'regional-pipe',source:'arn:aws:sqs:'+region+':123456789012:source'+(fifo?'.fifo':''),dlq:'arn:aws:sqs:'+region+':123456789012:failed'+(fifo?'.fifo':''),target:'arn:aws:lambda:'+region+':123456789012:function:ApprovedBatch:3',kms:key,encryption,...(encryption==='KMS'?{queue_key:key}:{}),batch:fifo?10:1,window:fifo?0:300,enabled:index%2===1},'aws_pipes_pipe',undefined,region];
  }))),
  ...['RATE','DAILY','WEEKLY','MONTHLY','ONCE'].map(mode=>['amazon-eventbridge-scheduler','aws_service_scheduler_lambda',{name:'nightly',target:'arn:aws:lambda:us-east-1:123456789012:function:ApprovedJob:3',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',mode,...(mode==='ONCE'?{timestamp:'2027-01-01T03:00:00'}:{})},'aws_scheduler_schedule']),
  ...['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].flatMap((region,index)=>['RATE','DAILY','WEEKLY','MONTHLY','ONCE'].map((mode,mi)=>{
    const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',timezone=['UTC','America/New_York','America/Chicago','America/Denver','America/Los_Angeles','Europe/London','Europe/Paris','Asia/Tokyo','Australia/Sydney'][(index*5+mi)%9];
    return ['amazon-eventbridge-scheduler','aws_service_scheduler_lambda',{name:index===0?'a'.repeat(48):'regional-schedule',target:'arn:'+partition+':lambda:'+region+':123456789012:function:ApprovedJob:3',kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32),mode,timezone,payload:'{"x":true,"n":0,"unicode":"é"}',attempts:index%2?0:185,age:index%2?60:86400,enabled:index%2===1,...(mode==='RATE'?{interval:index%2?2:1,unit:['minutes','hours','days'][index%3]}:{}),...(['DAILY','WEEKLY','MONTHLY'].includes(mode)?{hour:index%2?23:0,minute:index%2?59:0}:{}),...(mode==='WEEKLY'?{weekday:['MON','TUE','WED','THU','FRI','SAT'][index]}:{}),...(mode==='MONTHLY'?{day:[1,28,29,30,31,1][index]}:{}),...(mode==='ONCE'?{timestamp:'2028-02-29T03:00:00'}:{})},'aws_scheduler_schedule',undefined,region];
  })),
  ['amazon-eventbridge-scheduler','aws_service_scheduler_lambda',{name:'sunday',target:'arn:aws:lambda:us-east-1:123456789012:function:ApprovedJob:3',kms:'arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32),mode:'WEEKLY',weekday:'SUN'},'aws_scheduler_schedule'],
  ...['valkey7','valkey8','redis7'].map(profile=>['amazon-elasticache','aws_service_elasticache_sharded',{name:'application-shards',account:'123456789012',subnets:[subnet,secondSubnet],clients:[group],parameter_group:'approved-cluster-params',group:'application-group',user:'application-user',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',profile},'aws_elasticache_replication_group']),
  ...['valkey8','valkey7','redis7'].map(profile=>['amazon-elasticache','aws_service_elasticache_serverless',{name:'application-cache',account:'123456789012',subnets:[subnet,secondSubnet],clients:[group],group:'application-group',user:'application-user',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',profile,...(profile==='valkey7'?{prescale:true}:{})},'aws_elasticache_serverless_cache']),
  ['amazon-kinesis-video-streams','aws_service_webrtc_storage',{name:'retained-peers',account:'123456789012',channel:'arn:aws:kinesisvideo:us-east-1:123456789012:channel/approved-peer/1234567890123',stream:'arn:aws:kinesisvideo:us-east-1:123456789012:stream/approved-video/1234567890123',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',master:role('PeerMaster'),viewer:role('PeerViewer'),approved:true},'aws_iam_role_policy'],
  ['amazon-kinesis-video-streams','aws_service_webrtc_signaling',{name:'approved-peers',account:'123456789012',stack_role:role('SignalingStack'),master:role('PeerMaster'),viewer:role('PeerViewer'),approved:true},'aws_cloudformation_stack'],
  ...['LIVE','ARCHIVE'].map(consumer_mode=>['amazon-kinesis-video-streams','aws_service_kinesis_video',{name:'approved-video',account:'123456789012',device:'camera-lab',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',producer:role('VideoProducer'),consumer:role('VideoConsumer'),approved:true,consumer_mode,retention:consumer_mode==='LIVE'?0:24},'aws_kinesis_video_stream']),
  ['amazon-ivs-chat','aws_service_ivs_chat',{name:'moderated-chat',account:'123456789012',reviewer:'arn:aws:lambda:us-east-1:123456789012:function:ReviewChat:7',logging:'arn:aws:ivschat:us-east-1:123456789012:logging-configuration/AbCdEf123456',log_group:'/approved/chat',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:true},'aws_ivschat_room'],
  ['amazon-interactive-video-service','aws_service_ivs_channel',{name:'recorded-video',account:'123456789012',playback_key:'arn:aws:ivs:us-east-1:123456789012:playback-key/AbCdEf123456',distribution:true,recording:'EXISTING',recording_arn:'arn:aws:ivs:us-east-1:123456789012:recording-configuration/AbCdEf123456',recording_bucket:'approved-recordings',recording_approved:true},'aws_ivs_channel'],
  ...['BASIC','STANDARD'].map(type=>['amazon-interactive-video-service','aws_service_ivs_channel',{name:'approved-video',account:'123456789012',type,latency:type==='BASIC'?'NORMAL':'LOW',playback_key:'arn:aws:ivs:us-east-1:123456789012:playback-key/AbCdEf123456',distribution:true},'aws_ivs_channel']),
  ...['SSH','RDP'].map(protocol=>['aws-ec2-instance-connect','aws_service_instance_connect',{name:'admin-access',account:'123456789012',subnet,target_group:group,destination:'10.20.30.40',role:role('Admin'),protocol},'aws_ec2_instance_connect_endpoint']),
  ...['READ','WRITE'].map(access=>['amazon-elastic-kubernetes-service','aws_service_eks_pod_identity_s3',{name:'application',cluster:'arn:aws:eks:us-east-1:123456789012:cluster/private-cluster',nodegroup:'application',agent_version:'v1.3.0-eksbuild.1',namespace:'application',service_account:'application',bucket:'application-data',vpce:'vpce-0123456789abcdef0',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/probes/pod-identity@sha256:'+'a'.repeat(64),access,...(access==='WRITE'?{kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}:{})},'aws_eks_pod_identity_association']),
  ...['IMAGE','ARCHIVE'].map(artifact=>['amazon-sagemaker-ai','aws_service_sagemaker_endpoint',{name:'model-serving',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/inference/model@sha256:'+'a'.repeat(64),kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:[subnet,secondSubnet],clients:[group],role:role('ModelApplication'),artifact,...(artifact==='ARCHIVE'?{bucket:'approved-models',key:'releases/v1/model.tar.gz',version:'approved-version',etag:'a'.repeat(32),endpoint:'FIPS',count:2}: {})},'aws_sagemaker_endpoint',...(artifact==='IMAGE'?['amazon-sagemaker-runtime']:[])]),
  ['amazon-sagemaker','aws_service_sagemaker_endpoint',{name:'historical-model',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/inference/model@sha256:'+'a'.repeat(64),kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',subnets:[subnet,secondSubnet],clients:[group],role:role('ModelApplication')},'aws_sagemaker_endpoint'],
  ...['aws_service_mgn_pilot','aws_service_mgn_cutover'].flatMap(id=>['AUTO','STANDARD'].map(endpoint=>['aws-application-migration-service',id,{name:'pilot',source:'arn:aws:mgn:us-east-1:123456789012:source-server/s-0123456789abcdef0',template:'lt-0123456789abcdef0',subnet,staging:secondSubnet,groups:group,staging_groups:'sg-0123456789abcdef1',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',endpoint},'terraform_data'])),
  ['aws-transform-mgn','aws_service_mgn_cutover',{name:'production',source:'arn:aws:mgn:us-east-1:123456789012:source-server/s-0123456789abcdef0',template:'lt-0123456789abcdef0',subnet,staging:secondSubnet,groups:group,staging_groups:'sg-0123456789abcdef1',kms:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},'terraform_data'],
  ...['aws_service_mgn_pilot','aws_service_mgn_cutover'].flatMap(id=>['us-gov-west-1','eu-west-1'].map(region=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['aws-application-migration-service',id,{name:'regional-pilot',source:'arn:'+partition+':mgn:'+region+':123456789012:source-server/s-0123456789abcdef0',template:'lt-0123456789abcdef0',subnet,staging:secondSubnet,groups:group,staging_groups:'sg-0123456789abcdef1',kms:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'},'terraform_data',undefined,region];})),
  ...['OWNER_DACL','OWNER_DACL_SACL'].map(security=>['aws-datasync','aws_service_datasync_smb_fsx_windows',{name:'windows-migration',agent:'arn:aws:datasync:us-east-1:123456789012:agent/agent-0123456789abcdef0',server:'files.example.com',path:'/Finance$/Reports',user:'SourceReader',domain:'EXAMPLE',ntlm_allowed:true,filesystem:'fs-0123456789abcdef0',group,target_user:'FsxMigration',target_domain:security==='OWNER_DACL'?'EXAMPLE':'OTHER',relationship:security==='OWNER_DACL'?'SAME':'TRUSTED',security,...(security==='OWNER_DACL_SACL'?{overwrite:'ALWAYS'}:{})},'aws_datasync_location_fsx_windows_file_system']),
  ...['EXAMPLE', ''].map(domain => ['aws-datasync', 'aws_service_datasync_smb_s3', { name:'windows-files', agent:'arn:aws:datasync:us-east-1:123456789012:agent/agent-0123456789abcdef0', server:'files.example.com', path:'/Finance$/Reports', user:'MigrationReader', domain, ntlm_allowed:true, bucket:'application-landing', role:role('DataSyncS3'), ...(domain ? {} : { overwrite:'ALWAYS', bandwidth:12.5 }) }, 'aws_datasync_location_smb']),
  ['amazon-elastic-file-system', 'aws_service_efs', { name:'migration-files', subnets:[subnet, secondSubnet], groups:[group], throughput:'elastic', accesspoint:'PRESERVE' }, 'aws_efs_access_point'],
  ['amazon-elastic-file-system', 'aws_service_efs', { name:'application-files', subnets:[subnet, secondSubnet], groups:[group], throughput:'provisioned', mibps:128, accesspoint:'ENFORCE', ap_path:'/applications/payments', ap_uid:2000, ap_gid:3000, ap_permissions:'0700' }, 'aws_efs_access_point'],
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['bursting','provisioned','elastic'].map((throughput,index)=>['amazon-elastic-file-system','aws_service_efs',{name:'regional-files',subnets:[subnet,secondSubnet],groups:[group],throughput,...(throughput==='provisioned'?{mibps:1.5}:{}),backups:index!==1,accesspoint:['NONE','PRESERVE','ENFORCE'][index]},index===0?'aws_efs_mount_target':'aws_efs_access_point',undefined,region])),
  ...['NEVER', 'ALWAYS'].map(overwrite => ['aws-datasync', 'aws_service_datasync_nfs_efs', { name:'application-efs-transfer', agent:'arn:aws:datasync:us-east-1:123456789012:agent/agent-0123456789abcdef0', server:'nfs.example.com', path:'/exports/application', filesystem:'fs-0123456789abcdef0', accesspoint:'fsap-0123456789abcdef0', mount:'fsmt-0123456789abcdef0', subnet, group, role:role('DataSyncEfs'), overwrite, ...(overwrite === 'ALWAYS' ? { version:'NFS3', bandwidth:12.5, logging:'TRANSFER' } : {}) }, 'aws_datasync_location_efs']),
  ...['900', '3600'].map(duration => ['iam-roles-anywhere', 'aws_service_rolesanywhere', { name: 'artifact-reader', ca: 'arn:aws:acm-pca:us-east-1:123456789012:certificate-authority/12345678-abcd-4bcd-8bcd-123456789abc', subject: 'artifact-workload', issuer: 'Workload Issuing CA', bucket: 'application-artifacts', duration, ...(duration === '3600' ? { kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_rolesanywhere_profile']),
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>(region.startsWith('us-gov-')?['Linux','Windows']:['Linux','Windows','MacOS']).map((os,osIndex)=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return ['taxonomy:systemsmanagersessionmanager','aws_service_ssm_session',{name:'project-session-'+index+'-'+os.toLowerCase(),os,nodes:os==='MacOS'?['i-0123456789abcdef0']:['i-0123456789abcdef0','mi-0123456789abcdef1'],operator:'arn:'+partition+':iam::123456789012:role/path/SessionOperator',node_roles:['arn:'+partition+':iam::123456789012:role/path/ManagedNodes'],session_kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+ 'a'.repeat(32),log_kms:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',idle:index%2?60:1,maximum:index%2?1440:60,retention:['7','14','30','60','90','180','365'][(index*3+osIndex)%7]},'aws_ssm_document',undefined,region]})),
  ...['Linux', 'Windows'].map(os => ['taxonomy:systemsmanagersessionmanager', 'aws_service_ssm_session', { name: 'project-session-' + os.toLowerCase(), os, nodes: ['i-0123456789abcdef0', 'mi-0123456789abcdef1'], operator: role('SessionOperator'), node_roles: [role('ManagedNodes'), role('HybridNodes')], session_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', log_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abd' }, 'aws_ssm_document']),
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['WINDOWS','AMAZON_LINUX_2','AMAZON_LINUX_2023','REDHAT_ENTERPRISE_LINUX'].flatMap((os,osIndex)=>['Scan','Install'].map((operation,operationIndex)=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',high=(index+operationIndex)%2===0;return ['aws-systems-manager','aws_service_ssm_patching',{name:'patching-'+index+'-'+osIndex+'-'+operationIndex,os,operation,reboot:index%2?'RebootIfNeeded':'NoReboot',group:'application-pilot',role:'arn:'+partition+':iam::123456789012:role/path/PatchWindow',kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+ 'a'.repeat(32),enabled:high?'YES':'NO',approval_days:high?100:0,duration:high?24:1,cutoff:high?23:0,concurrency:high?50:1,errors:high?50:0,schedule:AWS_SSM_PATCHING_SERVICE.inputs.find(i=>i.id==='schedule').options[(index+osIndex)%3].value,timezone:AWS_SSM_PATCHING_SERVICE.inputs.find(i=>i.id==='timezone').options[(index*4+osIndex+operationIndex)%9].value,log_retention:['7','14','30','60','90','180','365'][(index*4+osIndex+operationIndex)%7]},'aws_ssm_patch_baseline',undefined,region]}))),
  ...['WINDOWS', 'AMAZON_LINUX_2', 'AMAZON_LINUX_2023', 'REDHAT_ENTERPRISE_LINUX'].map(os => [os === 'AMAZON_LINUX_2' ? 'amazon-simple-systems-manager-ssm' : 'aws-systems-manager', 'aws_service_ssm_patching', { name: 'application-patching', os, group: 'application-pilot', role: role('PatchWindow'), kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', ...(os === 'WINDOWS' ? { operation: 'Install', reboot: 'RebootIfNeeded' } : {}), ...(os === 'REDHAT_ENTERPRISE_LINUX' ? { enabled: 'YES', timezone: 'Europe/London', concurrency: 2 } : {}) }, 'aws_ssm_patch_baseline']),
  ...['NEW', 'EXISTING'].map(create => ['amazon-keyspaces-for-apache-cassandra', 'aws_service_keyspaces', { name: 'application_records', keyspace: 'application', create, role: role('CassandraApplication'), kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', ...(create === 'EXISTING' ? { capacity: 'PROVISIONED', reads: 50, writes: 25, access: 'WRITE', ttl: 3600, timestamps: 'YES', columns: [['tenant', 'text', 'PARTITION', ''], ['region', 'text', 'PARTITION', ''], ['record_id', 'uuid', 'CLUSTERING', 'DESC'], ['summary', 'text', 'STATIC', ''], ['payload', 'text', 'REGULAR', '']] } : {}) }, 'aws_keyspaces_table']),
  ...['NEW', 'EXISTING'].map(host => ['aws-database-migration-service', 'aws_service_dms_postgres', { name: 'application-cdc-' + host.toLowerCase(), mode: 'full-load-and-cdc', host, ...(host === 'NEW' ? { version: '3.5.4', subnets: [subnet, secondSubnet], groups: [group] } : { existing: 'approved-migration-host' }), secret_role: role('DmsSecrets'), source_secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:source-migration-abcdef', source_database: 'application', source_certificate: 'arn:aws:dms:us-east-1:123456789012:cert:ABCDEFGHIJKLMNOPQRSTUVWXYZ', target_secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:target-migration-abcdef', target_database: 'application', target_certificate: 'arn:aws:dms:us-east-1:123456789012:cert:ABCDEFGHIJKLMNOPQRSTUVWXYZ', tables: [['public', 'customer_records'], ['public', 'order_items']] }, 'aws_dms_replication_task']),
  ...['READ', 'WRITE'].map(access => ['aws-transfer-family', 'aws_service_transfer_efs', { name: 'application-efs-sftp-' + access.toLowerCase(), access, subnets: [subnet, secondSubnet], clients: [group], filesystem: 'fs-0123456789abcdef0', role: role('TransferEfs'), logging_role: role('TransferLogs'), users: 'alice | 1001 | 1001 | ' + publicTestKey('rsa') + '\nalice | 1001 | 1001 | ' + publicTestKey('nistp256') + '\nbob | 1002 | 1002 | ' + publicTestKey('rsa'), ...(access === 'WRITE' ? { policy: 'TransferSecurityPolicy-FIPS-2025-03' } : {}) }, 'aws_transfer_server']),
  ['aws-transfer-family', 'aws_service_transfer_sftp', { name: 'application-sftp-rotation', subnets: [subnet, secondSubnet], groups: [group], bucket: 'application-files', role: role('TransferAccess'), users: [['alice', publicTestKey()], ['bob', publicTestKey()]], additional_keys: 'alice | laptop | ' + publicTestKey('rsa') + '\nalice | recovery | ' + publicTestKey('nistp256') + '\nbob | laptop | ' + publicTestKey('rsa') }, 'aws_transfer_ssh_key'],
  ...['3.9.x', '3.9.x.kraft', '4.2.x.kraft'].map(version => ['amazon-managed-streaming-for-apache-kafka', 'aws_service_msk_provisioned', { name: 'application-standard-kafka', role: role('KafkaApplication'), version, subnets: version === '3.9.x' ? [subnet, secondSubnet] : [subnet, secondSubnet, 'subnet-0123456789abcdef2'], clients: [group], topics: 'orders,events', groups: 'application-workers', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', log_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abd', ...(version === '4.2.x.kraft' ? { per_az: 2, size: 'kafka.m7g.large', access: 'WRITE', create_topics: 'YES' } : {}) }, 'aws_msk_cluster']),
  ...['CRAWL_EVERYTHING', 'CRAWL_NEW_FOLDERS_ONLY'].map(recrawl => ['aws-glue', 'aws_service_glue_crawler', { name: 'application-crawler', database: 'application', role: role('GlueExecution'), bucket: 'application-source', recrawl, ...(recrawl === 'CRAWL_NEW_FOLDERS_ONLY' ? { sample: 25, kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_glue_crawler']),
  ['amazon-cognito', 'aws_service_cognito_m2m', { name: 'application-machine', domain: 'application-machine-123456789012', scopes: 'read,write' }, 'aws_cognito_resource_server'],
  ...['us-east-1','us-west-2','us-gov-west-1'].flatMap(region=>[false,true].map(keyed=>['amazon-cognito','aws_service_cognito_m2m',{name:'application-machine',domain:'application-machine-123456789012',scopes:'read,write,read',minutes:keyed?1440:5,kms:keyed?'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc':''},'aws_secretsmanager_secret_version',undefined,region])),
  ...['HA', 'EFS', 'EBS'].map(layout => ['amazon-mq', 'aws_service_mq_activemq', { name: 'application-activemq-' + layout.toLowerCase(), version: '5.18', mode: layout === 'HA' ? 'ACTIVE_STANDBY_MULTI_AZ' : 'SINGLE_INSTANCE', subnets: layout === 'HA' ? [subnet, secondSubnet] : [subnet], ...(layout === 'HA' ? {} : { storage: layout }), clients: [group], admins: ['sg-0123456789abcdef1'], protocols: layout === 'HA' ? ['OpenWire TLS (61617)', 'STOMP TLS (61614)'] : ['AMQP TLS (5671)'], ...(layout === 'HA' ? { access: 'READWRITE', topics: 'events', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_mq_broker']),
  ...['valkey-read', 'valkey-write', 'redis-7.0', 'redis-7.1'].map(mode => ['amazon-memorydb', 'aws_service_memorydb', { name: 'application-memorydb-' + mode.replaceAll('.', '-'), engine: mode.startsWith('redis') ? 'redis' : 'valkey', ...(mode.startsWith('redis') ? { redis_version: mode.slice(6) } : {}), role: role('MemoryApplication'), clients: [group], subnets: mode === 'valkey-write' ? [subnet, secondSubnet, 'subnet-0123456789abcdef2'] : [subnet, secondSubnet], ...(mode === 'valkey-write' ? { access: 'READWRITE', replicas: '2', shards: 2, kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_memorydb_cluster']),
  ...['SINGLE_AZ_1', 'MULTI_AZ_1', 'SINGLE_AZ_2', 'MULTI_AZ_2'].map(deployment => ['amazon-fsx', 'aws_service_fsx_ontap', { account: '123456789012', name: 'application-ontap-' + deployment.toLowerCase().replaceAll('_', '-'), deployment, subnets: deployment.startsWith('MULTI') ? [subnet, secondSubnet] : [subnet], clients: [group], admins: ['sg-0123456789abcdef1'], client_cidrs: '10.20.0.0/24,10.30.0.0/24', ...(deployment.startsWith('MULTI') ? { routes: 'rtb-0123456789abcdef0' } : {}), ...(deployment === 'MULTI_AZ_2' ? { kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_fsx_ontap_file_system']),
  ...['NO', 'YES'].map(privateNetwork => [privateNetwork === 'YES' ? 'amazon-managed-service-for-apache-flink' : 'taxonomy:kinesisdataanalytics', 'aws_service_flink', { name: 'application-flink-' + privateNetwork.toLowerCase(), private: privateNetwork, role: role('FlinkExecution'), bucket: 'application-artifacts', key: 'flink/application.jar', object_version: 'approved-version-123', ...(privateNetwork === 'YES' ? { subnets: [subnet, secondSubnet], groups: [group], properties: '{"environment":"pilot"}', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_kinesisanalyticsv2_application']),
  ['amazon-neptune', 'aws_service_neptune', { name: 'runtime-graph-setup', reader: role('GraphReader'), subnets: [subnet, secondSubnet], clients: [group] }, 'aws_neptune_cluster', 'amazon-neptunedata'],
  ['amazon-bedrock', 'aws_service_bedrock_inference', { name: 'runtime-model-setup', role: role('Application'), model: 'amazon.nova-micro-v1:0' }, 'aws_iam_role_policy', 'amazon-bedrock-runtime'],
  ['amazon-dynamodb', 'aws_service_dynamodb', { table_name: 'runtime-stream-table', partition_key: 'pk', stream: 'NEW_AND_OLD_IMAGES' }, 'aws_dynamodb_table', 'amazon-dynamodb-streams'],
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap((region,index)=>['owned','managed','customer'].map(encryption=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-dynamodb','aws_service_dynamodb',{table_name:'application-data',partition_key:'pk',encryption,partition_type:encryption==='owned'?'S':encryption==='managed'?'N':'B',...(encryption==='managed'?{billing_mode:'PROVISIONED',read_capacity:10,write_capacity:5,sort_key:'sk',indexes:'by-customer | customer | S | sk | S | KEYS_ONLY | 2 | 3',ttl_attribute:'expires',stream:'NEW_AND_OLD_IMAGES'}:{}),...(encryption==='customer'?{kms_key:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',indexes:'by-customer | customer | S | | | ALL | |',ttl_attribute:'expires',stream:['NEW_IMAGE','OLD_IMAGE','KEYS_ONLY','NEW_AND_OLD_IMAGES'][index],pitr:'false',deletion_protection:'false'}:{})},'aws_dynamodb_table',undefined,region];})),
  ...emrServerlessReleases.map((release,index)=>['amazon-emr','aws_service_emr_serverless',{name:'spark-release-'+index,release,architecture:index%2?'ARM64':'X86_64',cpu:String([8,16,32,64,128][index%5]),role:role('EmrExecution'),script:'s3://application-artifacts/scripts/example.py'},'aws_emrserverless_application']),
  ...Object.keys(emrServerlessZones).map((region,index)=>{
    const partition=region.startsWith('cn-')?'aws-cn':region.startsWith('us-gov-')?'aws-us-gov':'aws';
    return ['amazon-emr','aws_service_emr_serverless',{name:'spark-region-'+index,release:'emr-spark-8.2.0',scaling:['balanced','cost-optimized','performance-optimized'][index%3],role:'arn:'+partition+':iam::123456789012:role/EmrExecution',script:'s3://application-artifacts/scripts/example.py'},'aws_emrserverless_application',undefined,region];
  }),
  ...['X86_64', 'ARM64'].map(architecture => ['amazon-emr', 'aws_service_emr_serverless', { name: 'application-spark-' + architecture.toLowerCase(), architecture, role: role('EmrExecution'), script: 's3://application-artifacts/scripts/example.py', ...(architecture === 'ARM64' ? { private: 'YES', subnets: [subnet, secondSubnet], groups: [group], script_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_emrserverless_application']),
  ...['csv', 'json', 'parquet'].map(source_format => ['aws-glue', 'aws_service_glue_s3_etl', { name: 'application-convert-' + source_format, role: role('GlueExecution'), source_bucket: 'application-source', target_bucket: 'application-destination', artifact_bucket: 'application-artifacts', source_format, target_format: source_format === 'parquet' ? 'json' : 'parquet', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', ...(source_format === 'json' ? { source_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abd' } : {}) }, 'aws_glue_job']),
  ...['1', '3', 'SERVERLESS'].map(layout => ['amazon-neptune', 'aws_service_neptune', { name: 'application-graph-' + layout.toLowerCase(), mode: layout === 'SERVERLESS' ? 'SERVERLESS' : 'PROVISIONED', nodes: layout === 'SERVERLESS' ? '2' : layout, subnets: layout === '3' ? [subnet, secondSubnet, 'subnet-0123456789abcdef2'] : [subnet, secondSubnet], clients: [group], reader: role('GraphReader'), ...(layout !== '1' ? { writer: role('GraphWriter'), kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_neptune_cluster']),
  ...['ENDPOINT', 'PREFIX', 'VPC'].map(mode => ['amazon-managed-grafana', 'aws_service_grafana', { name: 'application-metrics-' + mode.toLowerCase(), identity_region: 'us-east-1', store: 'd-0123456789', admins: '12345678-abcd-4bcd-8bcd-123456789abc', role: role('GrafanaQuery'), ...(mode === 'PREFIX' ? { prefixes: 'pl-0123456789abcdef0' } : { endpoints: 'vpce-0123456789abcdef0' }), ...(mode === 'VPC' ? { outbound: 'YES', subnets: [subnet, secondSubnet], groups: [group], cloudwatch: 'NO', prometheus: 'arn:aws:aps:us-east-1:123456789012:workspace/ws-12345678-abcd-4bcd-8bcd-123456789abc', editors: '12345678-abcd-4bcd-8bcd-123456789abd', viewers: '12345678-abcd-4bcd-8bcd-123456789abe' } : {}) }, 'aws_grafana_workspace']),
  ...['READ', 'WRITE', 'BOTH'].map(access => ['amazon-managed-streaming-for-apache-kafka', 'aws_service_msk_serverless', { name: 'application-kafka-' + access.toLowerCase(), access, role: role('KafkaApplication'), subnets: [subnet, secondSubnet], clients: [group], topics: 'orders,events', ...(access !== 'WRITE' ? { groups: 'application-workers' } : {}), ...(access === 'BOTH' ? { create_topics: 'YES' } : {}) }, 'aws_msk_serverless_cluster']),
  ['amazon-kinesis-firehose', 'aws_service_firehose_s3', { name: 'application-legacy-delivery', source: 'DIRECT', role: role('FirehoseDelivery'), bucket: 'application-delivery', prefix: 'events/' }, 'aws_kinesis_firehose_delivery_stream'],
  ...['1', '2', '3'].map(topology => ['amazon-opensearch-service', 'aws_service_opensearch_domain', { name: 'application-search-' + topology, topology, nodes: Number(topology), subnets: [subnet, secondSubnet, 'subnet-0123456789abcdef2'].slice(0, Number(topology)), clients: [group], admin: role('SearchMaster'), applications: role('SearchApplication'), ...(topology === '3' ? { kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_opensearch_domain']),
  ...['DIRECT', 'KINESIS'].map(source => ['amazon-data-firehose', 'aws_service_firehose_s3', { name: 'application-delivery-' + source.toLowerCase(), source, role: role('FirehoseDelivery'), bucket: 'application-delivery', prefix: 'events/', ...(source === 'KINESIS' ? { stream: 'arn:aws:kinesis:us-east-1:123456789012:stream/application-events', compression: 'Snappy' } : { buffer_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', destination_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' }) }, 'aws_kinesis_firehose_delivery_stream']),
  ...['us-east-1','eu-west-1','us-gov-west-1'].flatMap((region,r)=>['DIRECT','KINESIS'].flatMap((source,s)=>['UNCOMPRESSED','GZIP','ZIP','Snappy','HADOOP_SNAPPY'].map((compression,c)=>{
    const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',index=r*10+s*5+c,key='arn:'+partition+':kms:'+region+':234567890123:key/mrk-'+'a'.repeat(32);
    return ['amazon-data-firehose','aws_service_firehose_s3',{name:index%2?'_'+'a'.repeat(63):'9',source,role:'arn:'+partition+':iam::234567890123:role/path/FirehoseDelivery',bucket:'application-delivery',prefix:'events/',compression,interval:[0,1,30,60,120,300,900][index%7],size:[1,5,16,64,128][index%5],log_days:[7,14,30,60,90,180,365][index%7],destination_kms:index%2?key:'',...(source==='DIRECT'?{buffer_kms:index%2?key:''}:{stream:'arn:'+partition+':kinesis:'+region+':234567890123:stream/events'})},'aws_kinesis_firehose_delivery_stream',undefined,region];
  }))),
  ...['NEW', 'EXISTING'].map(host => ['aws-database-migration-service', 'aws_service_dms_postgres', { name: 'application-migration-' + host.toLowerCase(), host, ...(host === 'NEW' ? { version: '3.5.4', subnets: [subnet, secondSubnet], groups: [group] } : { existing: 'approved-migration-host' }), secret_role: role('DmsSecrets'), source_secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:source-migration-abcdef', source_database: 'application', source_certificate: 'arn:aws:dms:us-east-1:123456789012:cert:ABCDEFGHIJKLMNOPQRSTUVWXYZ', target_secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:target-migration-abcdef', target_database: 'application', target_certificate: 'arn:aws:dms:us-east-1:123456789012:cert:ABCDEFGHIJKLMNOPQRSTUVWXYZ', tables: [['public', 'customer_records'], ['public', 'order_items']] }, 'aws_dms_replication_task']),
  ['aws-transfer-family', 'aws_service_transfer_sftp', { name: 'application-sftp-read', subnets: [subnet, secondSubnet], groups: [group], bucket: 'application-files', role: role('TransferAccess'), users: [['alice', publicTestKey()], ['bob', publicTestKey()]] }, 'aws_transfer_server'],
  ...['WRITE', 'DELETE'].map(access => ['aws-transfer-family', 'aws_service_transfer_sftp', { name: 'application-sftp-' + access.toLowerCase(), subnets: [subnet, secondSubnet], groups: [group], bucket: 'application-files', role: role('TransferAccess'), access, policy: 'TransferSecurityPolicy-FIPS-2025-03', users: [['alice', publicTestKey('rsa')]], logging_role: role('TransferLogging'), kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' }, 'aws_transfer_server']),
  ...['EXISTING', 'NEW'].flatMap(registration => ['AUTO_STOP', 'ALWAYS_ON'].map(running => ['amazon-workspaces', 'aws_service_workspaces', { name: 'application-desktops-' + registration.toLowerCase() + '-' + running.toLowerCase(), registration, running, directory: 'd-0123456789', bundle: 'wsb-123456789', users: 'alice,bob', ...(registration === 'NEW' ? { subnets: [subnet, secondSubnet], group } : {}), ...(running === 'ALWAYS_ON' ? { kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}) }, 'aws_workspaces_workspace'])),
  ['amazon-bedrock', 'aws_service_bedrock_inference', { name: 'application-inference', role: role('Application'), model: 'amazon.nova-micro-v1:0' }, 'aws_iam_role_policy'],
  ['amazon-bedrock', 'aws_service_bedrock_inference', { name: 'application-inference-stream', role: role('Application'), model: 'amazon.nova-micro-v1:0', mode: 'STREAM', guardrail: 'arn:aws:bedrock:us-east-1:123456789012:guardrail/abc123', guardrail_version: '2' }, 'aws_iam_role_policy'],
  ...bedrockInferenceRegions.map((location,index)=>{const partition=location.startsWith('us-gov-')?'aws-us-gov':'aws';return ['amazon-bedrock','aws_service_bedrock_inference',{name:'regional-inference',role:'arn:'+partition+':iam::123456789012:role/team/Application',model:'amazon.nova-micro-v1:0',mode:index%2?'STREAM':'SYNC',tokens:index%2?4096:1,...(index%3?{guardrail:'arn:'+partition+':bedrock:'+location+':123456789012:guardrail/abc123',guardrail_version:index%3===1?'DRAFT':'7'}:{}),...(partition==='aws'&&index%2?{project:'arn:aws:bedrock:'+location+':123456789012:project/proj_approved'}:{})},'aws_iam_role_policy',undefined,location];}),
  ...bedrockFipsRegions.flatMap(location=>['SYNC','STREAM'].map(mode=>{const partition=location.startsWith('us-gov-')?'aws-us-gov':'aws';return ['amazon-bedrock','aws_service_bedrock_inference',{name:'fips-inference',role:'arn:'+partition+':iam::123456789012:role/Application',model:'amazon.nova-micro-v1:0',mode,endpoint_mode:'FIPS'},'aws_iam_role_policy',undefined,location];})),
  ['amazon-macie-2', 'aws_service_macie_job', { name: 'application-alias-data-review', account: '123456789012', buckets: ['application-records'] }, 'aws_macie2_classification_job'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['','release','12'].map((alias,aliasIndex)=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return ['amazon-api-gateway','aws_service_private_api',{name:'private-orders-'+index+'-'+aliasIndex,function:'arn:'+partition+':lambda:'+region+':123456789012:function:application',alias,endpoints:['vpce-0123456789abcdef0','vpce-0123456789abcdef1'],roles:['arn:'+partition+':iam::234567890123:role/path/Application'],rate:1.5,method:'POST',path:'orders',stage:'pilot',...(alias?{access_log:'arn:'+partition+':logs:'+region+':123456789012:log-group:/application/access'}:{})},'aws_api_gateway_rest_api',undefined,region]})),
  ...AWS_PRIVATE_API_SERVICE.inputs.find(i=>i.id==='method').options.map((option,index)=>['amazon-api-gateway','aws_service_private_api',{name:'private-method-'+index,function:'arn:aws:lambda:us-east-1:123456789012:function:application',endpoints:['vpce-0123456789abcdef0'],roles:[role('Application')],method:option.value},'aws_api_gateway_rest_api']),
  ['amazon-api-gateway', 'aws_service_private_api', { name: 'application-private-api', function: 'arn:aws:lambda:us-east-1:123456789012:function:application', endpoints: 'vpce-0123456789abcdef0', roles: role('Application') }, 'aws_api_gateway_rest_api'],
  ['amazon-api-gateway', 'aws_service_private_api', { name: 'application-private-orders', function: 'arn:aws:lambda:us-east-1:123456789012:function:application', alias: 'release', method: 'POST', path: 'orders', endpoints: 'vpce-0123456789abcdef0,vpce-0123456789abcdef1', roles: role('Application') + ',' + role('Reviewer'), access_log: 'arn:aws:logs:us-east-1:123456789012:log-group:/application/api-access' }, 'aws_api_gateway_rest_api'],
  ...['Standard', 'Enterprise'].flatMap(edition => ['YES', 'NO'].map(logging => ['aws-directory-service', 'aws_service_directory', { name: 'application-directory-' + edition.toLowerCase() + '-' + logging.toLowerCase(), domain: 'ad.example.org', short_name: 'CORP', edition, logging, subnets: [subnet, secondSubnet] }, 'aws_directory_service_directory'])),
  ...['MANAGED', 'SELF'].flatMap(ad => ['SINGLE_AZ_2', 'MULTI_AZ_1'].map(deployment => ['taxonomy:fsxforwindowsfileserver', 'aws_service_fsx_windows', { name: 'application-shares-' + ad.toLowerCase() + '-' + deployment.toLowerCase(), ad, deployment, subnet, ...(deployment === 'MULTI_AZ_1' ? { standby: secondSubnet } : {}), groups: [group], ...(ad === 'MANAGED' ? { directory: 'd-0123456789' } : { domain: 'corp.example.org', dns: '10.100.0.10,10.100.0.11', username: 'fsxjoin', ou: 'OU=FSx,DC=corp,DC=example,DC=org', admin_group: 'FSxAdmins', storage: 'HDD', capacity: 2000 }), ...(ad === 'SELF' && deployment === 'MULTI_AZ_1' ? { audit: 'LOGS', audit_arn: 'arn:aws:logs:us-east-1:123456789012:log-group:/aws/fsx/file-access' } : {}) }, 'aws_fsx_windows_file_system'])),
  ...[4608,6144,9216].map(throughput=>['taxonomy:fsxforwindowsfileserver','aws_service_fsx_windows',{name:'high-throughput-shares',throughput:String(throughput),subnet,standby:secondSubnet,groups:[group],directory:'d-0123456789',kms:'arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32)},'aws_fsx_windows_file_system']),
  ['taxonomy:fsxforwindowsfileserver','aws_service_fsx_windows',{name:'small-share',subnet,standby:secondSubnet,groups:[group],directory:'d-0123456789',capacity:32,retention:90,backup_time:'23:59'},'aws_fsx_windows_file_system'],
  ...['1', '2', '3'].map(nodes => ['amazon-documentdb-with-mongodb-compatibility', 'aws_service_docdb', { name: 'application-documents-' + nodes, nodes, subnets: [subnet, secondSubnet, ...(nodes === '3' ? ['subnet-0123456789abcdef2'] : [])], clients: group, ...(nodes === '2' ? { storage: 'iopt1', audit: 'ddl,dml_write', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' } : {}), ...(nodes === '3' ? { audit: 'all' } : {}) }, 'aws_docdb_cluster']),
  ...['4.0.0','5.0.0','8.0.0'].flatMap((version,v)=>['1','2','3'].flatMap(nodes=>['standard','iopt1'].flatMap((storage,s)=>['ddl','ddl,dml_write','all'].map((audit,a)=>{
    const index=v*18+(Number(nodes)-1)*6+s*3+a,region=['us-east-1','eu-west-1','us-gov-west-1'][index%3],partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';
    return ['amazon-documentdb-with-mongodb-compatibility','aws_service_docdb',{name:index===0?'a'.repeat(55):'documents-'+index,version,nodes,storage,audit,instance:['db.r6g.large','db.r6g.xlarge','db.r6g.2xlarge','db.r5.large','db.r5.xlarge'][index%5],subnets:Array.from({length:Math.max(2,Number(nodes))},(_,i)=>'subnet-'+(i+1).toString(16).padStart(17,'0')),clients:index%2?['sg-0123456789abcdef0','sg-0123456789abcdef1']:['sg-0123456789abcdef0'],username:index===0?'A'+'b'.repeat(62):'dbadmin',retention:index%2?35:1,log_days:[7,14,30,60,90,180,365][index%7],kms:index%2?'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+'a'.repeat(32):'',snapshot:index===0?'a'.repeat(255):'documents-'+index+'-final'},'aws_docdb_cluster',undefined,region];
  })))),
  ['amazon-mq', 'aws_service_mq_rabbitmq', { name: 'application-broker-single', version: '3.13', mode: 'SINGLE_INSTANCE', subnets: [subnet], clients: group, admins: 'sg-0123456789abcdef1' }, 'aws_mq_broker'],
  ['amazon-mq', 'aws_service_mq_rabbitmq', { name: 'application-broker-cluster', version: '3.13', subnets: [subnet, secondSubnet, 'subnet-0123456789abcdef2'], clients: group, admins: 'sg-0123456789abcdef1', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_mq_broker'],
  ['amazon-route-53-resolver', 'aws_service_resolver', { name: 'application-inbound-dns', subnets: [subnet, secondSubnet], clients: '10.100.0.0/24,10.101.0.0/24' }, 'aws_route53_resolver_endpoint'],
  ['amazon-route-53-resolver', 'aws_service_resolver', { name: 'application-outbound-dns', direction: 'OUTBOUND', subnets: [subnet, secondSubnet], domains: 'corp.example.org,services.internal', targets: '10.100.0.10,10.100.0.11' }, 'aws_route53_resolver_endpoint'],
  ['amazon-virtual-private-cloud', 'aws_service_nat', { name: 'application-egress', subnet }, 'aws_nat_gateway'],
  ['amazon-virtual-private-cloud', 'aws_service_nat', { name: 'application-egress-existing', subnet, eip_mode: 'EXISTING', allocation: 'eipalloc-0123456789abcdef0', routes: 'CREATE', route_tables: 'rtb-0123456789abcdef0' }, 'aws_nat_gateway'],
  ['amazon-virtual-private-cloud', 'aws_service_nat', { name: 'application-private-nat', subnet, connectivity: 'private', private_ip: '10.0.1.20', routes: 'CREATE', route_tables: 'rtb-0123456789abcdef0', destination: '10.100.0.0/16' }, 'aws_nat_gateway'],
  ...['NONE', 'MANUAL'].map(approval => ['aws-codepipeline', 'aws_service_codepipeline', { name: 'application-release-' + approval.toLowerCase(), pipeline_role: role('Pipeline'), role: role('Build'), source_bucket: 'application-source', source_key: 'source.zip', artifact_bucket: 'application-artifacts', commands: 'mkdir -p dist\nprintf artifact > dist/result.txt', artifact_files: 'dist/**/*', release: 'S3_ZIP', release_bucket: 'application-releases', release_key: 'approved/application.zip', approval, ...(approval === 'MANUAL' ? { review_url: 'https://changes.example.org/123', review_note: 'Review build and test evidence.', release_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc' } : {}) }, 'aws_codepipeline']),
  ['aws-codepipeline', 'aws_service_codepipeline', { name: 'application-review', pipeline_role: role('Pipeline'), role: role('Build'), source_bucket: 'application-source', source_key: 'source.zip', artifact_bucket: 'application-artifacts', commands: 'echo review', artifact_files: '**/*', approval: 'MANUAL' }, 'aws_codepipeline'],
  ...['se2-li', 'se2-byol', 'ee-byol'].map(edition => ['amazon-relational-database-service', 'aws_service_rds_oracle', { name: 'application-oracle-' + edition, edition, version: '19.0.0.0.ru-2026-01.rur-2026-01.r1', subnets: [subnet, secondSubnet], clients: group, availability: edition === 'se2-li' ? 'false' : 'true', ...(edition === 'ee-byol' ? { instance: 'db.r6i.2xlarge', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc' } : {}) }, 'aws_db_instance']),
  ['amazon-relational-database-service', 'aws_service_rds_sqlserver', { name: 'application-sql-explicit', instance: 'db.m6i.large', subnets: [subnet, secondSubnet], groups: [group], kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc', secret_kms: 'arn:aws:kms:us-east-1:123456789012:key/22345678-abcd-abcd-abcd-123456789abc' }, 'aws_db_instance'],
  ...['sqlserver-ex', 'sqlserver-web', 'sqlserver-se', 'sqlserver-ee'].map(engine => ['amazon-relational-database-service', 'aws_service_rds_sqlserver', { name: 'application-' + engine, engine, subnets: [subnet, secondSubnet], groups: [group], ...(engine === 'sqlserver-ex' ? {} : { availability: 'true' }) }, 'aws_db_instance']),
  ...['us-east-2','us-west-1','us-west-2'].map(region=>['amazon-relational-database-service','aws_service_rds_sqlserver',{name:'application-sql-report',subnets:[subnet,secondSubnet],groups:[group]},'aws_db_instance',undefined,region]),
  ['amazon-macie', 'aws_service_macie_job', { name: 'application-data-review', account: '123456789012', buckets: ['application-records'] }, 'aws_macie2_classification_job'],
  ['amazon-macie', 'aws_service_macie_job', { name: 'application-data-daily', account: '123456789012', buckets: ['application-records'], prefixes: ['exports/', 'reports/'], sample: 10, frequency: 'DAILY', identifiers: ['12345678-abcd-abcd-abcd-123456789abc'] }, 'aws_macie2_classification_job'],
  ['amazon-macie', 'aws_service_macie_job', { name: 'application-data-weekly', account: '123456789012', buckets: ['application-records'], frequency: 'WEEKLY', weekday: 'FRI', initial: 'yes' }, 'aws_macie2_classification_job'],
  ['amazon-macie', 'aws_service_macie_job', { name: 'application-data-monthly', account: '123456789012', buckets: ['application-records'], frequency: 'MONTHLY', month_day: 15 }, 'aws_macie2_classification_job'],
  ['taxonomy:fsxforlustre', 'aws_service_fsx_lustre', { name: 'application-parallel', subnet, groups: [group] }, 'aws_fsx_lustre_file_system'],
  ['taxonomy:fsxforlustre', 'aws_service_fsx_lustre', { name: 'application-scratch', deployment: 'SCRATCH_2', storage: 2400, subnet, groups: [group], compression: 'NONE' }, 'aws_fsx_lustre_file_system'],
  ['taxonomy:fsxforopenzfs', 'aws_service_fsx_openzfs', { name: 'application-files-ha', deployment: 'MULTI_AZ_1', subnet, standby: secondSubnet, routes: ['rtb-0123456789abcdef0'], endpoint_range: '10.0.250.0/28', groups: [group], clients: ['10.0.0.0/16'] }, 'aws_fsx_openzfs_file_system'],
  ['taxonomy:fsxforopenzfs', 'aws_service_fsx_openzfs', { name: 'application-files', subnet, groups: [group], clients: ['10.0.0.0/16'] }, 'aws_fsx_openzfs_file_system'],
  ['taxonomy:fsxforopenzfs', 'aws_service_fsx_openzfs', { name: 'application-files-az1', deployment: 'SINGLE_AZ_1', throughput1: '128', subnet, groups: [group], clients: ['10.0.1.10/32'], access: 'ro', root: 'no_root_squash', compression: 'LZ4', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc' }, 'aws_fsx_openzfs_file_system'],
  ...['3','4.0','4.2'].map(nfs_version=>['taxonomy:fsxforopenzfs','aws_service_fsx_openzfs',{name:'protocol-choice',subnet,groups:[group],clients:['10.0.0.0/24'],nfs_version,access:'ro',kms:'arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32)},'aws_fsx_openzfs_file_system']),
  ['amazon-simple-email-service', 'aws_service_ses_sending', { name: 'application-mail', sender: 'notifications@example.com', identity: 'example.com', role: role('ApplicationSender') }, 'aws_sesv2_configuration_set'],
  ['amazon-simple-email-service', 'aws_service_ses_sending', { name: 'application-mail-alerts', sender: 'notifications@example.com', role: role('ApplicationSender'), topic: 'arn:aws:sns:us-east-1:123456789012:MailAlerts', bounce: 10, complaint: 2 }, 'aws_cloudwatch_metric_alarm'],
  ['aws-datasync', 'aws_service_datasync_nfs_s3', { name: 'application-files', agent: 'arn:aws:datasync:us-east-1:123456789012:agent/agent-0123456789abcdef0', server: 'nfs.example.com', path: '/exports/application', bucket: 'application-landing', role: role('DataSyncDestination') }, 'aws_datasync_location_nfs'],
  ['aws-datasync', 'aws_service_datasync_nfs_s3', { name: 'application-files-nfs3', agent: 'arn:aws:datasync:us-east-1:123456789012:agent/agent-0123456789abcdef0', server: '10.0.1.10', path: '/exports/application', bucket: 'application-landing', role: role('DataSyncDestination'), version: 'NFS3', overwrite: 'ALWAYS', bandwidth: 12.5, logging: 'TRANSFER' }, 'aws_datasync_task'],
  ['redshift-serverless', 'aws_service_redshift_serverless', { name: 'application-warehouse', subnets: [subnet, secondSubnet, 'subnet-0123456789abcdef2'], groups: [group] }, 'aws_redshiftserverless_namespace'],
  ['redshift-serverless', 'aws_service_redshift_serverless', { name: 'application-warehouse-pair', routing: 'off', subnets: [subnet, secondSubnet], groups: [group], base: '16', maximum: '128', data_role: role('WarehouseData'), kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc', secret_kms: 'arn:aws:kms:us-east-1:123456789012:key/22345678-abcd-abcd-abcd-123456789abc' }, 'aws_redshiftserverless_workgroup'],
  ['taxonomy:opensearchserverless', 'aws_service_opensearch_serverless', { name: 'application-search', roles: [role('SearchClient')], endpoints: ['vpce-0123456789abcdef0'] }, 'aws_opensearchserverless_collection'],
  ['taxonomy:opensearchserverless', 'aws_service_opensearch_serverless', { name: 'application-vectors', roles: [role('SearchWriter'), role('SearchReader')], network: 'PUBLIC', type: 'VECTORSEARCH', dimensions: 768, access: 'INGEST', dashboards: 'yes', encryption: 'KMS', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_opensearchserverless_access_policy'],
  ...['codeconnections', 'codestar-connections'].map(service => ['aws-codepipeline', 'aws_service_codepipeline', { name: 'application-git-release', pipeline_role: role('Pipeline'), role: role('CodeBuild'), source: 'GIT', connection: 'arn:aws:' + service + ':us-east-1:123456789012:connection/12345678-abcd-abcd-abcd-123456789abc', repository: 'engineering/Payments', branch: 'release/current', artifact_bucket: 'application-artifacts', commands: 'mkdir -p dist\nprintf artifact > dist/result.txt', artifact_files: 'dist/**/*', trigger: 'POLL' }, 'aws_codepipeline']),
  ['aws-codepipeline', 'aws_service_codepipeline', { name: 'application-release', pipeline_role: role('Pipeline'), role: role('CodeBuild'), source_bucket: 'application-source', source_key: 'releases/source.zip', artifact_bucket: 'application-artifacts', commands: 'mkdir -p dist\nprintf artifact > dist/result.txt', artifact_files: 'dist/**/*' }, 'aws_codepipeline'],
  ['aws-codepipeline', 'aws_service_codepipeline', { name: 'application-polled-release', pipeline_role: role('Pipeline'), role: role('CodeBuild'), source_bucket: 'application-source', source_key: 'releases/source.zip', artifact_bucket: 'application-artifacts', commands: 'mkdir -p dist\nprintf artifact > dist/result.txt', artifact_files: 'dist/**/*', trigger: 'POLL', artifact_kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_codepipeline'],
  ['aws-codebuild', 'aws_service_codebuild', { name: 'application-pipeline-build', role: role('CodeBuild'), source: 'CODEPIPELINE', artifact_bucket: 'application-artifacts', artifact_prefix: 'application-release/', artifact_files: 'dist/**/*', commands: 'mkdir -p dist\nprintf artifact > dist/result.txt' }, 'aws_codebuild_project'],
  ['aws-cloud-map', 'aws_service_cloudmap', { name: 'orders', namespace: 'internal.example.com', vpc: 'vpc-0123456789abcdef0', instances: [['orders-a', '10.0.1.10', ''], ['orders-b', '10.0.2.10', '']] }, 'aws_service_discovery_instance'],
  ['aws-cloud-map', 'aws_service_cloudmap', { name: '_orders._tcp', namespace: 'internal.example.com', vpc: 'vpc-0123456789abcdef0', record: 'SRV', routing: 'WEIGHTED', health: 'HEALTHY', instances: [['orders-a', '10.0.1.10', '8443']] }, 'aws_service_discovery_service'],
  ['aws-batch', 'aws_service_batch_fargate', { name: 'application-batch', image: '123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:' + 'a'.repeat(64), execution_role: role('EcsExecution'), subnets: [subnet], groups: [group], executable: '/app/run' }, 'aws_batch_job_definition'],
  ['aws-batch', 'aws_service_batch_fargate', { name: 'application-spot-batch', image: '123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:' + 'a'.repeat(64), execution_role: role('EcsExecution'), job_role: role('BatchApplication'), subnets: [subnet, secondSubnet], groups: [group], executable: '/app/run', arguments: '--message\nhello world', size: '256:512', capacity: 'FARGATE_SPOT', public_ip: 'ENABLED', attempts: 3 }, 'aws_batch_compute_environment'],
  ['aws-security-hub', 'aws_service_securityhub', { account: '123456789012' }, 'aws_securityhub_account'],
  ['aws-security-hub', 'aws_service_securityhub', { account: '123456789012', baseline: 'fsbp,cis,nist', controls: 'yes' }, 'aws_securityhub_standards_subscription'],
  ['amazon-inspector', 'aws_service_inspector', { account: '123456789012' }, 'aws_inspector2_enabler'],
  ['amazon-inspector', 'aws_service_inspector', { account: '123456789012', lambda_code: 'on', ec2: 'off' }, 'aws_inspector2_enabler'],
  ['amazon-cognito', 'aws_service_cognito', { name: 'application-auth', domain: 'application-signin-123456789012', callbacks: ['https://app.example.com/callback'] }, 'aws_cognito_user_pool'],
  ['amazon-cognito', 'aws_service_cognito', { name: 'application-dev-auth', domain: 'application-dev-signin-123456789012', callbacks: ['http://localhost:3000/callback'], logout: ['https://app.example.com/logout'], registration: 'self', mfa: 'OFF' }, 'aws_cognito_user_pool_client'],
  ...['us-east-1','us-west-2','us-gov-west-1'].flatMap(region=>['admin','self'].flatMap(registration=>['ON','OFF'].map(mfa=>['amazon-cognito','aws_service_cognito',{name:'application-auth',domain:'application-signin-123456789012',registration,mfa,password:registration==='self'?99:12,access:registration==='self'?1440:5,refresh:registration==='self'?3650:1,callbacks:registration==='self'?['http://[::1]:3000/callback','http://127.0.0.1:3000/callback']:['https://app.example.com/callback?route=%2Fapproved'],logout:['https://app.example.com/logout']},'aws_cognito_user_pool_client',undefined,region]))),
  ['aws-datasync', 'aws_service_datasync_s3', { name: 'application-transfer', source_bucket: 'application-source', destination_bucket: 'application-destination', source_role: role('DataSyncSource'), destination_role: role('DataSyncDestination') }, 'aws_datasync_task'],
  ['aws-datasync', 'aws_service_datasync_s3', { name: 'application-scoped-transfer', source_bucket: 'application-source', destination_bucket: 'application-destination', source_role: role('DataSyncSource'), destination_role: role('DataSyncDestination'), source_prefix: '/exports/', destination_prefix: '/landing/', bandwidth: 12.5, overwrite: 'ALWAYS', tags: 'NONE', logging: 'TRANSFER' }, 'aws_datasync_task'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['SSE_S3','SSE_KMS'].flatMap(encryption=>['Athena engine version 3','AUTO'].map(engine=>['amazon-athena','aws_service_athena',{name:'query-'+index+'-'+encryption.toLowerCase()+'-'+(engine==='AUTO'?'auto':'v3'),bucket:'application-query-results',owner:'234567890123',encryption,...(encryption==='SSE_KMS'?{kms:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+region+':345678901234:key/mrk-'+ 'a'.repeat(32)}:{}),engine,limit:engine==='AUTO'?10:0.011},'aws_athena_workgroup',undefined,region]))),
  ['amazon-athena', 'aws_service_athena', { name: 'application-query', bucket: 'application-query-results', owner: '123456789012', limit: 0.02 }, 'aws_athena_workgroup'],
  ['amazon-athena', 'aws_service_athena', { name: 'application-query-kms', bucket: 'application-query-results', owner: '123456789012', encryption: 'SSE_KMS', kms: 'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc', engine: 'AUTO' }, 'aws_athena_workgroup'],
  ['aws-codebuild', 'aws_service_codebuild', { name: 'application-build', role: role('CodeBuild'), commands: 'node --version\nprintf "build check"' }, 'aws_codebuild_project'],
  ['aws-codebuild', 'aws_service_codebuild', { name: 'application-source-build', role: role('CodeBuild'), source: 'S3', bucket: 'application-source', key: 'releases/source.zip', version: 'source-version', install: 'npm ci', commands: 'npm test' }, 'aws_codebuild_project'],
  ['aws-account-management','aws_service_account_region',{account:'123456789012',operation:'ENABLE'},'aws_account_region',undefined,'af-south-1'],
  ['aws-account','aws_service_account_region',{aws_region:'eu-south-1',account:'123456789012',operation:'DISABLE'},'aws_account_region',undefined,'af-south-1'],
  ['amazon-guardduty', 'aws_service_guardduty', { s3: 'ENABLED', malware: 'DISABLED' }, 'aws_guardduty_detector'],
  ['amazon-guardduty', 'aws_service_guardduty', { mode: 'existing', detector: 'a'.repeat(32), eks: 'ENABLED', rds: 'ENABLED', lambda: 'ENABLED' }, 'aws_guardduty_detector_feature'],
  ...['new','existing'].map(mode=>['amazon-guardduty','aws_service_guardduty',{mode,...(mode==='existing'?{detector:'a'.repeat(32)}:{}),runtime:'ENABLED',eks_agent:mode==='new'?'DISABLED':'ENABLED',ec2_agent:mode==='new'?'DISABLED':'ENABLED',ecs_agent:'DISABLED'},'aws_guardduty_detector_feature']),
  ['aws-budgets', 'aws_service_budgets', { name: 'application-budget', emails: ['owner@example.com'] }, 'aws_budgets_budget'],
  ['aws-budgets', 'aws_service_budgets', { name: 'application-filtered-budget', emails: ['owner@example.com'], basis: 'amortized', credits: 'exclude', forecast: 'no', accounts: ['123456789012'], services: ['Amazon Elastic Compute Cloud - Compute'] }, 'aws_budgets_budget'],
  ['amazon-elastic-file-system', 'aws_service_efs', { name: 'application', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_efs_mount_target'],
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>[false,true].flatMap(attach=>[false,true].map(maximum=>['amazon-elastic-block-store','aws_service_ebs',{name:'application',subnet,...(maximum?{size:65536,iops:80000,throughput:2000}:{}),...(attach?{instance:'i-0123456789abcdef0'}:{})},'aws_ebs_volume',undefined,region]))),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>[false,true].map(attach=>['amazon-elastic-block-store','aws_service_ebs',{name:'restored-data',source:'SNAPSHOT',snapshot:'snap-0123456789abcdef0',subnet,...(attach?{instance:'i-0123456789abcdef0'}:{})},'aws_ebs_volume',undefined,region])),
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['internal','internet'].flatMap(scheme=>['HTTP','HTTPS'].map(protocol=>['elastic-load-balancing','aws_service_alb',{name:'application-'+index+'-'+scheme+'-'+protocol.toLowerCase(),scheme,protocol,redirect:protocol==='HTTP',port:protocol==='HTTP'?8080:8443,health_path:'/health?mode=ready',subnets:[subnet,secondSubnet],groups:[group],instances:['i-0123456789abcdef0'],certificate:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':acm:'+region+':123456789012:certificate/12345678-abcd-abcd-abcd-123456789abc'},'aws_lb_listener',undefined,region]))),
  ['elastic-load-balancing', 'aws_service_alb', { name: 'application', subnets: [subnet, secondSubnet], groups: [group], instances: ['i-0123456789abcdef0'], certificate: 'arn:aws:acm:us-east-1:123456789012:certificate/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_lb_listener'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['AWS_IAM','JWT','NONE'].flatMap(authorization=>['1.0','2.0'].map(payload=>['amazon-api-gateway','aws_service_http_api',{name:'orders-'+index+'-'+authorization.toLowerCase()+'-'+payload.replace('.',''),function_name:'orders',authorization,payload,stage:payload==='2.0'?'$default':'prod',method:'ANY',path:'/orders/{proxy+}',...(authorization==='JWT'?{issuer:'https://identity.example.test',audiences:['orders'],scopes:['orders:read','orders:write']}:{})},'aws_apigatewayv2_route',undefined,region]))),
  ...AWS_API_SERVICE.inputs.find(i=>i.id==='method').options.map((option,index)=>['amazon-api-gateway','aws_service_http_api',{name:'method-'+index,function_name:'orders',method:option.value,path:'/orders/{id}'},'aws_apigatewayv2_route']),
  ['amazon-api-gateway', 'aws_service_http_api', { name: 'application', function_name: 'orders' }, 'aws_apigatewayv2_route'],
  ['amazon-elastic-kubernetes-service', 'aws_service_eks', { name: 'application', version: '1.34', subnets: [subnet, secondSubnet], cluster_role: role('Cluster'), node_role: role('Nodes'), admin: role('Admin') }, 'aws_eks_node_group'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['existing','new'].flatMap(bus_mode=>[false,true].flatMap(dlq=>[false,true].map(enabled=>['amazon-eventbridge','aws_service_eventbridge',{name:'order.events.'+index,function_name:'orders',bus_mode,bus_name:bus_mode==='new'?'application':'default',dlq,...(dlq?{dlq_name:'order-events-delivery-'+index}:{}),enabled,attempts:enabled?185:0,age:enabled?86400:60,pattern:'{"source":["com.example.orders"],"detail":{"path":["${literal}"]}}'},'aws_cloudwatch_event_target',undefined,region])))),
  ['amazon-eventbridge', 'aws_service_eventbridge', { name: 'application', function_name: 'orders' }, 'aws_cloudwatch_event_target'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['STANDARD','EXPRESS'].flatMap(type=>['ALL','ERROR','FATAL','OFF'].map((log_level,levelIndex)=>['aws-step-functions','aws_service_stepfunctions',{name:'workflow-'+index+'-'+type.toLowerCase()+'-'+log_level.toLowerCase(),function_name:'orders',role:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':iam::123456789012:role/path/Workflow',type,log_level,tracing:(index+levelIndex)%2===0,timeout:type==='EXPRESS'?300:31536000,attempts:index%2===0?0:10,interval:index%2===0?1:60,...(log_level==='OFF'?{}:{retention:['7','14','30','60','90','180','365'][(index*4+levelIndex)%7]})},'aws_sfn_state_machine',undefined,region]))),
  ['aws-step-functions', 'aws_service_stepfunctions', { name: 'application', function_name: 'orders', role: role('Workflow') }, 'aws_sfn_state_machine'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap(region=>['RSA_2048','EC_prime256v1','EC_secp384r1'].flatMap(algorithm=>[false,true].map(wildcard=>['aws-certificate-manager','aws_service_acm',{domain:wildcard?'*.example.com':'example.com',alternatives:wildcard?['example.com','api.example.com']:['api.example.com'],zone:'Z123456789',algorithm},'aws_acm_certificate_validation',undefined,region]))),
  ['aws-certificate-manager', 'aws_service_acm', { domain: '*.example.com', alternatives: ['example.com'], zone: 'Z123456789' }, 'aws_acm_certificate_validation'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['EC2','EBS','EFS','RDS','DynamoDB','S3'].map((resource_type,typeIndex)=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',paths={EC2:'ec2:'+region+':123456789012:instance/i-0123456789abcdef0',EBS:'ec2:'+region+':123456789012:volume/vol-0123456789abcdef0',EFS:'elasticfilesystem:'+region+':123456789012:file-system/fs-0123456789abcdef0',RDS:'rds:'+region+':123456789012:db:application',DynamoDB:'dynamodb:'+region+':123456789012:table/application',S3:'s3:::example-protected-data'};return['aws-backup','aws_service_backup',{name:'protection-'+index+'-'+typeIndex,resource_type,resources:['arn:'+partition+':'+paths[resource_type]],role:'arn:'+partition+':iam::123456789012:role/path/BackupExecution',frequency:['daily','weekly','monthly'][typeIndex%3],hour:typeIndex===5?'23':'2',retention:typeIndex===5?36500:35,...(typeIndex%2?{kms:'arn:'+partition+':kms:'+region+':123456789012:key/mrk-'+ 'a'.repeat(32)}:{})},'aws_backup_selection',undefined,region]})),
  ['aws-backup', 'aws_service_backup', { name: 'application', role: role('Backup'), resources: ['arn:aws:ec2:us-east-1:123456789012:instance/i-0123456789abcdef0'] }, 'aws_backup_selection'],
  ['amazon-elastic-container-service', 'aws_service_ecs_application', { name: 'application', execution_role: role('EcsExecution'), image: '123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:' + 'a'.repeat(64), subnets: [subnet], groups: [group] }, 'aws_ecs_task_definition'],
  ['amazon-elastic-container-service','aws_service_ecs_application',{name:'stopped-application',execution_role:role('EcsExecution'),image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'b'.repeat(64),architecture:'ARM64',size:'1024:2048',subnets:[subnet],groups:[group],target_group:'arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/application/0123456789abcdef',replicas:0,count_owner:'autoscaling',readonly:false,environment:'{"APP_MODE":"staged"}'},'aws_ecs_task_definition'],
  ['amazon-elastic-container-service','aws_service_ecs',{name:'stopped-api',cluster:'arn:aws:ecs:us-east-1:123456789012:cluster/production',task:'arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',subnets:[subnet,secondSubnet],groups:[group],replicas:0},'aws_ecs_service'],
  ...['us-east-1','us-gov-west-1'].map(region=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-elastic-container-service','aws_service_ecs',{name:'balanced-api',cluster:'arn:'+partition+':ecs:'+region+':123456789012:cluster/production',task:'arn:'+partition+':ecs:'+region+':123456789012:task-definition/api:12',subnets:[subnet,secondSubnet],groups:[group],load_balancing:'existing_tcp',target_group:'arn:'+partition+':elasticloadbalancing:'+region+':123456789012:targetgroup/api/0123456789abcdef',container:'api',container_port:8080,count_owner:region==='us-east-1'?'autoscaling':'terraform',health_grace:region==='us-east-1'?60:0},'aws_ecs_service',undefined,region];}),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>[false,true].map(public_ip=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-elastic-container-service','aws_service_ecs',{name:'application',cluster:'arn:'+partition+':ecs:'+region+':123456789012:cluster/production',task:'arn:'+partition+':ecs:'+region+':123456789012:task-definition/api:12',subnets:[subnet,secondSubnet],groups:[group],public_ip},'aws_ecs_service',undefined,region];})),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['aes','kms-managed','kms-custom'].map(mode=>{const partition=region.startsWith('us-gov-')?'aws-us-gov':'aws';return['amazon-elastic-container-registry','aws_service_ecr',{repository_name:'team/application',encryption:mode==='aes'?'AES256':'KMS',...(mode==='kms-managed'?{tag_mutability:'MUTABLE',scan_on_push:'false',force_delete:'true'}:{}),...(mode==='kms-custom'?{kms_key:'arn:'+partition+':kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',keep_tagged:10,tag_prefix:'build-',untagged_days:30}:{})},'aws_ecr_repository',undefined,region];})),
  ...['us-gov-east-1','us-gov-west-1'].flatMap(region=>[false,true].map(custom=>['amazon-elastic-container-registry','aws_service_ecr',{repository_name:'approved/application',encryption:'KMS_DSSE',...(custom?{kms_key:'arn:aws-us-gov:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc'}:{})},'aws_ecr_repository',undefined,region])),
  ...['us-east-1','us-west-2','eu-west-1','us-gov-west-1'].flatMap(region=>['manual','cpu','elb'].map(mode=>['amazon-ec2-auto-scaling','aws_service_autoscaling',{name:'application',template:'lt-0123456789abcdef0',subnets:[subnet,secondSubnet],tracking:mode!=='manual',minimum:mode==='manual'?0:2,desired:mode==='manual'?0:2,health:mode==='elb'?'ELB':'EC2',...(mode==='elb'?{targets:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':elasticloadbalancing:'+region+':123456789012:targetgroup/app/0123456789abcdef'}:{})},'aws_autoscaling_group',undefined,region])),
  ['amazon-elasticache', 'aws_service_elasticache', { name: 'application', version: '7.2', user_group: 'application-users', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_elasticache_replication_group'],
  ['aws-cloudtrail', 'aws_service_cloudtrail', { name: 'application-audit', bucket: 'example-application-audit-123456789012' }, 'aws_cloudtrail'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['allow','block'].flatMap(default_action=>[false,true].map(count=>['aws-wafv2','aws_service_wafv2',{name:'protection-'+index+'-'+default_action+'-'+count,default_action,count,samples:count,rules:AWS_WAF_SERVICE.inputs.find(i=>i.id==='rules').options.map(o=>o.value),...(default_action==='block'?{ip_version:count?'IPV6':'IPV4',allowed:count?['2001:db8::/32']:['192.0.2.0/24']}:{}),alb:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':elasticloadbalancing:'+region+':123456789012:loadbalancer/app/application/0123456789abcdef'},'aws_wafv2_web_acl',undefined,region]))),
  ...['allow','block'].flatMap(default_action=>[false,true].map(count=>['aws-wafv2','aws_service_wafv2',{name:'global-'+default_action+'-'+count,scope:'CLOUDFRONT',default_action,count,...(default_action==='block'?{ip_version:'IPV6',allowed:['2001:db8::/32']}:{})},'aws_wafv2_web_acl'])),
  ...AWS_WAF_SERVICE.inputs.find(i=>i.id==='rules').options.map((option,index)=>['aws-wafv2','aws_service_wafv2',{name:'individual-rule-'+index,rules:[option.value]},'aws_wafv2_web_acl']),
  ['aws-wafv2', 'aws_service_wafv2', { name: 'application' }, 'aws_wafv2_web_acl'],
  ['amazon-cloudwatch', 'aws_service_cloudwatch_dashboard', { name: 'application-dashboard', metrics: [
    ['Functions', 'AWS/Lambda', 'Invocations', 'FunctionName=orders', 'Sum', '300', 'left'],
    ['Functions', 'AWS/Lambda', 'Errors', 'FunctionName=orders', 'Sum', '300', 'right'],
    ['Database', 'AWS/RDS', 'CPUUtilization', 'DBInstanceIdentifier=orders-db', 'Average', '300', 'left'],
  ] }, 'aws_cloudwatch_dashboard'],
  ...['ACCOUNT', 'ORGANIZATION', 'ACCOUNT_UNUSED_ACCESS', 'ORGANIZATION_UNUSED_ACCESS'].map(type => ['taxonomy:iamaccessanalyzer', 'aws_service_access_analyzer', { name: 'application-access', account:'123456789012', type, ...(type.startsWith('ORGANIZATION')?{organization:'o-1234567890'}:{}), ...(type.endsWith('_UNUSED_ACCESS') ? { age: 180 } : {}) }, 'aws_accessanalyzer_analyzer']),
  ['amazon-managed-service-for-prometheus', 'aws_service_prometheus', { name: 'application-metrics' }, 'aws_prometheus_workspace'],
  ['amazon-managed-service-for-prometheus', 'aws_service_prometheus', { name: 'application-metrics-access', writer: role('MetricsWriter'), reader: role('MetricsReader') }, 'aws_iam_role_policy'],
  ['aws-app-runner', 'aws_service_apprunner', { name: 'application', eligible: true, image: '123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:' + 'a'.repeat(64) }, 'aws_apprunner_service'],
  ['aws-app-runner', 'aws_service_apprunner', { name: 'application-public', eligible: true, repository: 'ECR_PUBLIC', image: 'public.ecr.aws/example/application:release' }, 'aws_apprunner_service'],
  ['aws-iam-identity-center', 'aws_service_identity_center', { name: 'ApplicationReadOnly', instance: 'arn:aws:sso:::instance/ssoins-0123456789abcdef' }, 'aws_ssoadmin_permission_set'],
  ['aws-iam-identity-center', 'aws_service_identity_center', { name: 'ApplicationAssigned', instance: 'arn:aws:sso:::instance/ssoins-0123456789abcdef', assign: true, account: '123456789012', principal: '12345678-abcd-abcd-abcd-123456789abc' }, 'aws_ssoadmin_account_assignment'],
  ['aws-lambda', 'aws_service_lambda_sqs', { name: 'application-queue', function_name: 'application', queue: 'arn:aws:sqs:us-east-1:123456789012:application' }, 'aws_lambda_event_source_mapping'],
  ['aws-lambda', 'aws_service_lambda_sqs', { name: 'application-fifo', function_name: 'application', queue: 'arn:aws:sqs:us-east-1:123456789012:application.fifo', partial: true, concurrency: 5, enabled: false }, 'aws_lambda_event_source_mapping'],
  ['aws-appconfig', 'aws_service_appconfig', { name: 'application' }, 'aws_appconfig_deployment'],
  ['aws-appconfig', 'aws_service_appconfig', { name: 'application-staged', deploy: false, schema: '{"type":"object"}', alarm: 'arn:aws:cloudwatch:us-east-1:123456789012:alarm:application-health' }, 'aws_appconfig_environment'],
  ['aws-config', 'aws_service_config', { name: 'application-config', bucket: 'example-application-config-123456789012' }, 'aws_config_configuration_recorder_status'],
  ['aws-config', 'aws_service_config', { name: 'application-config-selected', bucket: 'example-application-selected-config-123456789012', all: false, types: ['AWS::EC2::Instance', 'AWS::S3::Bucket'] }, 'aws_config_configuration_recorder'],
  ['elastic-load-balancing', 'aws_service_nlb', { name: 'application-network', subnets: [subnet], groups: [group], instances: ['i-0123456789abcdef0'], certificate: 'arn:aws:acm:us-east-1:123456789012:certificate/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_lb_listener'],
  ['elastic-load-balancing', 'aws_service_nlb', { name: 'application-tcp', listener: 'TCP', subnets: [subnet], groups: [group], instances: ['i-0123456789abcdef0'] }, 'aws_lb_listener'],
  ['taxonomy:rdsproxy', 'aws_service_rds_proxy', { name: 'application-proxy', target: 'application-db', secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:application/database-abcdef', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_db_proxy'],
  ['taxonomy:rdsproxy', 'aws_service_rds_proxy', { name: 'application-instance-proxy', target_type: 'instance', family: 'MYSQL', iam: 'REQUIRED', target: 'application-db', secret: 'arn:aws:secretsmanager:us-east-1:123456789012:secret:application/database-abcdef', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_db_proxy_target'],
  ...['us-east-1','eu-west-1','us-gov-west-1','us-gov-east-1'].flatMap((region,index)=>['aurora-postgresql','aurora-mysql'].flatMap((engine,engineIndex)=>['provisioned','active','paused'].flatMap(mode=>['aurora','aurora-iopt1'].map((storage,storageIndex)=>['amazon-aurora','aws_service_aurora',{name:'database-'+index+'-'+engineIndex+'-'+mode+'-'+storageIndex,engine,version:engine==='aurora-postgresql'?'16.6':'8.0.mysql_aurora.3.08.0',capacity:mode==='provisioned'?'provisioned':'serverless',...(mode==='provisioned'?{instance_class:AWS_AURORA_SERVICE.inputs.find(i=>i.id==='instance_class').options[(index+engineIndex+storageIndex)%5].value}:{min_acu:mode==='paused'?0:0.5,max_acu:mode==='paused'?256:index%2?128.5:16,...(mode==='paused'?{pause_seconds:index%2?86400:300}:{})}),storage,instances:[1,2,16][(index+engineIndex+storageIndex)%3],retention:index%2?35:1,iam_auth:index%2===0,...(storageIndex?{kms:'arn:'+(region.startsWith('us-gov-')?'aws-us-gov':'aws')+':kms:'+region+':234567890123:key/mrk-'+ 'a'.repeat(32)}:{}),subnets:[subnet,secondSubnet],groups:[group]},'aws_rds_cluster_instance',undefined,region])))),
  ['amazon-aurora', 'aws_service_aurora', { name: 'application-db', version: '16.6', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_rds_cluster_instance'],
  ['amazon-aurora', 'aws_service_aurora', { name: 'application-serverless', version: '16.6', capacity: 'serverless', subnets: [subnet, secondSubnet], groups: [group] }, 'aws_rds_cluster_instance'],
  ['taxonomy:privatelink', 'aws_service_endpoint', { name: 'private-ssm', vpc: 'vpc-0123456789abcdef0', subnets: [subnet], groups: [group] }, 'aws_vpc_endpoint'],
  ['taxonomy:privatelink', 'aws_service_endpoint', { name: 'private-s3', type: 'Gateway', vpc: 'vpc-0123456789abcdef0', routes: ['rtb-0123456789abcdef0'] }, 'aws_vpc_endpoint'],
  ...['us-east-1','eu-west-1','ap-southeast-2','us-west-2'].flatMap((region,regionIndex)=>['PriceClass_100','PriceClass_200','PriceClass_All'].flatMap((price,priceIndex)=>[false,true].map(custom=>['amazon-cloudfront','aws_service_cloudfront',{name:'Site ${literal}',bucket:'example-edge-'+regionIndex+'-'+priceIndex+'-'+custom,price,root:'releases/index.html',...(custom?{aliases:['site.example.com','assets.example.com'],certificate:'arn:aws:acm:us-east-1:123456789012:certificate/12345678-abcd-abcd-abcd-123456789abc',waf:'arn:aws:wafv2:us-east-1:123456789012:global/webacl/application/12345678-abcd-abcd-abcd-123456789abc'}:{})},'aws_cloudfront_distribution',undefined,region]))),
  ['amazon-cloudfront', 'aws_service_cloudfront', { name: 'Application static site', bucket: 'example-application-content-123456789012' }, 'aws_cloudfront_distribution'],
  ['amazon-cloudfront', 'aws_service_cloudfront', { name: 'Application custom site', bucket: 'example-application-custom-content-123456789012', aliases: ['site.example.com'], certificate: 'arn:aws:acm:us-east-1:123456789012:certificate/12345678-abcd-abcd-abcd-123456789abc', waf: 'arn:aws:wafv2:us-east-1:123456789012:global/webacl/application/12345678-abcd-abcd-abcd-123456789abc' }, 'aws_cloudfront_distribution'],
  ['taxonomy:kinesisdatastreams', 'aws_service_kinesis', { account: '123456789012', name: 'application-events' }, 'aws_kinesis_stream'],
  ['taxonomy:kinesisdatastreams', 'aws_service_kinesis', { account: '123456789012', name: 'application-provisioned', mode: 'PROVISIONED', shards: 2, consumer: 'application' }, 'aws_kinesis_stream_consumer'],
  ['taxonomy:systemsmanagerparameterstore', 'aws_service_parameter', { name: '/production/orders/api-url', value: 'https://orders.example.com' }, 'aws_ssm_parameter'],
  ['taxonomy:systemsmanagerparameterstore', 'aws_service_parameter', { name: '/production/orders/credential', type: 'SecureString' }, 'aws_ssm_parameter'],
  ['aws-wafv2', 'aws_service_wafv2', { name: 'application-allowlist', default_action: 'block', allowed: ['192.0.2.0/24'], count: false, alb: 'arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/application/0123456789abcdef' }, 'aws_wafv2_ip_set'],
  ['amazon-api-gateway', 'aws_service_http_api', { name: 'application-jwt', function_name: 'orders', authorization: 'JWT', issuer: 'https://identity.example.com', audiences: ['orders'], scopes: ['orders:read'] }, 'aws_apigatewayv2_authorizer'],
  ['amazon-elastic-file-system', 'aws_service_efs', { name: 'application-provisioned', subnets: [subnet, secondSubnet], groups: [group], throughput: 'provisioned', mibps: 10 }, 'aws_efs_mount_target'],
  ['amazon-elastic-kubernetes-service', 'aws_service_eks', { name: 'application-restricted', version: '1.34', subnets: [subnet, secondSubnet], cluster_role: role('Cluster'), node_role: role('Nodes'), admin: role('Admin'), endpoint: 'both', public_cidrs: ['192.0.2.0/24'] }, 'aws_eks_node_group'],
  ...['us-east-1','us-gov-west-1'].map(region=>['amazon-simple-storage-service','aws_service_s3',{bucket_name:'application-deep-archive',transition_class:'DEEP_ARCHIVE',transition_days:90},'aws_s3_bucket','amazon-s3-glacier-deep-archive',region]),
  ...['spot','mixed'].map(capacity_mode=>['amazon-elastic-container-service','aws_service_ecs_application',{name:'capacity-application',execution_role:role('EcsExecution'),image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'c'.repeat(64),architecture:capacity_mode==='mixed'?'ARM64':'X86_64',subnets:[subnet],groups:[group],capacity_mode,...(capacity_mode==='mixed'?{capacity_base:1,capacity_on_demand_weight:0,capacity_spot_weight:4}:{}),replicas:3},'aws_ecs_task_definition','aws-fargate']),
  ...['spot','mixed'].map(capacity_mode=>['amazon-elastic-container-service','aws_service_ecs',{name:'capacity-service',cluster:'arn:aws:ecs:us-east-1:123456789012:cluster/production',task:'arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',subnets:[subnet],groups:[group],capacity_mode,...(capacity_mode==='mixed'?{capacity_base:1,capacity_on_demand_weight:0,capacity_spot_weight:4}:{})},'aws_ecs_service','aws-fargate']),
];
const onlyAt = process.argv.indexOf('--only');
const fromAt=process.argv.indexOf('--from-entry');
assert.ok(fromAt<0||process.argv[fromAt+1]&&!process.argv[fromAt+1].startsWith('--'),'--from-entry requires a catalog entry ID.');
identityOnlyBlueprints.add('aws_service_chime_meeting_inspect');
identityOnlyBlueprints.add('aws_service_blockchain_query_balance');
identityOnlyBlueprints.add('aws_service_legacy_ml_inventory');
const requested = onlyAt === -1 ? [] : String(process.argv[onlyAt + 1] ?? '').split(',');
const runtimeOnly=process.argv.includes('--runtime-only'),regionAt=process.argv.indexOf('--region');
const featureOnly=process.argv.includes('--feature-routes-only');
const exportsOnly=process.argv.includes('--exports-only');
assert.ok(!featureOnly||!runtimeOnly&&!exportsOnly&&!process.argv.includes('--validate'),'--feature-routes-only is a navigation check without exports or validation.');
assert.ok(!exportsOnly||(!runtimeOnly&&onlyAt!==-1),'--exports-only requires --only and cannot combine with --runtime-only.');
const selected = (runtimeOnly||featureOnly?[]:onlyAt === -1 ? fixtures : fixtures.filter(fixture => requested.includes(fixture[1]))).filter(fixture=>fromAt<0||fixture[4]===process.argv[fromAt+1]);
assert.ok(runtimeOnly||featureOnly||selected.length, 'No browser fixture matched --only.');
assert.ok(!runtimeOnly||!process.argv.includes('--validate'),'Runtime-only checks have no deployment packages to validate.');
await mkdir(WORK_TMP, { recursive: true });
const work = await mkdtemp(path.join(WORK_TMP, 'aws-service-forms-'));
const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), headless: true, args: ['--disable-crashpad-for-testing'] });
const packages = [];
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const web = path.resolve(ROOT, 'web');
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const file = path.resolve(web, '.' + decodeURIComponent(url.pathname));
    if (url.hostname !== 'archtoolkit.test' || !file.startsWith(web + path.sep)) return route.abort();
    try { await route.fulfill({ body: await readFile(file), contentType: { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json' }[path.extname(file)] ?? 'application/octet-stream' }); }
    catch { await route.fulfill({ status: 404, body: 'Missing local file' }); }
  });
  if(runtimeOnly||featureOnly)await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+encodeURIComponent(regionAt<0?'us-east-1':process.argv[regionAt+1]));
  for (const [index, [service, resource, values, emitted, runtimeSource, fixtureRegion='us-east-1']] of selected.entries()) {
    await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+encodeURIComponent(fixtureRegion));
    await page.getByLabel('Service', { exact: true }).selectOption(runtimeSource ?? service);
    if (runtimeSource) {
      assert.equal(await page.getByText('No build definition is loaded for this service.', { exact: true }).count(), 0);
      assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true);
      if(runtimeSource==='aws-fargate'){const routes=setupRoutesForRegion(SERVICE_ENTRY_GUIDANCE.aws[runtimeSource].setups,fixtureRegion),index=routes.findIndex(route=>route.service===service&&route.blueprint===resource);assert.ok(index>=0);await page.getByLabel('Workflow',{exact:true}).selectOption(String(index));}
      const deferredArchive=runtimeSource==='amazon-s3-glacier-deep-archive'&&fixtureRegion==='us-gov-west-1';
      if(deferredArchive)await page.getByLabel('Region / site',{exact:true}).first().selectOption('');
      await page.getByRole('button', { name: /^Open .+ setup$/ }).click();
      if(deferredArchive){assert.ok((await page.locator('body').textContent()).includes('Select a region for this service placement.'));await page.getByLabel('Region / site',{exact:true}).first().selectOption(fixtureRegion);}
      assert.equal(await page.getByLabel('Service', { exact: true }).inputValue(), service);
      assert.equal(await page.getByLabel('Region / site', { exact: true }).first().inputValue(), fixtureRegion);
      if(runtimeSource==='amazon-s3-glacier-deep-archive')assert.equal(await page.locator('[data-input=transition_class]').inputValue(),'DEEP_ARCHIVE','Feature setup lost the selected storage class');
    }
    const resourcePicker=page.getByLabel('Service resource',{exact:true});if(await resourcePicker.inputValue()!==resource)await resourcePicker.selectOption(resource);
    if(resource==='aws_service_clouddirectory_inventory'||resource==='aws_service_clouddirectory_schema'||resource==='aws_service_a2i_private_loop'){
      const access=page.locator('[data-input=service_existing_customer]');assert.equal(await access.count(),1,'Cloud Directory has one existing-access control');assert.equal(await access.inputValue(),'false');
      await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Existing customer guard cannot be bypassed');
    }
    if (resource === 'aws_service_apprunner') assert.equal(await page.getByRole('link', { name: 'AWS availability details', exact: true }).isVisible(), true);
    for (const [id, value] of Object.entries(values)) {
      const field = page.locator('[data-input=' + id + ']');
      await field.evaluate(element => { for (let parent = element.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'DETAILS') parent.open = true; });
      if (await field.evaluate(element => element.classList.contains('checklist'))) {
        const names = Array.isArray(value) ? value : String(value).split(',').map(name => name.trim()).filter(Boolean);
        for (const checkbox of await field.getByRole('checkbox').all()) await checkbox.setChecked(false);
        for (const name of names) {
          const index=await field.getByRole('checkbox').evaluateAll((boxes,value)=>boxes.findIndex(box=>box.value===value),String(name));
          await (index>=0?field.getByRole('checkbox').nth(index):field.getByRole('checkbox',{name:String(name),exact:true})).setChecked(true);
        }
      }
      else if (Array.isArray(value) && Array.isArray(value[0])) {
        while (await field.locator('tbody tr').count() < value.length) await field.getByRole('button', { name: 'Add row', exact: true }).click();
        for (const [row, cells] of value.entries()) for (const [column, text] of cells.entries()) {
          const cell = field.locator('tbody tr').nth(row).locator('input, select').nth(column);
          if (await cell.evaluate(element => element.tagName === 'SELECT')) await cell.selectOption(String(text)); else await cell.fill(String(text));
        }
      }
      else if (Array.isArray(value)) {
        if (await field.evaluate(element => element.tagName === 'INPUT')) await field.fill(value.join(','));
        else for (const item of value) { const input = field.locator('input').first(); await input.fill(item); await input.press('Enter'); }
      }
      else if (await field.evaluate(element => element.tagName === 'SELECT')) await field.selectOption(String(value));
      else if (typeof value === 'boolean') await field.setChecked(value);
      else if (await field.evaluate(element => element.classList.contains('table-editor'))) {
        await field.getByRole('button',{name:'Edit as text',exact:true}).click();
        await field.locator('textarea:not([hidden])').fill(String(value));
        await field.getByRole('button',{name:'Back to the grid',exact:true}).click();
        assert.equal(await field.locator('tbody tr').count(),String(value).split('\n').filter(line=>line.trim()).length,'Table rows did not survive the text/grid round trip');
      }
      else if (await field.evaluate(element => element.classList.contains('list-editor'))) {
        for (const item of String(value).split(',').map(item => item.trim()).filter(Boolean)) {
          const input = field.locator('input').first(); await input.fill(item); await input.press('Enter');
        }
      }
      else if (await field.locator('select').count()) {
        const select = field.locator('select');
        const known = await select.locator('option').evaluateAll((options, requested) => options.some(option => option.value === requested), String(value));
        await select.selectOption(known ? String(value) : '__custom__');
        if (!known) await field.locator('input').first().fill(String(value));
      }
      else await field.fill(String(value));
    }
    if(resource==='aws_service_internetmonitor_vpc'){
      const score=page.locator('[data-input=availability]'),original=await score.inputValue();
      assert.equal(await score.getAttribute('step'),'any','Fractional health scores need native browser support');
      assert.equal(await score.evaluate(node=>node.validity.valid),true,'Valid fractional score should pass browser validity');
      await score.fill('0');await page.locator('[data-control=generate]').click();
      assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Provider-omitted zero must block export');
      await score.fill(original);
    }
    await page.locator('[data-control=generate]').click();
    const button = page.getByRole('button', { name: 'Export deployment package', exact: true });
    assert.equal(await button.isDisabled(), false, resource + ' did not pass generation\n' + await page.locator('body').textContent());
    const event = page.waitForEvent('download');
    await button.click();
    const download = await event, file = path.join(work, resource + '-' + index + '.zip');
    await download.saveAs(file);
    const zip = openZip(new Uint8Array(await readFile(file)));
    const deployment=JSON.parse(await zip.text('service-deployment.json'));
    assert.equal(deployment.resource, resource);
    if(['aws_service_ecs','aws_service_ecs_application'].includes(resource))assert.equal(deployment.account,'123456789012','ECS deployment lost its caller-bound owner');
    assert.equal(deployment.region,values.aws_region??fixtureRegion,'Deployment manifest lost the generated Region');
    if(/^\d{12}$/.test(String(values.account??'')))assert.equal(deployment.account,values.account,resource+' lost its generated owner account');
    const terraform = await zip.text('main.tf');
    if(identityOnlyBlueprints.has(resource)){
      assert.ok(terraform.includes('data "aws_caller_identity"'),resource);assert.doesNotMatch(terraform,/resource\s+"|local-exec/);
    }else assert.ok(terraform.includes('resource "' + emitted + '"'), resource);
    if (['aws_service_efs', 'aws_service_ebs'].includes(resource)) assert.match(terraform, /tags\s+= \{ Name = "[^"]+" \}/);
    if (resource === 'aws_service_lambda_sqs' && values.partial === true) assert.match(terraform, /ReportBatchItemFailures/);
    if (resource === 'aws_service_lambda_sqs' && values.enabled === false) assert.match(terraform, /enabled\s+= false/);
    if (resource === 'aws_service_config' && values.all === false) assert.match(terraform, /resource_types\s+= \["AWS::EC2::Instance", "AWS::S3::Bucket"\]/);
    if (resource === 'aws_service_appconfig' && values.deploy === false) assert.doesNotMatch(terraform, /resource "aws_appconfig_deployment"/);
    if (resource === 'aws_service_wafv2' && values.count === false) assert.match(terraform, /none\s*\{/);
    if (resource === 'aws_service_wafv2' && values.default_action === 'block') assert.match(terraform, /AllowedClients/);
    if (resource === 'aws_service_cloudwatch_dashboard') { const body = JSON.parse(await zip.text('dashboard.json')); assert.equal(body.widgets.length, 2); assert.equal(body.widgets[0].properties.metrics.length, 2); assert.equal(body.widgets[0].properties.metrics[1].at(-1).yAxis, 'right'); }
    if (resource === 'aws_service_codepipeline') { assert.match(await zip.text('modules/build/main.tf'), /type\s+= "CODEPIPELINE"/); assert.match(await zip.text('modules/build/buildspec.yml'), /artifacts:/); assert.ok(zip.names.includes('modules/build/providers.tf')); }
    if (resource.startsWith('aws_service_datasync_')) {
      for (const name of ['OPERATE.py', 'OPERATOR.md', 'TRANSFER-CONFIG.json']) assert.ok(zip.names.includes(name), resource + ' missing ' + name);
      const config = JSON.parse(await zip.text('TRANSFER-CONFIG.json'));
      assert.equal(config.source.kind, resource === 'aws_service_datasync_s3' ? 's3' : resource.startsWith('aws_service_datasync_smb_') ? 'smb' : 'nfs');
      assert.equal(config.options.OverwriteMode, values.overwrite ?? 'NEVER');
      assert.match(await zip.text('OPERATE.py'), /total_max_attempts/);
    }
    if (resource === 'aws_service_elasticache_sharded') {
      const expected = AWS_ELASTICACHE_SHARDED_SERVICE.build({ ...defaultValues(AWS_ELASTICACHE_SHARDED_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','SHARDED-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_elasticache_serverless') {
      const expected = AWS_ELASTICACHE_SERVERLESS_SERVICE.build({ ...defaultValues(AWS_ELASTICACHE_SERVERLESS_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CACHE-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_webrtc_storage') {
      const expected = AWS_WEBRTC_STORAGE_SERVICE.build({ ...defaultValues(AWS_WEBRTC_STORAGE_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['OPERATE.py','STORAGE-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_webrtc_signaling') {
      const expected = AWS_WEBRTC_SERVICE.build({ ...defaultValues(AWS_WEBRTC_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','SIGNALING-CONFIG.json','SIGNALING.template.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_kinesis_video') {
      const expected = AWS_KINESIS_VIDEO_SERVICE.build({ ...defaultValues(AWS_KINESIS_VIDEO_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','VIDEO-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_ivs_chat') {
      const expected = AWS_IVS_CHAT_SERVICE.build({ ...defaultValues(AWS_IVS_CHAT_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CHAT-CONFIG.json','REVIEW-PERMISSION.example.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_ivs_channel') {
      const expected = AWS_IVS_SERVICE.build({ ...defaultValues(AWS_IVS_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CHANNEL-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_instance_connect') {
      const expected = AWS_INSTANCE_CONNECT_SERVICE.build({ ...defaultValues(AWS_INSTANCE_CONNECT_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CONNECTION-CONFIG.json','CONNECT-EXAMPLE.txt']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if (resource === 'aws_service_eks_pod_identity_s3') {
      const expected = AWS_EKS_POD_IDENTITY_SERVICE.build({ ...defaultValues(AWS_EKS_POD_IDENTITY_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CLIENT.py','WORKLOAD-CONFIG.json','smoke-job.yaml']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
    }
    if(resource==='aws_service_ecs_cpu_scaling') {
      const expected=AWS_ECS_SCALING_SERVICE.build({...defaultValues(AWS_ECS_SCALING_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','SCALING-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_codeconnections_pending') {
      const expected=AWS_CODECONNECTIONS_SERVICE.build({...defaultValues(AWS_CODECONNECTIONS_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','SOURCE-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_computeoptimizer_ec2') {
      const expected=AWS_COMPUTEOPTIMIZER_SERVICE.build({...defaultValues(AWS_COMPUTEOPTIMIZER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','ANALYSIS-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_resource_explorer_local') {
      const expected=AWS_RESOURCE_EXPLORER_SERVICE.build({...defaultValues(AWS_RESOURCE_EXPLORER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','INDEX-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_codeartifact_repository') {
      const expected=AWS_CODEARTIFACT_SERVICE.build({...defaultValues(AWS_CODEARTIFACT_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','ARTIFACT-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_rbin_retention') {
      const expected=AWS_RBIN_SERVICE.build({...defaultValues(AWS_RBIN_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','RETENTION-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_docdb'||resource==='aws_service_emr_serverless'||resource==='aws_service_fsx_windows'||resource==='aws_service_guardduty'||resource==='aws_service_account_region'){
      const blueprint=resource==='aws_service_docdb'?AWS_DOCDB_SERVICE:resource==='aws_service_fsx_windows'?AWS_FSX_WINDOWS_SERVICE:resource==='aws_service_guardduty'?AWS_GUARDDUTY_SERVICE:resource==='aws_service_account_region'?AWS_ACCOUNT_REGION_SERVICE:AWS_EMR_SERVERLESS_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_firehose_s3'){
      const expected=AWS_FIREHOSE_SERVICE.build({...defaultValues(AWS_FIREHOSE_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_cognito_m2m'){
      const expected=AWS_COGNITO_M2M_SERVICE.build({...defaultValues(AWS_COGNITO_M2M_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_cognito'){
      const expected=AWS_COGNITO_SERVICE.build({...defaultValues(AWS_COGNITO_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_profiler_staged'){
      const expected=AWS_PROFILER_SERVICE.build({...defaultValues(AWS_PROFILER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','PROFILER-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_swf_domain'){
      const expected=AWS_SWF_SERVICE.build({...defaultValues(AWS_SWF_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','WORKFLOW-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_licensemanager_manual'){
      const expected=AWS_LICENSEMANAGER_SERVICE.build({...defaultValues(AWS_LICENSEMANAGER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','LICENSE-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_cost_anomaly_alert'){
      const expected=AWS_COST_ANOMALY_SERVICE.build({...defaultValues(AWS_COST_ANOMALY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','ANOMALY-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ec2_quota'){
      const expected=AWS_QUOTA_SERVICE.build({...defaultValues(AWS_QUOTA_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','QUOTA-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_catalog_portfolio'){
      const expected=AWS_SERVICECATALOG_SERVICE.build({...defaultValues(AWS_SERVICECATALOG_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','CATALOG-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_costhub_preferences'){
      const expected=AWS_COSTHUB_SERVICE.build({...defaultValues(AWS_COSTHUB_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['PREFERENCES.py','COSTHUB-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_costhub_enrollment'){
      const expected=AWS_COSTHUB_ENROLLMENT_SERVICE.build({...defaultValues(AWS_COSTHUB_ENROLLMENT_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['ENROLL.py','ENROLLMENT-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_costhub_delegate'){
      const expected=AWS_COSTHUB_DELEGATE_SERVICE.build({...defaultValues(AWS_COSTHUB_DELEGATE_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['DELEGATE.py','DELEGATE-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_health_report'){
      const expected=AWS_HEALTH_SERVICE.build({...defaultValues(AWS_HEALTH_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['HEALTH-REPORT.py','HEALTH-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_tagging_report'){
      const expected=AWS_TAGGING_SERVICE.build({...defaultValues(AWS_TAGGING_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['TAGGING-REPORT.py','TAGGING-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_sustainability_carbon'){
      const expected=AWS_SUSTAINABILITY_SERVICE.build({...defaultValues(AWS_SUSTAINABILITY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['SUSTAINABILITY-REPORT.py','SUSTAINABILITY-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_securityir_memberships'){
      const expected=AWS_SECURITYIR_SERVICE.build({...defaultValues(AWS_SECURITYIR_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['MEMBERSHIPS.py','SECURITYIR-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_clouddirectory_inventory'){
      const expected=AWS_CLOUDDIRECTORY_SERVICE.build({...defaultValues(AWS_CLOUDDIRECTORY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['DIRECTORIES.py','DIRECTORY-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_clouddirectory_schema'){
      const expected=AWS_CLOUDDIRECTORY_SCHEMA_SERVICE.build({...defaultValues(AWS_CLOUDDIRECTORY_SCHEMA_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['SCHEMA-SNAPSHOT.py','SCHEMA-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_polly_speech'){
      const expected=AWS_POLLY_SERVICE.build({...defaultValues(AWS_POLLY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['SPEECH.py','POLLY-CONFIG.json','EXISTING-ROLE-PERMISSIONS.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_comprehendmedical_sync'){
      const expected=AWS_COMPREHENDMEDICAL_SERVICE.build({...defaultValues(AWS_COMPREHENDMEDICAL_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['ANALYZE.py','MEDICAL-CONFIG.json','EXISTING-ROLE-PERMISSIONS.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_a2i_private_loop'){
      const expected=AWS_A2I_SERVICE.build({...defaultValues(AWS_A2I_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['HUMAN-LOOP.py','A2I-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_keyspaces_cdc'){
      const expected=AWS_KEYSPACES_CDC_SERVICE.build({...defaultValues(AWS_KEYSPACES_CDC_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['CDC.py','CDC-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_arc_routing_foundation'){
      const expected=AWS_ARC_SERVICE.build({...defaultValues(AWS_ARC_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['PREFLIGHT.py','VERIFY-FOUNDATION.py','SWITCH-PAIR.py','ARC-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_arc_zonal_shift'){
      const expected=AWS_ARC_ZONAL_SERVICE.build({...defaultValues(AWS_ARC_ZONAL_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['ZONAL.py','ZONAL-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_legacy_ml_inventory'){
      const expected=AWS_LEGACY_ML_SERVICE.build({...defaultValues(AWS_LEGACY_ML_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['INVENTORY.py','ML-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(await page.locator('[data-input=service_existing_customer]').count(),1,'Legacy ML must have one eligibility control');await page.locator('[data-input=service_existing_customer]').selectOption('false');await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Unconfirmed legacy account access must block export');
    }
    if(resource==='aws_service_blockchain_query_balance'){
      const expected=AWS_BLOCKCHAIN_QUERY_SERVICE.build({...defaultValues(AWS_BLOCKCHAIN_QUERY_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['BALANCE.py','COMPARE.py','TARGET-BALANCE.example.json','QUERY-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(await page.locator('[data-input=service_existing_customer]').count(),1,'Query eligibility must not be duplicated');
      await page.locator('[data-input=service_existing_customer]').selectOption('false');await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Unconfirmed Query access must block export');
    }
    if(resource==='aws_service_chime_meeting_inspect'){
      const expected=AWS_CHIME_MEETINGS_SERVICE.build({...defaultValues(AWS_CHIME_MEETINGS_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','MEETING-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      await page.locator('[data-input=approved]').selectOption('false');assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Revoked meeting metadata approval invalidates export');
    }
    if(resource==='aws_service_pricelist_ec2'||resource==='aws_service_pricelist_ebs_gp3'){
      const blueprint=resource==='aws_service_pricelist_ec2'?AWS_PRICELIST_SERVICE:AWS_EBS_PRICELIST_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['QUOTE.py','PRICE-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      if(resource==='aws_service_pricelist_ebs_gp3'){await page.locator('[data-input=approved]').selectOption('false');assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Revoked storage quote approval invalidates export');}
    }
    if(resource==='aws_service_rds_sqlserver'){
      const expected=AWS_RDS_SQLSERVER_SERVICE.build({...defaultValues(AWS_RDS_SQLSERVER_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['PROCESSORS.py','SQLSERVER-CPU-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.doesNotMatch(terraform,/processor_features/);
    }
    if(resource==='aws_service_ec2'){
      const blueprint=addServicesFor('aws').find(row=>row.id===service).terraform.find(form=>form.id===resource),expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values},'server');assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','README.md','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      if(values.cpu_mode==='custom'){
        assert.match(terraform,/data "aws_ec2_instance_type" "cpu"/);assert.match(terraform,/valid_cores/);assert.match(terraform,/valid_threads_per_core/);assert.ok(terraform.includes('core_count = '+values.cpu_cores));assert.ok(terraform.includes('threads_per_core = '+values.cpu_threads));assert.ok((await zip.text('outputs.tf')).includes('value = '+(values.cpu_cores*Number(values.cpu_threads))));
      }else assert.doesNotMatch(terraform,/cpu_options/);
      assert.match(terraform,/data "aws_ami" "selected"/);assert.match(terraform,/supported_architectures/);assert.match(terraform,/supported_root_device_types/);assert.match(terraform,/supported_virtualization_types/);
      assert.match(await zip.text('README.md'),/not the physical host core count/);
    }
    if(resource==='aws_service_gamelift_queue'){
      const expected=AWS_GAMELIFT_QUEUE_SERVICE.build({...defaultValues(AWS_GAMELIFT_QUEUE_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['QUEUE.py','QUEUE-CONFIG.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.doesNotMatch(await zip.text('main.tf'),/resource\s+"|filter_configuration|local-exec/);
    }
    if(resource==='aws_service_arc_region_asg_plan'){
      const expected=AWS_ARC_REGION_PLAN_SERVICE.build({...defaultValues(AWS_ARC_REGION_PLAN_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['REGION-PLAN.py','EVALUATE-REGION.py','OBSERVE-EXECUTION.py','REGION-PLAN-CONFIG.json','PLAN-REQUEST.json','requirements.txt','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ram_private_subnet'){
      const expected=AWS_RAM_SERVICE.build({...defaultValues(AWS_RAM_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','RAM-CONFIG.json','main.tf','outputs.tf','providers.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_privateca_subordinate') {
      const expected=AWS_PRIVATECA_SERVICE.build({...defaultValues(AWS_PRIVATECA_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','GET-CSR.ps1','CA-CONFIG.json','main.tf','outputs.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_cognito_identity_read') {
      const expected=AWS_COGNITO_IDENTITY_SERVICE.build({...defaultValues(AWS_COGNITO_IDENTITY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','FEDERATE-CHECK.py','IDENTITY-CONFIG.json','ACCESS-POLICY-REVIEW.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_appinsights_ec2') {
      const expected=AWS_APPINSIGHTS_SERVICE.build({...defaultValues(AWS_APPINSIGHTS_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','APPINSIGHTS-CONFIG.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_cloudfront_kvs_flag') {
      const expected=AWS_CLOUDFRONT_KVS_SERVICE.build({...defaultValues(AWS_CLOUDFRONT_KVS_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['versions.tf','SERVICE-SETUP.md','outputs.tf','requirements.txt'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      for(const name of ['INSPECT.py','KVS-CONFIG.json','FEATURE-FLAG.js','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_internetmonitor_vpc') {
      const expected=AWS_INTERNETMONITOR_SERVICE.build({...defaultValues(AWS_INTERNETMONITOR_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','INTERNET-CONFIG.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_networkmonitor_probe') {
      const expected=AWS_NETWORKMONITOR_SERVICE.build({...defaultValues(AWS_NETWORKMONITOR_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','NETWORK-CONFIG.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_kinesis') {
      const expected=AWS_KINESIS_SERVICE.build({...defaultValues(AWS_KINESIS_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','KINESIS-CONFIG.json','main.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_detective_graph') {
      const expected=AWS_DETECTIVE_SERVICE.build({...defaultValues(AWS_DETECTIVE_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','DETECTIVE-CONFIG.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(['aws_service_fsx_ontap','aws_service_fsx_lustre','aws_service_fsx_openzfs'].includes(resource)) {
      const blueprint=resource==='aws_service_fsx_ontap'?AWS_FSX_ONTAP_SERVICE:resource==='aws_service_fsx_lustre'?AWS_FSX_LUSTRE_SERVICE:AWS_FSX_OPENZFS_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_dlm_volume_snapshots') {
      const expected=AWS_DLM_SERVICE.build({...defaultValues(AWS_DLM_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      for(const name of ['INSPECT.py','CHECK-SNAPSHOTS.py','DLM-CONFIG.json','main.tf','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_dsql_private_pair') {
      const expected=AWS_DSQL_MULTIREGION_SERVICE.build({...defaultValues(AWS_DSQL_MULTIREGION_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['versions.tf','SERVICE-SETUP.md','MIGRATION-OPERATIONS.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      for(const name of ['CHECK-PAIR.py','MULTIREGION-CONFIG.json','providers.tf','primary/main.tf','secondary/main.tf','primary/versions.tf','secondary/versions.tf','primary/INSPECT.py','secondary/INSPECT.py','primary/DSQL-CONFIG.json','secondary/DSQL-CONFIG.json','primary/CHECK-CONNECTION.py','secondary/CHECK-CONNECTION.py'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_bedrock_inference'){
      const expected=AWS_BEDROCK_SERVICE.build({...defaultValues(AWS_BEDROCK_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if (resource === 'aws_service_dsql_private_single') {
      const expected=AWS_DSQL_SERVICE.build({...defaultValues(AWS_DSQL_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      for(const name of ['INSPECT.py','DSQL-CONFIG.json','CHECK-CONNECTION.py','AUTHORIZE-REVIEW.sql','CHECK.sql','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_appflow_salesforce_s3') {
      const expected=AWS_APPFLOW_SERVICE.build({...defaultValues(AWS_APPFLOW_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','versions.tf','SERVICE-SETUP.md','INSPECT.py','FLOW-CONFIG.json','BUCKET-POLICY-MERGE.json','START-APPROVED.ps1','providers.tf','requirements.txt'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_access_analyzer') {
      const expected=AWS_ACCESS_ANALYZER_SERVICE.build({...defaultValues(AWS_ACCESS_ANALYZER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','ANALYZER-CONFIG.json','GET-FINDINGS.ps1','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_mwaa_private') {
      const expected=AWS_MWAA_SERVICE.build({...defaultValues(AWS_MWAA_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','MWAA-CONFIG.json','review_smoke_dag.py'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_storagegateway_nfs') {
      const expected=AWS_STORAGEGATEWAY_SERVICE.build({...defaultValues(AWS_STORAGEGATEWAY_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','FILESHARE-CONFIG.json'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_cloudwan_isolated_core') {
      const expected=AWS_CLOUDWAN_SERVICE.build({...defaultValues(AWS_CLOUDWAN_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','CORE-POLICY.json','NETWORK-CONFIG.json','providers.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_directconnect_private_vif') {
      const expected=AWS_DIRECTCONNECT_SERVICE.build({...defaultValues(AWS_DIRECTCONNECT_SERVICE),aws_region:'us-east-1',...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','CONNECTION-CONFIG.json','CPE-REVIEW.cfg','variables.tf'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_drs_recovery') {
      const expected=AWS_DRS_SERVICE.build({...defaultValues(AWS_DRS_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['OPERATE.py','RECOVERY-CONFIG.json'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(JSON.parse(await zip.text('service-deployment.json')).region,fixtureRegion);
    }
    if (resource === 'aws_service_redshift_provisioned') {
      const expected=AWS_REDSHIFT_PROVISIONED_SERVICE.build({...defaultValues(AWS_REDSHIFT_PROVISIONED_SERVICE),aws_region:'us-east-1',...values});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['INSPECT.py','WAREHOUSE-CONFIG.json','CHECK.sql'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_pipes_sqs_lambda') {
      const expected=AWS_PIPES_SERVICE.build({...defaultValues(AWS_PIPES_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if (resource === 'aws_service_scheduler_lambda') {
      const expected=AWS_SCHEDULER_SERVICE.build({...defaultValues(AWS_SCHEDULER_SERVICE),aws_region:fixtureRegion,...values});
      assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
    }
    if(resource==='aws_service_aurora'){
      const expected=AWS_AURORA_SERVICE.build({...defaultValues(AWS_AURORA_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md','CHECK-CAPACITY.ps1'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_athena'){
      const expected=AWS_ATHENA_SERVICE.build({...defaultValues(AWS_ATHENA_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md','QUERY-EXAMPLE.json'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ssm_patching'){
      const expected=AWS_SSM_PATCHING_SERVICE.build({...defaultValues(AWS_SSM_PATCHING_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md','PREFLIGHT.ps1','OPERATE.ps1'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ssm_session'){
      const expected=AWS_SSM_SESSION_SERVICE.build({...defaultValues(AWS_SSM_SESSION_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md','SESSION-DOCUMENT.json','CONNECT.ps1'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_stepfunctions'){
      const expected=AWS_STEPFUNCTIONS_SERVICE.build({...defaultValues(AWS_STEPFUNCTIONS_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_eventbridge'){
      const expected=AWS_EVENTBRIDGE_SERVICE.build({...defaultValues(AWS_EVENTBRIDGE_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_private_api'){
      const expected=AWS_PRIVATE_API_SERVICE.build({...defaultValues(AWS_PRIVATE_API_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_http_api'){
      const expected=AWS_API_SERVICE.build({...defaultValues(AWS_API_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_wafv2'){
      const expected=AWS_WAF_SERVICE.build({...defaultValues(AWS_WAF_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_acm'){
      const expected=AWS_ACM_SERVICE.build({...defaultValues(AWS_ACM_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_alb'){
      const expected=AWS_ALB_SERVICE.build({...defaultValues(AWS_ALB_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_backup'){
      const expected=AWS_BACKUP_SERVICE.build({...defaultValues(AWS_BACKUP_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_cloudfront'){
      const expected=AWS_CLOUDFRONT_SERVICE.build({...defaultValues(AWS_CLOUDFRONT_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_apprunner'){
      const expected=AWS_APPRUNNER_SERVICE.build({...defaultValues(AWS_APPRUNNER_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      if(values.repository!=='ECR_PUBLIC'||values.role||values.connector)assert.equal(deployment.account,'123456789012','App Runner lost its caller-bound owner');
    }
    if(resource==='aws_service_eks'){
      const expected=AWS_EKS_SERVICE.build({...defaultValues(AWS_EKS_SERVICE),aws_region:fixtureRegion,...Object.fromEntries(Object.entries(values).map(([key,value])=>[key,Array.isArray(value)?value.join(','):value]))});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(deployment.account,'123456789012','Cross-account admin changed the caller-bound cluster owner');
      assert.ok((await zip.text('IMPLEMENTATION.md')).includes('123456789012'),'Implementation guide lost the cluster owner');
      if(values.desired===0){
        await page.getByRole('button',{name:'Add configured service to project',exact:true}).click();
        const projectEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download service project',exact:true}).click();
        const projectDownload=await projectEvent,projectDirectory=path.join(work,'project-checks');await mkdir(projectDirectory,{recursive:true});const projectFile=path.join(projectDirectory,'eks-'+index+'-project.zip');await projectDownload.saveAs(projectFile);
        const projectZip=openZip(new Uint8Array(await readFile(projectFile))),project=JSON.parse(await projectZip.text('service-project.json'));assert.equal(project.services.at(-1).account,'123456789012','Project owner followed administrator account');
      }
    }
    if(resource==='aws_service_elasticache'){
      const expected=AWS_ELASTICACHE_SERVICE.build({...defaultValues(AWS_ELASTICACHE_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_rds'){
      const expected=AWS_RDS_SERVICE.build({...defaultValues(AWS_RDS_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(await page.locator('[data-input=password]').count(),0,'RDS credentials remain managed, not form inputs');
    }
    if(resource==='aws_service_vpc'){
      const blueprint=addServicesFor('aws').find(row=>row.id==='amazon-virtual-private-cloud').terraform.find(b=>b.id===resource);
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values},'');assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_cloudwatch'||resource==='aws_service_cloudwatch_logs'){
      const blueprint=resource==='aws_service_cloudwatch'?AWS_CLOUDWATCH_SERVICE:AWS_CLOUDWATCH_LOGS_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_route53'){
      const expected=AWS_ROUTE53_SERVICE.build({...defaultValues(AWS_ROUTE53_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_s3'){
      const expected=AWS_S3_SERVICE.build({...defaultValues(AWS_S3_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_lambda'){
      const expected=AWS_LAMBDA_SERVICE.build({...defaultValues(AWS_LAMBDA_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_iam'){
      const expected=AWS_IAM_SERVICE.build({...defaultValues(AWS_IAM_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      assert.equal(await page.locator('[data-input=permissions_boundary]').count(),['role','user'].includes(values.kind)?1:0);
    }
    if(resource==='aws_service_sqs'||resource==='aws_service_sns'){
      const blueprint=resource==='aws_service_sqs'?AWS_SQS_SERVICE:AWS_SNS_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_kms'||resource==='aws_service_secretsmanager'){
      const blueprint=resource==='aws_service_kms'?AWS_KMS_SERVICE:AWS_SECRETS_SERVICE;
      const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md',...(expected.files['variables.tf']?['variables.tf']:[])])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
      if(resource==='aws_service_secretsmanager')assert.equal(await page.locator('[data-input=initial_secret_string]').count(),0,'Secret values must remain deployment-only inputs');
    }
    if(resource==='aws_service_dynamodb'){
      const expected=AWS_DYNAMODB_SERVICE.build({...defaultValues(AWS_DYNAMODB_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ecr'){
      const expected=AWS_ECR_SERVICE.build({...defaultValues(AWS_ECR_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(['aws_service_ecs','aws_service_ecs_application'].includes(resource)&&['spot','mixed'].includes(values.capacity_mode)){assert.ok(zip.names.includes('CAPACITY-CHECK.ps1'));assert.match(terraform,/capacity_provider_strategy/);assert.doesNotMatch(terraform,/launch_type\s*=/);assert.ok((await zip.text('IMPLEMENTATION.md')).includes('](CAPACITY-CHECK.ps1)'));}
    if(resource==='aws_service_ecs_application'){
      const expected=AWS_ECS_APP_SERVICE.build({...defaultValues(AWS_ECS_APP_SERVICE),aws_region:fixtureRegion,...values,subnets:values.subnets.join(','),groups:values.groups.join(',')});assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      if(values.count_owner==='autoscaling'){assert.match(terraform,/ignore_changes\s+= \[desired_count\]/);assert.match(terraform,/desired_count\s+= 0/);assert.match(terraform,/load_balancer_arns/);}
    }
    if(resource==='aws_service_ecs'){
      const expected=AWS_ECS_SERVICE.build({...defaultValues(AWS_ECS_SERVICE),aws_region:fixtureRegion,...values,subnets:values.subnets.join(','),groups:values.groups.join(',')});assert.deepEqual(expected.findings,[]);
      for(const[name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,resource+' exported stale '+name);
      if(values.load_balancing==='existing_tcp'){assert.match(terraform,/load_balancer \{/);assert.match(terraform,/container_definitions/);assert.match(terraform,/load_balancer_arns/);}
      if(values.count_owner==='autoscaling')assert.match(terraform,/ignore_changes\s+= \[desired_count\]/);else assert.doesNotMatch(terraform,/ignore_changes/);
    }
    if(resource==='aws_service_efs'){
      const expected=AWS_EFS_SERVICE.build({...defaultValues(AWS_EFS_SERVICE),aws_region:fixtureRegion,...values,subnets:values.subnets.join(','),groups:values.groups.join(',')});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_ebs'){
      const expected=AWS_EBS_SERVICE.build({...defaultValues(AWS_EBS_SERVICE),aws_region:fixtureRegion,...values});assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if(resource==='aws_service_autoscaling'){
      const expected=AWS_AUTOSCALING_SERVICE.build({...defaultValues(AWS_AUTOSCALING_SERVICE),aws_region:fixtureRegion,...values,subnets:values.subnets.join(',')});
      assert.deepEqual(expected.findings,[]);
      for(const name of ['main.tf','outputs.tf','providers.tf','versions.tf','SERVICE-SETUP.md'])assert.equal(await zip.text(name),expected.files[name],resource+' exported stale '+name);
    }
    if (resource === 'aws_service_mgn_pilot'||resource === 'aws_service_mgn_cutover') {
      const blueprint=resource==='aws_service_mgn_pilot'?AWS_MGN_SERVICE:AWS_MGN_CUTOVER_SERVICE;
      const expected = blueprint.build({ ...defaultValues(blueprint), aws_region:fixtureRegion, ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['OPERATE.py','requirements.txt','main.tf','providers.tf','versions.tf','SERVICE-SETUP.md',...(expected.files['outputs.tf']?['outputs.tf']:[]),...(resource==='aws_service_mgn_cutover'?['CHECK-TARGET.py','DECIDE.py','CUTOVER-CONFIG.json']:['PILOT-CONFIG.json'])]) assert.equal(await zip.text(name), expected.files[name], resource + ' exported stale ' + name);
      if(resource==='aws_service_mgn_cutover')assert.ok(!zip.names.includes('PILOT-CONFIG.json'));
    }
    if (resource === 'aws_service_sagemaker_endpoint') {
      const expected = AWS_SAGEMAKER_SERVICE.build({ ...defaultValues(AWS_SAGEMAKER_SERVICE), aws_region:'us-east-1', ...values });
      assert.deepEqual(expected.findings, []);
      for (const name of ['PREFLIGHT.py','CHECK.py','CLIENT-CONFIG.json']) assert.equal(await zip.text(name), expected.files[name], resource + ' exported a stale or changed ' + name);
    }
    for (const name of ['SERVICE-SETUP.md', 'IMPLEMENTATION.md']) assert.ok(zip.names.includes(name), resource + ' missing ' + name);
    if(resource==='aws_service_account_region'){
      const selectedRegion=values.aws_region??fixtureRegion;
      const instructions=await zip.text('IMPLEMENTATION.md');
      assert.ok(instructions.includes('Region: '+selectedRegion));
      for(const name of ['SERVICE-SETUP.md','PREFLIGHT.ps1','main.tf'])assert.ok(instructions.includes(']('+name+')'),'Implementation omitted actual artifact '+name);
      await page.getByRole('button',{name:'Add configured service to project',exact:true}).click();
      const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download service project',exact:true}).click();
      const projectDownload=await pending,projectFile=path.join(work,'account-region-project-'+index+'.zip');await projectDownload.saveAs(projectFile);
      const projectZip=openZip(new Uint8Array(await readFile(projectFile))),project=JSON.parse(await projectZip.text('service-project.json'));
      assert.equal(project.services.at(-1).region,selectedRegion,'Service project lost the generated Region');
      assert.equal(project.services.at(-1).environment,'commercial');
    }
    if(resource==='aws_service_costhub_delegate'){
      assert.ok((await zip.text('IMPLEMENTATION.md')).includes(values.account),'Implementation instructions lost the declared owner');
      const header=page.getByLabel('Account / project / site',{exact:true});
      const refill=async()=>{
        await page.getByLabel('Service resource',{exact:true}).selectOption(resource);
        const declaredHeader=await header.inputValue();
        if(/^\d{12}$/.test(declaredHeader))assert.equal(await page.locator('[data-input=account]').inputValue(),declaredHeader,'Placement account did not prefill the selected owner field');
        for(const [id,value]of Object.entries(values)){
          const field=page.locator('[data-input='+id+']');
          await field.evaluate(element=>{for(let p=element.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
          if(await field.evaluate(element=>element.tagName==='SELECT'))await field.selectOption(String(value));else await field.fill(String(value));
        }
        await page.locator('[data-control=generate]').click();
      };
      await header.fill('210987654321');await header.press('Tab');await refill();
      assert.equal(await button.isDisabled(),true,'A different header account must block service export');
      assert.equal(await page.getByRole('button',{name:'Add configured service to project',exact:true}).isDisabled(),true);
      assert.ok((await page.locator('body').textContent()).includes('Account mismatch'));
      await header.fill('');await header.press('Tab');await refill();assert.equal(await button.isDisabled(),false);
      await page.getByRole('button',{name:'Add configured service to project',exact:true}).click();
      const projectEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Download service project',exact:true}).click();
      const projectDownload=await projectEvent,projectDirectory=path.join(work,'project-checks');await mkdir(projectDirectory,{recursive:true});const projectFile=path.join(projectDirectory,'owner-project.zip');await projectDownload.saveAs(projectFile);
      const projectZip=openZip(new Uint8Array(await readFile(projectFile))),project=JSON.parse(await projectZip.text('service-project.json'));
      assert.equal(project.services.at(-1).account,values.account,'Multi-service project lost the code owner');
      assert.equal(project.services.at(-1).placementReference,'');
    }
    if(resource==='aws_service_account_region')await page.locator('[data-input=account]').fill('210987654321');
    else if (resource === 'aws_service_guardduty' && values.mode === 'existing') await page.locator('[data-input=detector]').fill('b'.repeat(32));
    else if (resource === 'aws_service_guardduty') await page.locator('[data-input=frequency]').selectOption('ONE_HOUR');
    else if (resource === 'aws_service_inspector' || resource === 'aws_service_securityhub') await page.locator('[data-input=account]').fill('210987654321');
    else if ('function_name' in values && resource==='aws_service_lambda') await page.locator('[data-input=function_name]').fill('changed-application');
    else if(resource==='aws_service_rds')await page.locator('[data-input=identifier]').fill('changed-database');
    else if(resource==='aws_service_vpc')await page.locator('[data-input=name_prefix]').fill('changed-network');
    else if(resource==='aws_service_route53')await page.locator('[data-input='+(['public','private'].includes(values.mode)?'zone_name':'owner')+']').fill('changed.example');
    else if ('bucket_name' in values && resource==='aws_service_s3') await page.locator('[data-input=bucket_name]').fill('changed-application');
    else if ('table_name' in values) await page.locator('[data-input=table_name]').fill('changed-application');
    else if ('repository_name' in values) await page.locator('[data-input=repository_name]').fill('changed/application');
    else if ('secret_name' in values) await page.locator('[data-input=secret_name]').fill('changed/credential');
    else if ('alias' in values) await page.locator('[data-input=alias]').fill('changed/key');
    else if(resource==='aws_service_appinsights_ec2') await page.locator('[data-input=group]').fill('changed-application');
    else if(resource==='aws_service_computeoptimizer_ec2') await page.locator('[data-input=instance]').fill('i-0123456789abcdef1');
    else if(resource==='aws_service_ec2_quota') await page.locator('[data-input=desired]').fill('257');
    else if(resource==='aws_service_ec2') await page.locator('[data-input=instance_name]').fill('changed-cpu-server');
    else if(identityOnlyBlueprints.has(resource)) await page.locator('[data-input=account]').fill('210987654321');
    else await page.locator('[data-input=' + ('domain' in values ? 'domain' : 'name') + ']').fill('domain' in values ? 'api.example.com' : 'changed-application');
    assert.equal(await button.isDisabled(), true, resource + ' retained a stale export');
    packages.push(file);
    console.log(resource + ' passed setup, download and invalidation.');
  }
  if(featureOnly){
    let checked=0;
    for(const[id,guidance]of Object.entries(SERVICE_ENTRY_GUIDANCE.aws).filter(([,g])=>g.setups?.length))for(const location of ['us-east-1','us-gov-west-1','cn-north-1']){
      const routes=setupRoutesForRegion(guidance.setups,location);
      for(const[index,route]of routes.entries()){
        await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+location);
        await page.getByLabel('Service',{exact:true}).selectOption(id);
        assert.equal(await page.getByLabel('Service resource',{exact:true}).count(),0,id+' invented an independent resource');
        const choice=page.getByLabel('Workflow',{exact:true}),open=page.getByRole('button',{name:'Open selected setup',exact:true});
        assert.equal(await open.isDisabled(),true);assert.equal(await choice.locator('option').count(),routes.length+1);
        await choice.selectOption(String(index));assert.equal(await open.isDisabled(),false);await open.click();
        assert.equal(await page.getByLabel('Service',{exact:true}).inputValue(),route.service);
        assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),route.blueprint);
        assert.equal(await page.getByLabel('Region / site',{exact:true}).first().inputValue(),location);
        await page.locator('[data-input]').first().waitFor({state:'attached'});
        assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'An unconfigured feature setup must not reuse a stale export');
        checked++;
      }
    }
    await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-east-1');
    await page.getByLabel('Service',{exact:true}).selectOption('aws-fargate');await page.getByLabel('Workflow',{exact:true}).selectOption('2');
    await page.getByLabel('Region / site',{exact:true}).first().selectOption('us-gov-west-1');
    assert.equal(await page.getByLabel('Workflow',{exact:true}).inputValue(),'');assert.equal(await page.getByLabel('Workflow',{exact:true}).locator('option').count(),3);
    assert.equal(await page.getByRole('button',{name:'Open selected setup',exact:true}).isDisabled(),true,'Region change must clear an unsupported EKS selection');
    console.log(checked+' feature setup routes retain their intended resource and Region; unsupported EKS selection cleared on Region change.');
  }
  if(!exportsOnly&&!featureOnly){
  const runtimeRegion=await page.getByLabel('Region / site',{exact:true}).first().inputValue();
  const runtimeCatalog=addServicesFor('aws');
  for (const [service, runtime] of Object.entries(AWS_RUNTIME_APIS)) {
    await page.getByLabel('Service', { exact: true }).selectOption(service);
    assert.equal(await page.getByLabel('Service resource', { exact: true }).count(), 0, service);
    assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true, service);
    assert.ok((await page.locator('body').textContent()).includes(runtime.message), service);
    if (AWS_SERVICE_AVAILABILITY[service]) assert.ok((await page.locator('body').textContent()).includes(AWS_SERVICE_AVAILABILITY[service].message),service+' lost its own availability notice');
    await page.getByRole('button', { name: /^Open .+ setup$/ }).click();
    assert.equal(await page.getByLabel('Service', { exact: true }).inputValue(), runtime.setupService);
    assert.equal(await page.getByLabel('Region / site', { exact: true }).first().inputValue(), runtimeRegion);
    assert.ok(await page.getByLabel('Service resource', { exact: true }).count(), runtime.setupService);
    if('setupBlueprint' in runtime){
      assert.equal(await page.getByLabel('Build with',{exact:true}).inputValue(),runtime.setupEngine,service);
      assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),runtime.setupBlueprint,service+' opened an unrelated setup resource');
    }
    const relatedSetup=runtimeCatalog.find(row=>row.id===runtime.setupService);
    const resourceTypes='setupBlueprint' in runtime ? runtime.setupEngine==='cloudformation' ? [runtime.setupBlueprint.slice(4)] : relatedSetup?.terraform.find(build=>build.id===runtime.setupBlueprint)?.emits??[] : [];
    const setupAvailability=resourceTypes.map(type=>awsAvailabilityForResource(type)).find(Boolean)??AWS_SERVICE_AVAILABILITY[runtime.setupService];
    if (setupAvailability?.status === 'existing-customers-only') {
      await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
      assert.ok((await page.locator('body').textContent()).includes(setupAvailability.message),service+' lost setup feature-specific eligibility guidance');
      assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(), 'false');
    } else if (AWS_SERVICE_AVAILABILITY[service]?.status==='existing-customers-only') {
      assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,service+' must not apply its runtime restriction to an unrelated active prerequisite');
    }
  }
  console.log('All runtime APIs navigate to separate setup without creating duplicate infrastructure forms.');
  for(const [id,guidance]of Object.entries(SERVICE_ENTRY_GUIDANCE.aws)){
    await page.getByLabel('Service',{exact:true}).selectOption(id);
    assert.equal(await page.getByLabel('Service resource',{exact:true}).count(),0,id);
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,id);
    assert.ok((await page.locator('body').textContent()).includes(guidance.message),id);
    assert.equal(await page.getByRole('link',{name:'Provider guidance',exact:true}).getAttribute('href'),guidance.reference,id);
    assert.ok(!(await page.locator('body').textContent()).includes('No build definition is loaded for this service.'),id);
  }
  console.log('Reviewed tool/access/region/reference entries show the proper next step without fake deployment forms.');
  for(const [id,canonical] of [['inspector2','amazon-inspector'],['schemas','eventbridge-schemas'],['timestream-influxdb','timestream-for-influxdb'],['amazon-gamelift-servers','amazon-gamelift'],['aws-cloudhsm-v2','aws-cloudhsm'],['amazon-bedrock-service','amazon-bedrock'],['agent-registry-control','aws-agent-registry']]){
    await page.getByLabel('Service',{exact:true}).selectOption(canonical);
    const expected=await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value));
    await page.getByLabel('Service',{exact:true}).selectOption(id);
    assert.deepEqual(await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value)),expected,id+' lost canonical setup options');
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,id+' reused a stale export');
  }
  console.log('SDK control-plane names reuse actual service setup options without merging distinct SBOM/runtime services.');
  await page.getByLabel('Category',{exact:true}).selectOption('ai-ml');await page.getByLabel('Service',{exact:true}).selectOption('amazon-bedrock-service');assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),'aws_service_bedrock_inference');await page.getByLabel('Category',{exact:true}).selectOption('');
  for(const service of ['aws-cloudhsm','aws-cloudhsm-v2']){
    await page.getByLabel('Service',{exact:true}).selectOption(service);await page.getByLabel('Build with',{exact:true}).selectOption('terraform');await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_cloudhsm_v2_cluster');
    const hardware=page.locator('[data-input="r.hsm_type"]');await hardware.waitFor({state:'attached'});
    const setHardware=async value=>{
      await hardware.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
      const tag=await hardware.evaluate(node=>node.tagName);
      if(tag==='SELECT')await hardware.selectOption(value);else if(tag==='INPUT'||tag==='TEXTAREA')await hardware.fill(value);else{
        const select=hardware.locator('select'),known=await select.locator('option').evaluateAll((options,value)=>options.some(option=>option.value===value),value);await select.selectOption(known?value:'__custom__');if(!known)await hardware.locator('input').fill(value);
      }
    };
    await setHardware('hsm1.medium');await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,service+' must block retired HSM1 cluster creation');
    assert.ok((await page.locator('body').textContent()).includes('New hsm1.medium clusters have been unavailable since April2025'));
    await setHardware('hsm2m.medium');assert.equal(await hardware.count(),1,service+' retains the current hardware selector');assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Old-customer declaration cannot enable retired hardware or gate current CloudHSM');
    await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::CloudHSM::Cluster');
    const nativeHardware=page.locator('[data-input=HsmType]');await nativeHardware.waitFor({state:'attached'});
    await nativeHardware.fill('hsm1.medium');await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,service+' native form must also block HSM1');
    await nativeHardware.fill('hsm2m.medium');assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Native HSM2 is not restricted by HSM1 retirement');
  }
  console.log('CloudHSMv2 shares current Terraform resources; retired HSM1 hardware cannot be enabled with an eligibility declaration.');
  await page.getByLabel('Service',{exact:true}).selectOption('inspector2');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  const inspectorV2=await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value));
  assert.ok(inspectorV2.length>0&&inspectorV2.every(id=>id.startsWith('cfn:AWS::InspectorV2::')),'Inspector2 must not expose Classic assessment resources');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service',{exact:true}).selectOption('taxonomy:chatbot');
  const chatBuilds=await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value));
  assert.ok(chatBuilds.includes('res_aws_chatbot_slack_channel_configuration')&&chatBuilds.includes('res_aws_chatbot_teams_channel_configuration'),'Chatbot rename lost existing Slack/Teams definitions');
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
  await page.getByLabel('Service',{exact:true}).selectOption('taxonomy:qdeveloper');
  const broaderQ=page.getByLabel('Service resource',{exact:true});
  if(await broaderQ.count())assert.ok(!/chatbot/i.test(await broaderQ.inputValue()),'Broader Q Developer must not silently default to chat-only setup');
  await page.getByLabel('Region / site',{exact:true}).first().selectOption('');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-sagemaker-feature-store-runtime');
  await page.getByRole('button',{name:/^Open .+ setup$/}).click();
  assert.ok((await page.locator('body').textContent()).includes('Select a region for this service placement.'));
  await page.getByLabel('Region / site',{exact:true}).first().selectOption(runtimeRegion);
  assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),'res_aws_sagemaker_feature_group','Deferred region selection lost runtime setup intent');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-sagemaker-ai');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_sagemaker_device_fleet');
  assert.equal(await page.locator('[data-input=name]').count(),0,'Retired Edge Manager feature must not ask stale resource fields');
  assert.ok((await page.locator('body').textContent()).includes('Edge Manager ended April26,2024'));
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
  for (const [service, availability] of Object.entries(AWS_SERVICE_AVAILABILITY).filter(([, value]) => value.status === 'retired' || value.newDeploymentsBlocked)) {
    await page.getByLabel('Service', { exact: true }).selectOption(service);
    assert.ok((await page.locator('body').textContent()).includes(availability.message), service);
    assert.equal(await page.getByLabel('Service resource', { exact: true }).count(), 0, service);
    assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true, service);
  }
  for(const [service,engine,resource] of [
    ['aws-cloudtrail','terraform','res_aws_cloudtrail_event_data_store'],
    ['aws-cloudtrail','cloudformation','cfn:AWS::CloudTrail::EventDataStore'],
    ['aws-cloudtrail','cloudformation','cfn:AWS::CloudTrail::Channel'],
    ['aws-cloudtrail','cloudformation','cfn:AWS::CloudTrail::Dashboard'],
    ['aws-cloudtrail','cloudformation','cfn:AWS::CloudTrail::ResourcePolicy'],
    ['amazon-timestream-write','terraform','res_aws_timestreamwrite_database'],
    ['amazon-timestream','cloudformation','cfn:AWS::Timestream::Database'],
  ]){
    await page.getByLabel('Service',{exact:true}).selectOption(service);
    await page.getByLabel('Build with',{exact:true}).selectOption(engine);
    await page.getByLabel('Service resource',{exact:true}).selectOption(resource);
    assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false',resource);
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,resource);
  }
  await page.getByLabel('Service',{exact:true}).selectOption('aws-cloudtrail');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('aws_service_cloudtrail');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Active trail must not inherit Lake restriction');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-timestream');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::Timestream::InfluxDBInstance');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'InfluxDB must not inherit LiveAnalytics restriction');
  console.log('Feature eligibility covers Terraform/CloudFormation without restricting CloudTrail trails or InfluxDB.');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-managed-blockchain');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  for(const type of ['Accessor','Member','Node']){
    await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::ManagedBlockchain::'+type);
    const eligibility=page.locator('[data-input=service_existing_customer]');await eligibility.waitFor();assert.equal(await eligibility.count(),1,'AMB native eligibility must appear once');assert.equal(await eligibility.inputValue(),'false');
    assert.ok((await page.locator('body').textContent()).includes('October29,2026'));assert.ok((await page.locator('body').textContent()).includes('September29,2027'));
    await page.locator('[data-control=generate]').click();assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
    assert.ok((await page.locator('body').textContent()).includes('Verify that this AWS account already has access'));
  }
  console.log('Managed Blockchain Access native resources require existing-account eligibility before the documented shutdown; Query remains a separate workflow.');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-interactive-video-service-realtime');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  assert.deepEqual((await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value))).filter(value=>value.startsWith('cfn:')).sort(),['cfn:AWS::IVS::IngestConfiguration','cfn:AWS::IVS::PublicKey','cfn:AWS::IVS::Stage','cfn:AWS::IVS::StorageConfiguration']);
  for(const type of ['Stage','StorageConfiguration','IngestConfiguration','PublicKey']){
    await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::IVS::'+type);
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Switching stage resources must invalidate old exports');
  }
  console.log('IVS Real-Time routes to stage resources without low-latency channel duplication.');
  for(const service of ['amazon-application-recovery-controller-arc','aws-route-53-application-recovery-controller']){
    await page.getByLabel('Service',{exact:true}).selectOption(service);
    await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
    for(const resource of ['res_aws_route53recoverycontrolconfig_cluster','res_aws_arcregionswitch_plan','res_aws_arczonalshift_zonal_autoshift_configuration','res_aws_route53recoveryreadiness_readiness_check']){
      await page.getByLabel('Service resource',{exact:true}).selectOption(resource);
      await page.getByText('Loading every argument this resource takes…',{exact:true}).waitFor({state:'hidden'});
      if(resource.includes('recoveryreadiness'))await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
      const count=await page.locator('[data-input=service_existing_customer]').count();
      assert.equal(count,resource.includes('recoveryreadiness')?1:0,service+' '+resource);
      assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
    }
    await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
    await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::Route53RecoveryReadiness::ReadinessCheck');
    assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false');
    await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::ARCRegionSwitch::Plan');
    assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0);
    for(const type of ['Cluster','ControlPanel','RoutingControl','SafetyRule']){
      await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::Route53RecoveryControl::'+type);
      assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0);
      assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
    }
  }
  console.log('ARC capability dropdowns keep readiness gates away from active routing, zonal and Region switch resources.');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-codeguru');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_codegurureviewer_repository_association');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'CodeGuru umbrella must not create NEW Reviewer associations');
  await page.getByLabel('Service resource',{exact:true}).selectOption('aws_service_profiler_staged');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Profiler must remain independent of Reviewer closure');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::CodeGuruReviewer::RepositoryAssociation');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::CodeGuruProfiler::ProfilingGroup');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0);
  console.log('CodeGuru umbrella blocks new Reviewer associations across both engines while preserving Profiler.');
  for(const [service,resource,field,restricted,active]of [
    ['aws-directory-service','res_aws_directory_service_directory','r.type','SimpleAD','MicrosoftAD'],
    ['aws-glue','res_aws_glue_job','r.command.name','glueray','glueetl'],
  ]){
    await page.getByLabel('Service',{exact:true}).selectOption(service);
    await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
    await page.getByLabel('Service resource',{exact:true}).selectOption(resource);
    const input=page.locator('[data-input="'+field+'"]');
    await input.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
    await input.fill(restricted);
    assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),true,resource);
    await input.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
    await input.fill(active);
    assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),false,resource);
  }
  console.log('SimpleAD/Ray eligibility appears only for the selected restricted variant.');
  await page.getByLabel('Service',{exact:true}).selectOption('aws-glue');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::Glue::Job');
  const command=page.locator('[data-input=Command]');
  await command.fill('{"Name":"glueray","ScriptLocation":"s3://approved-artifacts/pilot.py"}');
  assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),true,'CloudFormation Ray eligibility');
  await command.fill('{"Name":"glueetl","ScriptLocation":"s3://approved-artifacts/pilot.py"}');
  assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),false,'CloudFormation Spark must not inherit Ray restriction');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-simple-notification-service');
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::SNS::Topic');
  const contentPolicy=page.locator('[data-input=DataProtectionPolicy]');
  assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),false,'Ordinary SNS topic');
  await contentPolicy.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
  await contentPolicy.fill('{"Statement":[]}');
  assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),true,'SNS data protection policy');
  await contentPolicy.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
  await contentPolicy.fill('');
  assert.equal(await page.locator('[data-input=service_existing_customer]').isVisible(),false,'Cleared optional SNS policy');
  for(const id of ['s3-glacier','amazon-glacier']){
    await page.getByLabel('Service',{exact:true}).selectOption(id);
    await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
    await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_glacier_vault');
    await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
    const name=page.locator('[data-input="r.name"]');await name.waitFor({state:'attached'});
    await name.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});await name.fill('existing-vault-owner-reviewed');
    assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false',id);
    await page.locator('[data-control=generate]').click();
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,id+' must not permit new-customer vault setup');
    await page.locator('[data-input=service_existing_customer]').selectOption('true');await page.locator('[data-control=generate]').click();
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),false,id+' preserves existing-customer raw vault setup');
    await page.locator('[data-input=service_existing_customer]').selectOption('false');
    assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,id+' invalidates stale existing-customer export');
  }
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-simple-storage-service');
  await page.getByLabel('Service resource',{exact:true}).selectOption('aws_service_s3');
  await page.locator('[data-input=bucket_name]').waitFor({state:'attached'});
  await page.locator('[data-input=transition_class]').evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
  await page.locator('[data-input=transition_class]').selectOption('DEEP_ARCHIVE');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Active S3 Deep Archive must not inherit original vault restriction');
  console.log('Original Glacier vaults require existing eligibility while active S3 archival storage stays separate.');
  await page.getByLabel('Service', { exact: true }).selectOption('aws-cloud9');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource', { exact: true }).selectOption('res_aws_cloud9_environment_ec2');
  for (const [id, value] of Object.entries({ 'r.name': 'existing-cloud9', 'r.image_id': 'amazonlinux-2023-x86_64', 'r.instance_type': 't3.small' })) {
    const field = page.locator('[data-input="' + id + '"]');
    await field.evaluate(node => { for (let parent = node.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'DETAILS') parent.open = true; });
    await field.fill(value);
  }
  const eligibility = page.locator('[data-input=service_existing_customer]');
  assert.equal(await eligibility.inputValue(), 'false');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true);
  assert.ok((await page.locator('body').textContent()).includes('Verify that this AWS account already has access'));
  await eligibility.selectOption('true');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), false, (await page.locator('body').textContent()).slice(-12000));
  await eligibility.selectOption('false');
  assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true);
  await page.getByLabel('Build with', { exact: true }).selectOption('cloudformation');
  await page.getByLabel('Service resource', { exact: true }).selectOption('cfn:AWS::Cloud9::EnvironmentEC2');
  for (const [id, value] of Object.entries({ ImageId: 'amazonlinux-2023-x86_64', InstanceType: 't3.small', Name: 'existing-cloud9' })) {
    const field = page.locator('[data-input="' + id + '"]');
    await field.evaluate(node => { for (let parent = node.parentElement; parent; parent = parent.parentElement) if (parent.tagName === 'DETAILS') parent.open = true; });
    await field.fill(value);
  }
  const cloudFormationEligibility = page.locator('[data-input=service_existing_customer]');
  assert.equal(await cloudFormationEligibility.inputValue(), 'false');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), true);
  await cloudFormationEligibility.selectOption('true');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.getByRole('button', { name: 'Export deployment package', exact: true }).isDisabled(), false);
  console.log('Existing-customer eligibility blocks generation and invalidates stale exports without duplicate controls.');
  for(const [service,resource] of [['amazon-chime-sdk-identity','AppInstance'],['amazon-chime-sdk-messaging','Channel'],['amazon-chime-sdk-media-pipelines','MediaInsightsPipelineConfiguration'],['amazon-chime-sdk-voice','VoiceConnector'],['amazon-chime-sdk','AppInstance']]){
    await page.getByLabel('Service',{exact:true}).selectOption(service);
    await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
    await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:AWS::Chime::'+resource);
    await page.locator('[data-input="'+(resource==='Channel'?'AppInstanceArn':resource==='MediaInsightsPipelineConfiguration'?'MediaInsightsPipelineConfigurationName':'Name')+'"]').waitFor({state:'attached'});
    assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,service+' must not inherit retired application or restricted PSTN Audio gates');
  }
  console.log('Retired Chime application is separate from active SDK identity, messaging, media and voice resource selectors.');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-chime-sdk-voice');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_chimesdkvoice_sip_media_application');
  await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false','PSTN Audio requires established access or approved exception');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_chimesdkvoice_voice_profile_domain');
  await page.locator('[data-input="r.name"]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Voice profiles remain available independently');
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-sagemaker-ai');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_sagemaker_flow_definition');
  await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false','A2I requires prior feature access');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_sagemaker_feature_group');
  await page.locator('[data-input="r.feature_group_name"]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Feature Store stays available');
  // Standalone generators must enforce the same lifecycle rules as Add Service.
  for (const [route, resource, reason] of [
    ['terraform', 'res_aws_lex_bot', 'ended support'],
    ['terraform', 'res_aws_codegurureviewer_repository_association', 'association'],
    ['terraform', 'res_aws_kinesis_analytics_application', 'january27,2026'],
    ['ansible', 'mod_community_aws_waf_condition', 'waf'],
  ]) {
    await page.goto('http://archtoolkit.test/app/' + route + '.html', {waitUntil:'networkidle'});
    const selects=page.locator('select:not([data-control])');
    await selects.nth(0).selectOption('aws');
    await selects.nth(1).selectOption(resource);
    await page.getByPlaceholder('Used in comments, tags and the filename').fill('lifecycle-check');
    assert.equal(await page.locator('[data-input="r.name"]').count(),0,resource+' removes obsolete inputs');
    assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,resource+' cannot bypass unavailable creation');
    await page.locator('[data-control=generate]').click();
    assert.ok((await page.locator('body').innerText()).toLowerCase().includes(reason),resource+' explains lifecycle restriction');
    assert.equal(await page.locator('pre.code-block').count(),0,resource+' emits no deployment code');
  }
  await page.goto('http://archtoolkit.test/app/terraform.html',{waitUntil:'networkidle'});
  const standaloneSelects=page.locator('select:not([data-control])');
  await standaloneSelects.nth(0).selectOption('aws');
  await standaloneSelects.nth(1).selectOption('res_aws_cloud9_environment_ec2');
  assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false','Standalone Cloud9 requires explicit existing access');
  await standaloneSelects.nth(1).selectOption('res_aws_glacier_vault');
  await page.locator('[data-input=service_existing_customer]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false','Standalone original Glacier vault requires prior service access');
  await standaloneSelects.nth(1).selectOption('res_aws_wafv2_web_acl');
  await page.locator('[data-input]').first().waitFor({state:'attached'});
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'WAFv2 remains available');
  assert.ok(await page.locator('[data-input]').count()>0,'Supported WAFv2 retains its configuration form');
  await standaloneSelects.nth(1).selectOption('res_aws_kinesisanalyticsv2_application');
  const analyticsRuntime=page.locator('[data-input="r.runtime_environment"]');
  await analyticsRuntime.waitFor({state:'attached'});
  await analyticsRuntime.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
  if(await analyticsRuntime.evaluate(node=>node.tagName==='SELECT'))await analyticsRuntime.selectOption('SQL-1_0');
  else if(await analyticsRuntime.evaluate(node=>node.tagName==='INPUT'))await analyticsRuntime.fill('SQL-1_0');
  else if(await analyticsRuntime.locator('select').count()){
    const select=analyticsRuntime.locator('select');
    const known=await select.locator('option').evaluateAll(options=>options.some(option=>option.value==='SQL-1_0'));
    await select.selectOption(known?'SQL-1_0':'__custom__');
    if(!known)await analyticsRuntime.locator('input').fill('SQL-1_0');
  }else await analyticsRuntime.locator('input').fill('SQL-1_0');
  await page.getByPlaceholder('Used in comments, tags and the filename').fill('sql-retirement');
  await page.locator('[data-control=generate]').click();
  assert.equal(await page.locator('pre.code-block').count(),0,'Retired SQL cannot emit V2 deployment code');
  assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,'Existing-customer flag cannot enable retired SQL');
  assert.ok((await page.locator('body').innerText()).includes('SQL-1_0 is unavailable'));
  console.log('Standalone Terraform and Ansible enforce lifecycle restrictions and retain supported sibling forms.');
  }else if(exportsOnly)console.log('Selected export checks only; unrelated routing/lifecycle suites were not run.');
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
console.log('Saved ' + packages.length + ' packages to ' + work);
if (process.argv.includes('--validate')) {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'tools/validate-service-packages.mjs'), ...(process.env.TERRAFORM_PATH ? ['--terraform', process.env.TERRAFORM_PATH] : []), ...packages], { stdio: 'inherit', timeout: 30 * 60 * 1000 });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
