import{awsDependencyNameInputs}from'./aws-dependency-name-inputs.js';
import{openSearchRawInputs,openSearchRawFindings,openSearchRawProcedure}from'../cloud/aws-opensearch-raw-expert.js';
import{cognitoRawInputs,cognitoRawFindings,cognitoRawProcedure}from'../cloud/aws-cognito-raw-expert.js';
import{kinesisRawInputs,kinesisRawFindings,kinesisExpertProcedure}from'../cloud/aws-kinesis-expert.js';
import{eventbridgeRawInputs,eventbridgeRawFindings,eventbridgeProcedure}from'../cloud/aws-eventbridge-expert.js';
import{efsRawInputs,efsRawFindings,efsExpertProcedure}from'../cloud/aws-efs-expert.js';
import{privateCaRawInputs,privateCaRawFindings,privateCaRawProcedure}from'../cloud/aws-privateca-raw-expert.js';
import{sqsRawInputs,sqsRawFindings,sqsProcedure}from'../cloud/aws-sqs-expert.js';
import{acmRawInputs,acmRawFindings}from'./aws-acm-expert-contracts.js';
import{codeStarRawInputs,codeStarRawFindings,codeStarProcedure}from'../cloud/aws-codestar-expert.js';
import{ebsRawInputs,ebsRawFindings,ebsRawProcedure}from'./aws-ebs-expert-contracts.js';
import{detectiveRawInputs,detectiveExpertFindings,detectiveExpertProcedure}from'../cloud/aws-detective-expert.js';
import{auroraRawInputs,auroraRawFindings,auroraRawProcedure}from'./aws-aurora-expert-contracts.js';
import{infraFieldInputs,infraFieldFindings}from'./aws-infra-field-corrections.js';
/** Resource-specific corrections around the provider-derived expert forms. */
                                                                           
import{appflowRawInputs,appflowRawFindings,appflowProcedure}from'../cloud/aws-appflow-expert.js';
import{cloudhsmRawFindings,cloudhsmProcedure}from'../cloud/aws-cloudhsm-expert.js';
import{pipesRegionRawInputs,pipesRegionRawFindings,pipesRegionProcedure}from'../cloud/aws-pipes-region-switch-expert.js';
import { error,              } from '../core/findings.js';
import {monitoringRawInputs,monitoringRawFindings,monitoringRawProcedure} from './aws-monitoring-raw-contracts.js';
import {dlmRawInputs,dlmRawFindings,dlmRawProcedure} from './aws-dlm-expert.js';
import {coreExpertInputs,coreExpertFindings,coreExpertProcedure} from './aws-core-expert-contracts.js';
import{governanceArchiveInputs,governanceArchiveFindings,governanceArchiveProcedure}from'./aws-governance-archive-contracts.js';
import {databaseWorkflowInputs,databaseWorkflowFindings,databaseWorkflowProcedure} from './aws-database-workflow-contracts.js';
import{infraRetentionInputs,infraRetentionFindings,infraRetentionProcedure}from'./aws-infra-retention-contracts.js';

