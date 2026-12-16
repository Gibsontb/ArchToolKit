import type{Plan}from'./types.ts';
import{commercialDefaultWebAppParts}from'./aws-default-webapp.ts';
import{infrastructureGuide}from'./new-service-infrastructure.ts';
export const DEFAULT_WEB_APP_GUIDE_FILE='AWS-NEW-WEB-APPLICATION.md';
export function defaultWebAppGuide(plan:Plan):string{const parts=commercialDefaultWebAppParts(plan);if(!parts)throw Error('Unsupported default web application profile.');return DEFAULT_WEB_APP_PROCEDURE+'\n'+infrastructureGuide(parts.databasePlan);}
export const DEFAULT_WEB_APP_PROCEDURE=`# New AWS web application: owner artifact, RDS and managed cache

This is the existing web-app composition: Elastic Beanstalk .NET8 on AL2023, managed RDS and the existing default single-shard Valkey8.0 cache. There is no invented application, sample ZIP, source VM, source freeze, pending migration runner, guest Ansible or image build. Export does not deploy, authenticate, create SQL users/schemas or configure an application to use a database/cache.

## Prepare the actual owner application

Prepare and review a published .NET8 Elastic Beanstalk-compatible source bundle independently. Include the intended application and its dependencies; do not depend on unprovided public NuGet/yum downloads from the private application subnets. Keep credentials and secret values out of the archive. Verify the bundle's checksum through the owner process, upload to an existing same-account/same-region S3 bucket using SSE-S3, and retain an immutable object key. Do not overwrite a key already registered as an application version. This finite profile does not guess KMS decrypt grants for SSE-KMS artifacts.

Every application environment declares REQUIRED variables with NO defaults for source bundle bucket/key, application version label, issued ACM certificate ARN and owned application FQDN. Use the exact names in that root's variables.tf through protected CI/environment inputs. The cache also retains its sensitive AUTH-token variable without a default. No placeholder can silently become a sample application. Terraform creates an actual aws_elastic_beanstalk_application_version from the owner object and binds environment.version_label to that resource in the same graph. The bundle itself is not created or included in this project. Version processing checks platform configuration, not the correctness of the owner's application.

Before applying, verify current regional .NET8/AL2023 platform availability, owner source-bundle readability, bucket region/ownership and AES256 server-side encryption using approved read-only AWS operations such as s3api get-bucket-location and head-object with --expected-bucket-owner. Verify actual release content and its immutable key; a readable S3 object is not proof that application code works. The deployment principal needs the documented application-version S3 read permission. The generated dedicated EC2 profile has AWSElasticBeanstalkWebTier plus GetObject scoped only to the supplied artifact object. It does not grant application access to arbitrary buckets, RDS secrets, cache credentials or KMS keys. Review those separate least-privilege application integrations with the owner.

## Foundation and private bootstrap

Apply the selected shared Foundation first, then pass its exact landing_zone output to each selected application environment. Production/nonproduction use distinct new Foundation VPCs in this finite profile so that private-DNS endpoints have one owner. Existing-VPC endpoint adoption or multiple environment states creating the same private-DNS endpoints are withheld for review.

For public ingress, select two actual public-purpose subnets in different AZs for Beanstalk's ALB; the original private web-tier subnets do not become public merely because their purpose is Web. Application and DB subnets stay private in at least two AZs. Internal ingress uses the actual private web subnets. No parallel VPC or competing route-table association is created by the application stack.

The application stack creates its service-specific private interface endpoints for Elastic Beanstalk, Beanstalk health, CloudFormation and SQS, with private DNS and HTTPS access from the actual Foundation application security group. It reuses Foundation's S3 gateway and CloudWatch Logs endpoints. There is no imaginary NAT gateway. Confirm DNS, service availability, endpoint policies and the artifact's complete runtime network dependencies before apply. The owner bundle must not assume arbitrary internet egress.

AWS requires regional EBS encryption by default to encrypt Beanstalk instance volumes. The code reads that setting and withholds environment creation when disabled; it does not change the account setting. Review any customer KMS-key/service-linked-role grants independently before enabling or using that regional default.

## HTTPS, WAF and application integration

Supply an existing issued ACM certificate in the actual deployment account/region covering the owned FQDN. Review certificate validity/SANs, ownership and DNS independently. The code checks the ARN's actual account/region, enables HTTPS443 through Beanstalk option settings and disables its default HTTP80 listener. It does not create a second Terraform owner for Beanstalk's listeners. Configure approved DNS to the environment's actual ALB endpoint; use the owned FQDN for clients, not the AWS hostname with an unrelated custom certificate. A saved Plan FQDN, when present, constrains the required runtime FQDN value.

The selected TLS boundary is ALB termination: the ALB-to-application process uses private HTTP. This is not end-to-end trusted TLS, CMVP/FIPS or authorization evidence. Passthrough/end-to-end declarations are withheld rather than downgraded. A requested WAF is associated with the actual Beanstalk-owned ALB using the generated managed rule groups; no separate sample load balancer is invented. Tune and test rules for the real application before production acceptance.

The actual generated cache specification is recorded separately from the generic Redis planning placeholder/recommendation: engine/version, node type, replica count, MultiAZ and shard count. Recorded owner cache engine/capacity/HA/licensing overrides that cannot be honored are held. Default cache topology is not a promise that nonproduction cost scales linearly with a load percentage or that an SLO is met. Supply the protected AUTH token, use TLS with server identity verification in application clients, and review snapshot retention/recovery. No password is embedded in application settings.

Use a separately approved least-privilege application DB identity and secret integration. The managed RDS master credential is for approved administration; this export does not invent application users, grants, connection strings, schemas or seed data. Configure the owner application using actual per-environment endpoint/secret references, verify RDS and Valkey TLS, run owner functional/health tests and rehearse backup/restore into separate approved recovery targets. Check every environment's generated deployment manifest; these are service resources, not cloned source VMs.

## Changes and recovery

Review Foundation and application plans separately. Protected CI ordering puts Foundation before applications but does not supply missing owner artifacts, secrets or approvals. Keep prior immutable application versions and recovery evidence for an approved rollback; do not delete RDS data, shared state, keys or artifact objects merely to roll back a web release. Inspect deletion protection, final snapshots, cache snapshots, WAF effects and dependencies before destructive changes.

Local Terraform/schema and UI evidence is not live AWS deployment, application/SQL/cache acceptance, valid DNS/certificate ownership, successful private bootstrap, disaster recovery, licensing, crypto or agency authorization. The tool preserves this operational boundary.

Primary references:
- https://docs.aws.amazon.com/elasticbeanstalk/latest/api/API_CreateApplicationVersion.html
- https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/applications-sourcebundle.html
- https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/iam-instanceprofile.html
- https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/command-options-general.html
- https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/vpc-vpce.html
- https://docs.aws.amazon.com/elasticbeanstalk/latest/dg/security-data-protection-encryption.html
`;
