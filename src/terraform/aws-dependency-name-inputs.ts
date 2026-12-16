/** Exact reviewed dependency-name suggestions from the shipped AWS schema, not API value enums. */
import type{BlueprintInput}from'../kit/blueprint.ts';
export const AWS_FALSE_SIBLING_CHOICES:Readonly<Record<string,Readonly<Record<string,readonly string[]>>>>={
  "aws_appautoscaling_scheduled_action": {
    "r.scalable_target_action.max_capacity": [
      "max_capacity",
      "min_capacity"
    ],
    "r.scalable_target_action.min_capacity": [
      "min_capacity",
      "max_capacity"
    ]
  },
  "aws_bedrockagent_agent_action_group": {
    "r.action_group_executor.lambda": [
      "lambda",
      "custom_control"
    ]
  },
  "aws_bedrockagentcore_agent_runtime": {
    "r.authorizer_configuration.custom_jwt_authorizer.custom_claim.authorizing_claim_match_value.claim_match_value.match_value_string": [
      "match_value_string",
      "match_value_string_list"
    ]
  },
  "aws_bedrockagentcore_gateway": {
    "r.authorizer_configuration.custom_jwt_authorizer.custom_claim.authorizing_claim_match_value.claim_match_value.match_value_string": [
      "match_value_string",
      "match_value_string_list"
    ]
  },
  "aws_bedrockagentcore_harness": {
    "r.authorizer_configuration.custom_jwt_authorizer.custom_claim.authorizing_claim_match_value.claim_match_value.match_value_string": [
      "match_value_string",
      "match_value_string_list"
    ]
  },
  "aws_bedrockagentcore_registry": {
    "r.authorizer_configuration.custom_jwt_authorizer.custom_claim.authorizing_claim_match_value.claim_match_value.match_value_string": [
      "match_value_string",
      "match_value_string_list"
    ]
  },
  "aws_cloudwatch_log_resource_policy": {
    "r.policy_name": [
      "policy_name",
      "resource_arn"
    ],
    "r.resource_arn": [
      "policy_name",
      "resource_arn"
    ]
  },
  "aws_dx_hosted_private_virtual_interface": {
    "r.bgp_asn_long": [
      "bgp_asn",
      "bgp_asn_long"
    ]
  },
  "aws_dx_hosted_public_virtual_interface": {
    "r.bgp_asn_long": [
      "bgp_asn",
      "bgp_asn_long"
    ]
  },
  "aws_dx_hosted_transit_virtual_interface": {
    "r.bgp_asn_long": [
      "bgp_asn",
      "bgp_asn_long"
    ]
  },
  "aws_dx_private_virtual_interface": {
    "r.bgp_asn_long": [
      "bgp_asn",
      "bgp_asn_long"
    ]
  },
  "aws_dx_transit_virtual_interface": {
    "r.bgp_asn_long": [
      "bgp_asn",
      "bgp_asn_long"
    ]
  },
  "aws_ec2_client_vpn_authorization_rule": {
    "r.access_group_id": [
      "access_group_id",
      "authorize_all_groups"
    ]
  },
  "aws_ec2_host": {
    "r.instance_family": [
      "instance_family",
      "instance_type"
    ],
    "r.instance_type": [
      "instance_family",
      "instance_type"
    ]
  },
  "aws_ecs_service": {
    "r.volume_configuration.managed_ebs_volume.snapshot_id": [
      "size_in_gb",
      "snapshot_id"
    ]
  },
  "aws_glue_catalog_table": {
    "r.storage_descriptor.schema_reference.schema_id.schema_arn": [
      "schema_arn",
      "schema_name"
    ],
    "r.storage_descriptor.schema_reference.schema_id.schema_name": [
      "schema_arn",
      "schema_name"
    ]
  },
  "aws_grafana_workspace_saml_configuration": {
    "r.idp_metadata_url": [
      "idp_metadata_url",
      "idp_metadata_xml"
    ],
    "r.idp_metadata_xml": [
      "idp_metadata_url",
      "idp_metadata_xml"
    ]
  },
  "aws_imagebuilder_component": {
    "r.data": [
      "data",
      "uri"
    ],
    "r.uri": [
      "data",
      "uri"
    ]
  },
  "aws_imagebuilder_workflow": {
    "r.data": [
      "data",
      "uri"
    ],
    "r.uri": [
      "data",
      "uri"
    ]
  },
  "aws_lambda_function": {
    "r.filename": [
      "filename",
      "image_uri",
      "s3_bucket"
    ],
    "r.image_uri": [
      "filename",
      "image_uri",
      "s3_bucket"
    ],
    "r.s3_bucket": [
      "filename",
      "image_uri",
      "s3_bucket"
    ]
  },
  "aws_lambda_layer_version": {
    "r.source_code_hash": [
      "filename",
      "s3_key"
    ]
  },
  "aws_msk_replicator": {
    "r.replication_info_list.source_kafka_cluster_arn": [
      "source_kafka_cluster_arn",
      "source_kafka_cluster_id"
    ],
    "r.replication_info_list.source_kafka_cluster_id": [
      "source_kafka_cluster_arn",
      "source_kafka_cluster_id"
    ],
    "r.replication_info_list.target_kafka_cluster_arn": [
      "target_kafka_cluster_arn",
      "target_kafka_cluster_id"
    ],
    "r.replication_info_list.target_kafka_cluster_id": [
      "target_kafka_cluster_arn",
      "target_kafka_cluster_id"
    ]
  },
  "aws_nat_gateway": {
    "r.availability_zone_address.availability_zone": [
      "availability_zone",
      "availability_zone_id"
    ],
    "r.availability_zone_address.availability_zone_id": [
      "availability_zone",
      "availability_zone_id"
    ]
  },
  "aws_odb_cloud_autonomous_vm_cluster": {
    "r.cloud_exadata_infrastructure_arn": [
      "cloud_exadata_infrastructure_id",
      "odb_network_id",
      "cloud_exadata_infrastructure_arn",
      "odb_network_arn"
    ],
    "r.cloud_exadata_infrastructure_id": [
      "cloud_exadata_infrastructure_id",
      "odb_network_id",
      "cloud_exadata_infrastructure_arn",
      "odb_network_arn"
    ],
    "r.odb_network_arn": [
      "cloud_exadata_infrastructure_id",
      "odb_network_id",
      "cloud_exadata_infrastructure_arn",
      "odb_network_arn"
    ],
    "r.odb_network_id": [
      "cloud_exadata_infrastructure_id",
      "odb_network_id",
      "cloud_exadata_infrastructure_arn",
      "odb_network_arn"
    ]
  },
  "aws_opensearch_domain": {
    "r.advanced_security_options.jwt_options.jwks_url": [
      "jwks_url",
      "public_key",
      "enabled"
    ],
    "r.advanced_security_options.jwt_options.public_key": [
      "jwks_url",
      "public_key",
      "enabled"
    ]
  },
  "aws_route53_record": {
    "r.geolocation_routing_policy.continent": [
      "continent",
      "country"
    ]
  },
  "aws_rum_app_monitor": {
    "r.domain": [
      "domain",
      "domain_list"
    ]
  },
  "aws_sagemaker_app": {
    "r.space_name": [
      "user_profile_name",
      "space_name"
    ],
    "r.user_profile_name": [
      "user_profile_name",
      "space_name"
    ]
  },
  "aws_sagemaker_training_job": {
    "r.algorithm_specification.algorithm_name": [
      "algorithm_name",
      "training_image"
    ],
    "r.algorithm_specification.training_image": [
      "algorithm_name",
      "training_image"
    ]
  },
  "aws_vpc_endpoint": {
    "r.resource_configuration_arn": [
      "resource_configuration_arn",
      "service_name",
      "service_network_arn"
    ],
    "r.service_name": [
      "resource_configuration_arn",
      "service_name",
      "service_network_arn"
    ],
    "r.service_network_arn": [
      "resource_configuration_arn",
      "service_name",
      "service_network_arn"
    ]
  },
  "aws_vpclattice_listener": {
    "r.service_arn": [
      "service_arn",
      "service_identifier"
    ],
    "r.service_identifier": [
      "service_arn",
      "service_identifier"
    ]
  }
};
/** Retain descriptions, relationships and normal type-driven UI enrichment; only these exact erroneous choices are removed. */
export function awsDependencyNameInputs(type:string,inputs:readonly BlueprintInput[]):BlueprintInput[]{const fields=AWS_FALSE_SIBLING_CHOICES[type];if(!fields)return [...inputs];return inputs.map(input=>{const expected=fields[input.id];if(!expected||!input.options||input.options.length!==expected.length||!input.options.every((o,i)=>o.value===expected[i]))return input;const{options:_falseChoices,...rest}=input;return{...rest,control:'text'};});}