export const FIREHOSE_DESTINATIONS = ['extended_s3', 'redshift', 'elasticsearch', 'splunk', 'http_endpoint', 'opensearch', 'opensearchserverless', 'snowflake', 'iceberg']         ;
export const FIREHOSE_BACKUP_MODES                                              = {
  extended_s3: ['Disabled', 'Enabled'], redshift: ['Disabled', 'Enabled'],
  elasticsearch: ['FailedDocumentsOnly', 'AllDocuments'], opensearch: ['FailedDocumentsOnly', 'AllDocuments'], opensearchserverless: ['FailedDocumentsOnly', 'AllDocuments'],
  splunk: ['FailedEventsOnly', 'AllEvents'], http_endpoint: ['FailedDataOnly', 'AllData'], iceberg: ['FailedDataOnly', 'AllData'], snowflake: ['FailedDataOnly', 'AllData'],
};
const KVS_TYPES=new Set(['aws_cloudfrontkeyvaluestore_key','aws_cloudfrontkeyvaluestore_keys_exclusive']);
const TYPES = new Set(['aws_kinesis_firehose_delivery_stream', 'aws_fsx_windows_file_system','aws_codeguruprofiler_profiling_group',...KVS_TYPES]);
const DROPDOWN_TYPES=new Set(['aws_cognito_user_pool','aws_cloudfront_cache_policy','aws_bedrockagent_agent_action_group','aws_appsync_source_api_association','aws_dx_bgp_peer','aws_scheduler_schedule','aws_networkmonitor_probe','aws_pipes_pipe','aws_account_primary_contact']);
export function rawAwsInputs(type        , inputs                  )                   {
  inputs=awsDependencyNameInputs(type,inputs);
  inputs=inputs.map(input=>((type==='aws_secretsmanager_secret_rotation'&&input.id==='r.rotation_rules.schedule_expression')||(type==='aws_cloudwatch_event_rule'&&input.id==='r.schedule_expression'))?{...input,control:'text'         ,preserveControl:true,options:undefined,hint:'Actual cron(...) or rate(...) API schedule string, or a Terraform variable reference; sibling argument names are not schedule values.'}:input);
  inputs=openSearchRawInputs(type,inputs);
  inputs=cognitoRawInputs(type,inputs);
  inputs=kinesisRawInputs(type,inputs);
  inputs=privateCaRawInputs(type,inputs);
  inputs=efsRawInputs(type,inputs);
  inputs=acmRawInputs(type,inputs);
  inputs=auroraRawInputs(type,inputs);
  inputs=sqsRawInputs(type,inputs);
  inputs=eventbridgeRawInputs(type,inputs);
  inputs=codeStarRawInputs(type,inputs);
  inputs=detectiveRawInputs(type,inputs);
  inputs=ebsRawInputs(type,inputs);
  inputs=appflowRawInputs(type,inputs);
  inputs=infraFieldInputs(type,inputs);
  inputs=infraRetentionInputs(type,inputs);
  inputs=governanceArchiveInputs(type,inputs);
  inputs=databaseWorkflowInputs(type,inputs);
  inputs=pipesRegionRawInputs(type,inputs);
  inputs=coreExpertInputs(type,inputs);
  inputs=dlmRawInputs(type,inputs);
  inputs=monitoringRawInputs(type,inputs);
  if (!TYPES.has(type)&&!DROPDOWN_TYPES.has(type)) return inputs;
  const corrected                 =inputs.map((input)                => {
    if(type==='aws_account_primary_contact'&&input.id==='r.state_or_region'){const{options:_options,...rest}=input;return{...rest,control:'text',preserveControl:true,hint:'Postal state, province or administrative region of the contact address; this is not an AWS cloud Region.'};}
    if(type==='aws_networkmonitor_probe'&&input.id==='r.destination'){
      const {options:_options,...rest}=input;return{...rest,control:'text',placeholder:'10.20.30.40',hint:'Actual destination IPv4 or IPv6 address, not the literal words IPV4/IPV6. Confirm endpoint owner, routing and permission for active probes.'};
    }
    if(type==='aws_scheduler_schedule'&&input.id==='r.target.ecs_parameters.placement_strategy.type')return{...input,options:['random','spread','binpack'].map(value=>({value,label:value}))};
    if(type==='aws_pipes_pipe'&&input.id==='r.source_parameters.kinesis_stream_parameters.starting_position')return{...input,options:['TRIM_HORIZON','LATEST','AT_TIMESTAMP'].map(value=>({value,label:value})),hint:'Kinesis only: AT_TIMESTAMP requires starting_position_timestamp. Existing records can replay; confirm retention, checkpoint and duplicate-processing requirements.'};
    const choices=type==='aws_cognito_user_pool'&&input.id==='r.mfa_configuration'?['OFF','ON','OPTIONAL']:
      type==='aws_cloudfront_cache_policy'&&input.id==='r.parameters_in_cache_key_and_forwarded_to_origin.headers_config.header_behavior'?['none','whitelist']:
      type==='aws_bedrockagent_agent_action_group'&&input.id==='r.action_group_executor.custom_control'?['RETURN_CONTROL']:undefined;
    if(choices)return{...input,options:choices.map(value=>({value,label:value}))};
    if((type==='aws_appsync_source_api_association'&&['r.source_api_arn','r.merged_api_arn','r.source_api_id','r.merged_api_id'].includes(input.id))||(type==='aws_dx_bgp_peer'&&input.id==='r.bgp_asn_long')){
      const {options:_options,...rest}=input;return{...rest,control:'text'};
    }
    if(type==='aws_codeguruprofiler_profiling_group'&&input.id==='r.compute_platform')return {...input,control:'combo'         ,options:['Default','AWSLambda'].map(value=>({value,label:value})),blankLabel:'Default (provider default)'};
    const backup = /^r\.([a-z_]+)_configuration\.s3_backup_mode$/.exec(input.id);
    if (type === 'aws_kinesis_firehose_delivery_stream' && backup && FIREHOSE_BACKUP_MODES[backup[1] ]) return { ...input, options: FIREHOSE_BACKUP_MODES[backup[1] ] .map(value => ({ value, label: value })) };
    if (type === 'aws_kinesis_firehose_delivery_stream' && input.id === 'r.destination') return { ...input, control: 'combo', options: FIREHOSE_DESTINATIONS.map(value => ({ value, label: value })) };
    if (type === 'aws_fsx_windows_file_system' && input.id === 'r.storage_type') return { ...input, options: ['SSD', 'HDD'].map(value => ({ value, label: value })) };
    if (type === 'aws_kinesis_firehose_delivery_stream' && input.id === 'r.splunk_configuration.hec_token') return { ...input, placeholder: 'var.firehose_hec_token', hint: 'Secret: supply only a var. reference; never paste a token.' };
    return input;
  });
  if(KVS_TYPES.has(type)){
    corrected.push({id:'raw_nonsecret_approved',label:'Global non-secret key/value export and receiving boundary reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed non-secret global values'}],hint:'Values enter exported Terraform and state. No secrets, credentials or classified payloads.'});
    if(type==='aws_cloudfrontkeyvaluestore_keys_exclusive')corrected.push({id:'raw_exclusive_approved',label:'Authoritative complete key set and deletion of all omitted keys reviewed',control:'select',default:'false',options:[{value:'false',label:'Not reviewed'},{value:'true',label:'Reviewed exclusive ownership and omitted-key deletion'}],hint:'With no pairs, this resource removes every existing key. Never combine with separate key writers.'});
  }
  return corrected;
}

