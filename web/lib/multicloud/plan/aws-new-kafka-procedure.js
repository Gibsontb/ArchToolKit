export const NEW_KAFKA_GUIDE_FILE='AWS-NEW-KAFKA.md';const KAFKA_SCOPE='# New private Standard MSK infrastructure\n\nApply the shared Foundation, then the selected environment application roots. Exactly three private app subnets in three actual Availability Zones provide three Standard brokers. This finite profile excludes us-west-1, which requires two AZs. Default Kafka3.9.x, kafka.m7g.large and1000GiB per broker are planning baselines, not verified regional availability/capacity. Explicit supported3.8.x declarations are retained.\n\nSupply required kafka_client_ipv4_cidr with reviewed private RFC1918 client addresses. No public ingress, SCRAM secrets or client credentials are emitted. Owner IAM clients need least-privilege kafka-cluster permissions, IAM client authentication libraries, trusted TLS and independently verified DNS/routes. Brokers use TLS9098 and Foundation KMS encryption.\n\nTopic names/partitions are owner planning declarations: no topics, MirrorMaker, users, applications or producer/consumer payloads are installed or executed. No throughput, message delivery, availability/RPO/RTO or recovery acceptance is implied. Create and test topics/clients separately after infrastructure readiness. Review Terraform changes/destruction and retained data independently.\n';
export const NEW_KAFKA_GUIDE=KAFKA_SCOPE+String.raw` 
## Deployment steps

1. Match each environment to its exact Terraform directory and cluster resource in the deployment-scope manifest. Verify regional version/class availability, quotas, three supported app AZs and per-broker storage. The generated subnet data checks verify actual VPC/region/AZ placement. The dedicated security group permits broker coordination within its own membership and IAM/TLS9098 from the required owner client CIDR; routing, DNS and client egress remain owner network tasks.
2. Initialize the protected backend using the package README/CI. Review and apply Foundation first. Supply its actual landing_zone output and the required kafka_client_ipv4_cidr to the matching application root through the approved owner variable mechanism. Do not borrow another environment's outputs or invent a client CIDR.
3. Review a saved application Terraform plan, including security rules, KMS encryption, log destinations, storage and replacement/deletion effects. Apply that reviewed plan through the existing deployment process. The toolkit does not execute it. Protect state, plan files and operational metadata within the approved data boundary.
4. After apply, obtain the exact cluster ARN from the deployed resource or console, matching the manifest. Use the read-only discovery template below with an existing reviewed CLI profile. ACTIVE and returned endpoints establish neither client access nor message delivery.
5. Assign the real application an owner-reviewed IAM principal with narrowly scoped kafka-cluster permissions for this cluster and its intended topics/consumer groups. IAM clients use IAM authorization; ordinary Kafka ACLs do not grant an IAM identity access. No application principal or credentials are created by this export.
6. Install the supported IAM client library for the actual language/runtime through its normal dependency process. Configure SASL_SSL with AWS_MSK_IAM for an approved Java client, or the documented SASL_OAUTHBEARER signer integration for other languages. Keep hostname and certificate validation enabled. Use workload roles/default credential chains; never embed access keys.
7. Inspect existing topics, then create the owner's reviewed definitions through the approved Kafka administration process. Review partitions, replication, minISR, retention/compaction and consumer-group ownership first. Component topic declarations create no topics. Do not purge data or replace existing definitions as a default setup step.
8. From the real private client host and application identity, verify DNS, TCP9098, TLS trust, IAM authentication and scoped authorization. Run the owner's representative produce/consume test with approved test data. Record acknowledgements, offsets, retry/idempotency behavior and actual results; no payload or successful message is fabricated by this package.
9. Verify broker logs, monitoring, storage growth, partition distribution and maintenance. Test broker/AZ failure handling and the owner's replay/recovery process before accepting availability/RPO/RTO. Multi-AZ placement is not tested regional DR. On failure, retain evidence/state and stop onboarding; cluster deletion, state removal, topic purge or source retirement is not automatic rollback.

## Read-only owner discovery template

Run this only after the actual infrastructure exists and the owner has supplied the intended CLI profile, region and cluster ARN. This template runs no mutation and is not executed by the toolkit.

~~~powershell
$AwsProfile = Read-Host 'Existing reviewed AWS CLI profile'
$AwsRegion = Read-Host 'Actual deployed AWS region'
$ClusterArn = Read-Host 'Actual deployed MSK cluster ARN'
$IdentityText = aws sts get-caller-identity --profile "$AwsProfile" --region "$AwsRegion" --output json
if ($LASTEXITCODE -ne 0) { throw 'Caller identity lookup failed.' }
$Identity = $IdentityText | ConvertFrom-Json
$ArnParts = $ClusterArn.Split(':')
if ($ArnParts.Count -lt 6 -or $ArnParts[0] -ne 'arn' -or $ArnParts[1] -ne 'aws' -or $ArnParts[2] -ne 'kafka' -or $ArnParts[3] -ne $AwsRegion -or $ArnParts[4] -ne $Identity.Account -or -not $ArnParts[5].StartsWith('cluster/')) {
    throw 'Cluster ARN does not match the selected commercial account and region.'
}
$ClusterText = aws kafka describe-cluster-v2 --cluster-arn "$ClusterArn" --profile "$AwsProfile" --region "$AwsRegion" --output json
if ($LASTEXITCODE -ne 0) { throw 'Cluster description failed.' }
$Cluster = $ClusterText | ConvertFrom-Json
if ($Cluster.ClusterInfo.State -ne 'ACTIVE') { throw 'Cluster is not ACTIVE; review its actual status.' }
$Bootstrap = aws kafka get-bootstrap-brokers --cluster-arn "$ClusterArn" --profile "$AwsProfile" --region "$AwsRegion" --query BootstrapBrokerStringSaslIam --output text
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($Bootstrap) -or $Bootstrap -eq 'None') { throw 'No IAM bootstrap endpoints returned.' }
$Bootstrap
~~~

## Java IAM client configuration

With the approved current AWS IAM authentication library already on the client's classpath, use its documented configuration. Configure the approved trust store when required; retain TLS verification. This is configuration, not an installed or executed client.

~~~properties
security.protocol=SASL_SSL
sasl.mechanism=AWS_MSK_IAM
sasl.jaas.config=software.amazon.msk.auth.iam.IAMLoginModule required;
sasl.client.callback.handler.class=software.amazon.msk.auth.iam.IAMClientCallbackHandler
~~~

Cryptographic module validation, product/APL approval and an ATO require independent evidence; this deployment configuration does not establish them.

References:
- https://docs.aws.amazon.com/cli/latest/reference/kafka/describe-cluster-v2.html
- https://docs.aws.amazon.com/cli/latest/reference/kafka/get-bootstrap-brokers.html
- https://docs.aws.amazon.com/msk/latest/developerguide/iam-access-control.html
- https://docs.aws.amazon.com/msk/latest/developerguide/configure-clients-for-iam-access-control.html
`;
