export const NEW_ORACLE_GUIDE_FILE='AWS-NEW-ORACLE19C.md';
export const NEW_ORACLE_GUIDE=`# New private Oracle19c SE2 database

This finite workflow provisions non-CDB Oracle19c Standard Edition2 using the AWS license-included offering. It does not infer customer license entitlement, create application schemas/users, migrate data or prove application/recovery readiness. HA/CDB/EE/BYOL/Custom and other major versions remain separate visible choices requiring qualification.

1. Review each environment's Foundation, two private IPv4 DB AZs, KMS permissions and actual capacity. Apply Foundation first. The app uses its exact landing_zone output and an isolated Oracle security group, not the shared DB group.
2. In the actual account/region, use describe-db-engine-versions for oracle-se2 and describe-orderable-db-instance-options for the exact19c RU, license-included, gp3 and selected m7i/r7i class. Supply the required release-update variable; the abstract Plan19c choice is not a current RU claim. Confirm rds-ca-rsa2048-g1 compatibility with that engine release. No lookup was executed by this export.
3. Supply the required owner SID and1–5 existing approved same-VPC client security-group IDs through protected deployment inputs. No SID, RU or client identity has a fabricated default. Review client egress, routes, NACLs and DNS. The managed master secret is not an application user grant; only its ARN is exported.
4. Run init/validate/plan, inspect regional data lookups, encryption, private placement, license/class/storage, backups, deletion protection and SSL option. Apply only a reviewed saved plan. Wait for AVAILABLE and option-group in-sync. Do not replace or upgrade an existing database using this creation recipe.
5. Install the current trusted regional RDS RSA CA in the owner's Oracle wallet. Connect to the emitted address using TCPS2484 and the actual SID with hostname/server-DN verification. The SSL option adds a second listener: native1521 still exists but the dedicated attached group has no1521 ingress. Do not attach another group that reopens it; security-group permissions are additive. TLS1.2 and an ECDHE-RSA/GCM suite are configured; no FIPS/ATO claim follows.
6. Independently establish least-privilege application schema/user credentials using an approved process. Verify authorized TCPS, rejected unauthorized clients and blocked1521 access. No client/SQL/AD operation or secret-value read is included or run.
7. Review native automated backup retention, final snapshot naming, restore/PITR and isolated recovery tests including TLS options, managed secret and application reconnection. Single-AZ or backup retention does not prove requested RPO/RTO or live recovery. Shared Foundation backup resources remain separately owned.

https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.Oracle.Options.SSL.html
https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Oracle.Concepts.InstanceClasses.html
https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/oracle-multi-architecture.html
`;