export function rawAwsFindings(type        , values                 , inputs                           )            {
  const openSearch=openSearchRawFindings(type,values);if(openSearch.length)return openSearch;
  const cognito=cognitoRawFindings(type,values);if(cognito.length)return cognito;
  const kinesis=kinesisRawFindings(type,values);if(kinesis.length)return kinesis;
  if (!type.startsWith('aws_')) return [];
  const pca=privateCaRawFindings(type,values);if(pca.length)return pca;
  const efs=efsRawFindings(type,values);if(efs.length)return efs;
  const acm=acmRawFindings(type,values);if(acm.length)return acm;
  const appflow=appflowRawFindings(type,values);if(appflow.length)return appflow;
  const hsmFindings=cloudhsmRawFindings(type,values);if(hsmFindings.length)return hsmFindings;
  const detective=detectiveExpertFindings(type,values);if(detective.length)return detective;
  const aurora=auroraRawFindings(type,values);if(aurora.length)return aurora;
  const findings            = [...sqsRawFindings(type,values),...eventbridgeRawFindings(type,values),...codeStarRawFindings(type,values),...ebsRawFindings(type,values),...infraFieldFindings(type,values),...monitoringRawFindings(type,values),...dlmRawFindings(type,values),...coreExpertFindings(type,values),...pipesRegionRawFindings(type,values),...databaseWorkflowFindings(type,values),...governanceArchiveFindings(type,values),...infraRetentionFindings(type,values)];
  const value = (path        ) => String(values[`r.${path}`] ?? '').trim();
  const enabled = (path        ) => values[`b.${path}`] === true || values[`b.${path}`] === 'true';
  const fail = (path        , message        ) => findings.push(error('terraform.raw.contract', message, { path: `r.${path}` }));
  for (const input of inputs) {
    if (!input.id.startsWith('r.') || !(/sensitive:/.test(input.hint ?? '') || input.id === 'r.splunk_configuration.hec_token')) continue;
    const raw = String(values[input.id] ?? '').trim();
    if (raw && !/^var\.[A-Za-z_][\w-]*$/.test(raw)) fail(input.id.slice(2), 'Secret fields require a var. reference. Literal secrets are not exported.');
  }
  if (!TYPES.has(type)) return findings;
  if (type === 'aws_kinesis_firehose_delivery_stream') {
    const destination = value('destination');
    if (destination && !destination.startsWith('var.') && !FIREHOSE_DESTINATIONS.includes(destination                                        )) fail('destination', 'Choose a supported destination; deprecated s3 is replaced by extended_s3.');
    if (destination && FIREHOSE_DESTINATIONS.includes(destination                                        ) && !enabled(`${destination}_configuration`)) fail('destination', 'Enable the configuration block matching the selected destination.');
    for (const other of FIREHOSE_DESTINATIONS) if (enabled(`${other}_configuration`) && destination !== other && !destination.startsWith('var.')) fail('destination', 'Only the selected destination configuration may be enabled.');
    if (enabled('kinesis_source_configuration') && enabled('msk_source_configuration')) fail('destination', 'Choose one source: direct ingestion, Kinesis, or MSK.');
  } else if(type==='aws_fsx_windows_file_system') {
    const storage = value('storage_type');
    if (storage && !storage.startsWith('var.') && !['SSD', 'HDD'].includes(storage)) fail('storage_type', 'Storage type must be SSD or HDD; deployment types belong in Deployment type.');
    if (value('active_directory_id') && enabled('self_managed_active_directory')) fail('active_directory_id', 'AWS managed and self-managed AD cannot both be selected.');
    const base = 'self_managed_active_directory.';
    const secret = value(base + 'domain_join_service_account_secret');
    const password = value(base + 'password'), writeOnly = value(base + 'password_wo');
    if (secret && (password || writeOnly || value(base + 'username'))) fail(base + 'domain_join_service_account_secret', 'Secrets Manager credentials conflict with username/password credentials.');
    if (password && writeOnly) fail(base + 'password', 'Choose a state-sensitive password or write-only password, not both.');
    if (writeOnly && !value(base + 'password_wo_version')) fail(base + 'password_wo_version', 'A write-only password requires an explicit rotation version.');
    if (storage === 'HDD' && enabled('disk_iops_configuration')) fail('storage_type', 'Disk IOPS configuration applies to SSD only.');
  }else if(type==='aws_codeguruprofiler_profiling_group'){
    const platform=value('compute_platform'),name=value('name');
    if(platform&&!reference(platform)&&!['Default','AWSLambda'].includes(platform))fail('compute_platform','Select Default or AWSLambda, or supply a reviewed Terraform reference.');
    if(name&&!reference(name)&&!/^[A-Za-z0-9_-]{1,255}$/.test(name))fail('name','Use 1–255 letters, digits, underscores or hyphens.');
  }else if(KVS_TYPES.has(type)){
    if(values.raw_nonsecret_approved!==true&&values.raw_nonsecret_approved!=='true')fail('value','Review global non-secret values and the receiving boundary before exporting payloads.');
    if(type==='aws_cloudfrontkeyvaluestore_keys_exclusive'&&values.raw_exclusive_approved!==true&&values.raw_exclusive_approved!=='true')fail('resource_key_value_pair','Review authoritative ownership and deletion of every omitted key, including all keys when the set is empty.');
    const arn=value('key_value_store_arn');
    if(arn&&!reference(arn)&&!/^arn:aws:cloudfront::\d{12}:key-value-store\/[a-zA-Z0-9-]+$/.test(arn))fail('key_value_store_arn','Use the exact commercial global store ARN or a reviewed Terraform reference.');
    for(const [path,limit]of (type==='aws_cloudfrontkeyvaluestore_key'?[['key',512],['value',1024]]:[['resource_key_value_pair.key',512],['resource_key_value_pair.value',1024]])                                      ){
      const raw=String(values['r.'+path]??'');
      if(raw&&!reference(raw)&&new TextEncoder().encode(raw).length>limit)fail(path,'Value exceeds the documented UTF-8 byte limit ('+limit+').');
    }
    const batch=value('max_batch_size');if(batch&&!reference(batch)&&(!/^\d+$/.test(batch)||Number(batch)<1||Number(batch)>50))fail('max_batch_size','Use a whole batch size from 1–50 or a reviewed reference.');
  }
  return findings;
}

