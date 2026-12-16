export const NEW_SQLSERVER_GUIDE_FILE='AWS-NEW-SQLSERVER-STANDARD.md';
export const NEW_SQLSERVER_GUIDE=`# New RDS SQL Server2022 Standard — license included

This finite workflow creates an empty private managed SQL Server2022 Standard instance in each selected environment. The SQL engine switch on an actually owned new database supplies Standard/2022/license-included once; later explicit edition/version/license/feature/DR declarations are retained for review. AWS also supports other editions, SQL Server2025 and BYOM offerings; those remain outside this initial qualified creation profile, not universally AWS-unsupported. No source migration, SQL session, user/schema/data, native Always On topology, AD integration or license entitlement is generated or verified.

Review the actual commercial account/region, instance class, SQL edition/license, per-environment gp3 capacity, backup retention and cost before any apply. The finite x86 m7i/r7i classes span xlarge–4xlarge. Computed two-vCPU large shapes are floored to xlarge; explicit incompatible class overrides are held. Nonproduction projections also respect that SQL floor. Review actual class metadata rather than interpreting the requested logical CPU or nonproduction percentage as guaranteed capacity or pricing.

Apply the protected backend and Foundation first, then every selected application root with its actual landing_zone output. Require its exact IPv4 Foundation network and DB subnets in at least two distinct AZs. No public database is created. Validate private client1433 connectivity, effective security groups/routes/DNS and owner access independently; no broad application ingress is inferred. Inspect existing state/ownership and the complete plan; no automatic resource adoption, state deletion or migration cutover is performed.

Allocated gp3 is bounded20–16384GiB. Autoscaling is capped16384 and is omitted near that cap when the required10% growth headroom cannot be provided. This is not a database capacity or growth guarantee. Review storage, transaction log/tempdb behavior, monitoring and explicit capacity changes separately.

RDS manages the master password in Secrets Manager under the selected KMS key. No password/default is exported. Protect state, plan and secret access; do not use the master identity for applications. Establish approved least-privilege SQL logins/database users, schema, permissions and protected application credentials through the owner's separate process. SQL Server IAM database authentication and an initial db_name are deliberately omitted.

The SQL parameter family is sqlserver-se-16.0, with rds.force_ssl=1; it is a static parameter and later changes require a reviewed reboot. Connect using the actual RDS endpoint, current AWS CA trust and a supported TLS client with certificate and hostname verification; never disable trust validation. Inspect effective runtime parameters after an authorized apply. The empty SQL16.00 option group does not configure native backup/restore, SSIS/SSRS, AD, TDE or migration features. KMS volume encryption is not proof of TDE or FIPS mode.

A requested sql-ag maps only to RDS-managed Multi-AZ standby in production; the existing nonproduction projection uses Single-AZ. This is not a hand-built AG/listener, read replica, DR, RPO/RTO or failover acceptance claim. Independently test private TLS/application authentication and an approved backup/PITR restore into a separate recovery target. Deletion protection and final snapshots require reviewed lifecycle decisions; no data-destructive command is executed by this export.

Primary sources:
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.Licensing.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.VersionSupport.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.InstanceClasses.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/SQLServer.Concepts.General.SSL.Using.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_SQLServerMultiAZ.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_Storage.html
`;
