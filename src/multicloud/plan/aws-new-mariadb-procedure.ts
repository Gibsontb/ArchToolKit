export const NEW_MARIADB_GUIDE_FILE='AWS-NEW-MARIADB.md';
export const NEW_MARIADB_GUIDE=`# New private RDS MariaDB11.4 — GPL

This finite commercial workflow creates empty encrypted MariaDB11.4 instances, with RDS-managed master credentials in Secrets Manager. Review account, region, class, GPL terms, cost, retention and existing state before applying Foundation and the selected environment roots. It does not create application identities, schemas or data and does not verify licensing, live availability, performance or restore acceptance.

Require the actual Foundation IPv4 network and DB subnets in two distinct AZs. Review private TCP3306 routing and least-privilege client access separately. require_secure_transport=ON is generated: MariaDB11.4 otherwise defaults to OFF. Verify effective parameters and use current AWS CA trust with hostname verification; never disable certificate validation. IAM database authentication is omitted. Obtain approved application users and credentials through the owner's process, not the master identity.

Only an explicitly owned NEW MariaDB row interprets other-cluster as RDS-managed Multi-AZ standby. Production preserves that requested managed standby; the existing nonproduction policy uses Single-AZ. none remains Single-AZ. This does not configure Galera, MySQL Group Replication, replicas, cross-region DR or prove failover/RPO/RTO. Other explicit topology declarations remain held for review.

Review actual environment class and storage metadata, not logical planning CPU or a nonproduction percentage as a price/capacity guarantee. Storage is bounded20–65536GiB; autoscaling is capped65536 and omitted when ten-percent headroom is unavailable. Protect state, plans and secret access. Review deletion protection/final snapshots and independently test a separate recovery target. No source migration, guest setup, image build, apply or database connection is executed by export.

Primary sources:
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MariaDB.Concepts.VersionMgmt.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/mariadb-ssl-connections.require-ssl.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_CreateDBInstance.Settings.html
- https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html
`;