export function rawAwsProcedure(type        )                     {
  const openSearch=openSearchRawProcedure(type);if(openSearch)return openSearch;
  const cognito=cognitoRawProcedure(type);if(cognito)return cognito;
  const kinesis=kinesisExpertProcedure(type);if(kinesis)return kinesis;
  const pca=privateCaRawProcedure(type);if(pca)return pca;
  const efs=efsExpertProcedure(type);if(efs)return efs;
  const aurora=auroraRawProcedure(type);if(aurora)return aurora;
  const sqs=sqsProcedure(type);if(sqs)return sqs;
  const eventbridge=eventbridgeProcedure(type);if(eventbridge)return eventbridge;
  const codestar=codeStarProcedure(type);if(codestar)return codestar;
  const detective=detectiveExpertProcedure(type);if(detective)return detective;
  const ebs=ebsRawProcedure(type);if(ebs)return ebs;
  const appflow=appflowProcedure(type);if(appflow)return appflow;
  const infra=infraRetentionProcedure(type);if(infra)return infra;
  const hsm=cloudhsmProcedure(type);if(hsm)return hsm;
  const governance=governanceArchiveProcedure(type);if(governance)return governance;
  const workflow=databaseWorkflowProcedure(type);if(workflow)return workflow;
  const pipesRegion=pipesRegionProcedure(type);if(pipesRegion)return pipesRegion;
  const core=coreExpertProcedure(type);if(core)return core;
  const dlm=dlmRawProcedure(type);if(dlm)return dlm;
  const monitoring=monitoringRawProcedure(type);if(monitoring)return monitoring;
  if (!TYPES.has(type)) return undefined;
  if(type==='aws_codeguruprofiler_profiling_group')return RAW_PROFILER_PROCEDURE;
  if(KVS_TYPES.has(type))return rawKvsProcedure(type==='aws_cloudfrontkeyvaluestore_keys_exclusive');
  return `# Expert Terraform resource export\n\nThis is one provider resource, not the guided service package. References and unfilled required fields need reviewed values. No infrastructure or data transfer has run.\n\n1. Confirm the target account, region, classification boundary and approved service offering. Review every reference and existing dependency with its owner.\n2. Supply variable values through approved secret handling. Never commit secret tfvars, saved plans or state; sensitive variables still enter state unless the provider field is write-only. Protect remote state and plan artifacts.\n3. Run terraform init, terraform validate, then a reviewed terraform plan in your approved environment. Resolve every diagnostic and inspect replacements, retention and IAM effects before a separately authorized apply.\n4. ${type === 'aws_kinesis_firehose_delivery_stream' ? 'Verify source and destination IAM trust/permissions, KMS grants, destination ownership, buffering, error/backup prefixes, monitoring and vendor authentication. Creating a Kinesis/MSK-sourced stream can begin consuming existing records; review that effect before apply. After approval, use a bounded non-sensitive canary and confirm destination delivery/error logs. This export supplies no producer, test sender, destination or permission provisioning.' : 'Verify subnet/AZ capacity, AD DNS/routing/service-account permissions, security groups, KMS and backup retention. Confirm storage capacity, throughput and SSD IOPS against the selected deployment and current regional limits; provider validation alone does not prove compatibility. Preserve a tested backup/restore and cutover/rollback procedure. This export does not migrate shares, configure clients or validate AD connectivity.'}\n5. Record operational ownership, cost approval and rollback before production. No claim of live service readiness follows from local syntax/schema validation.\n`;
}

const reference=(value       )=>/^(?:var|local|data|aws_[a-z0-9_]+)\./.test(value);
export const RAW_PROFILER_PROCEDURE=`# Expert CodeGuru Profiler resource\n\nThis resource form exports configuration, not an installed agent or validated application. Default and AWSLambda are distinct immutable platform choices; changing name/platform may replace a group. The explicit orchestration boolean controls cooperating agents; true can permit collection and charges after apply, while false is not an IAM/network denial. An omitted block uses service/provider defaults; do not assume disabled.\n\nVerify exact account/region, least-privilege agent permissions, effective resource/identity policies, supported language/runtime/agent and approved telemetry/stack/data boundary before a reviewed plan/apply. The Terraform form does not attach roles, install agents, grant resource policy permissions or configure anomaly notifications. Native AgentPermissions grants ConfigureAgent/PostAgentProfile to explicit principals and native notification channels have separate destination permissions. Preserve prior settings and independently test agent behavior, profile disclosure/retention, performance overhead and actual regional pricing. Group creation is not workload readiness.\n\nKeep classified data and secrets out of telemetry and exported names/tags; civilian/DoD/State architecture/APL, classification/transfer/retention, FIPS/CMVP and ATO decisions require owner evidence. Standard TLS or a region flag is not authorization. Export makes no AWS changes. Validate the provider/template, review a saved plan/change set, and separately authorize apply. Preserve evidence/backups and test a controlled recovery; deleting a group does not undo agent changes or application effects.\n\nhttps://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-codeguruprofiler-profilinggroup.html\n`;
function rawKvsProcedure(exclusive        )       {return `# Expert CloudFront KeyValueStore key management\n\nThis export manages existing global store content, not a new store, CloudFront Function or distribution. Values are replicated globally and written to Terraform configuration/state; only owner-reviewed non-secret content belongs here. Export/approval selections do not grant authorization. Verify actual store owner/ARN, approved global receiving boundary, workload/classification/APL/ATO/crypto requirements, retention and access before using credentials or applying. Commercial global ARN and ordinary provider region settings do not establish GovCloud/FIPS/residency approval.\n\n${exclusive?'This is an authoritative complete key set. Apply deletes every key omitted from the set; an empty set deletes ALL keys. Never combine this resource with standalone key resources or another writer for the same store. Review current contents, copy approved recoverable prior values within their allowed boundary, coordinate writers and inspect all proposed deletions before separately authorizing apply. Batch size1–50 is a request-size control, not a transaction across the entire store; partial failure may require reconciliation.':'This resource creates or replaces one key. Do not combine it with an exclusive-set manager for the same store. Review current key/value and preserve approved prior content before authorizing replacement/deletion.'}\n\nLiteral keys are bounded512 UTF-8 bytes and values1024 bytes; variables/arbitrary references require provider plan/value review. Review remaining store quota and current KVS storage/request/function/distribution rates. Data-plane writes use SigV4A; use an approved provider/SDK/temporary-credential path and verify current STS token compatibility. ETags provide conditional concurrency control, not end-to-end atomic deployment, business authorization or edge propagation acceptance.\n\nRun terraform init/validate and review the exact saved plan with protected state and least-privilege existing-store access. After separately authorized apply, verify returned store state, application behavior and global propagation without logging sensitive values. Changing an associated store can affect already published edge functions immediately; no function publication is performed by this export. Recovery restores approved prior values using a reviewed plan; deleting Terraform state is not content restoration. No key read/write/delete, user traffic or AWS call runs during export.\n\nhttps://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html\nhttps://docs.aws.amazon.com/cloudfront/latest/APIReference/API_kvs_UpdateKeys.html\n`;}
