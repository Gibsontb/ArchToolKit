export const NEW_EFS_GUIDE_FILE='AWS-NEW-EFS.md';export const NEW_EFS_GUIDE=String.raw`# New private Regional EFS application service

This provisions one encrypted Regional General Purpose/Elastic EFS filesystem per selected environment, an application access point enforcing the explicitly supplied nonzero UID/GID, one mount target per actual selected app Availability Zone, and dedicated private NFS2049 ingress. It does not provision fixed GiB capacity, AD, SMB shares, clients, operating-system users, applications or data. Any inherited capacity request is planning evidence only; Elastic storage/throughput is metered and no performance, cost or recovery objective is accepted.

## 1. Review the owner inputs and Foundation

Review the actual account, commercial region, exact Foundation VPC/network and app subnets. At least two private IPv4-capable subnets in distinct actual AZs are required, with one mount target per AZ, available addresses and working VPC DNS. Approve actual private client CIDRs, routes and client outbound TCP2049; a permitted CIDR does not identify or authorize an application. No public NFS rule or unrestricted mount-target egress is generated. Return traffic for accepted connections is stateful.

Supply all six no-default Terraform inputs shown in the environment root: private client CIDR set; existing same-account approved IAM client-role ARN set; access-point directory path; application nonzero UID; application nonzero GID; directory mode0700or0750. Supported identity integers are1through2147483647. Do not substitute example1000/corporate-domain values. Confirm these IDs match the intended application ownership model. Enforced access-point identity replaces client POSIX IDs and is unsuitable for a migration preserving varied source ownership. The root directory is created only on first mount when absent; existing directory permissions are not overwritten. Review path/mode and effective IAM/POSIX policies independently.

The resource policy allows the declared roles through the exact access point with TLS and mount-target access. Explicit deny statements with supported EFS condition keys reject non-TLS, other/no access points, non-mount-target access and ClientRootAccess. This is not a claim that the named roles are the only principals with access: effective IAM identity/resource policies, organizational controls and credentials still require owner review. No role, entitlement, trust relationship or client authentication is inferred or installed.

## 2. Review and apply infrastructure

Apply the shared Foundation before application roots. Use the project's ordered protected CI/manual Terraform handoff and actual landing_zone output. For each selected environment run init/validate and review a saved plan with the protected owner tfvars. Verify encryption under the exact Foundation KMS key, actual mount-target subnets/SG rules, filesystem/access-point policy and names/tags. Apply only the reviewed saved plan. Terraform prevent_destroy protects the filesystem and access point while their configuration remains present; removal of those blocks is not prevented by that setting.

Backup ownership stays with the Foundation-owned per-tier one-rule AWS Backup plan/selection using the resolved gold/silver/bronze atk_backup tag and Conditions.StringEquals aws:ResourceTag/atk_backup filter. No competing EFS automatic-backup plan is created. Confirm EFS regional backup availability, required service opt-in/permissions, the effective tag selection, actual jobs/retention and independently tested restore. A tag or retention value is not verified coverage, frequency/RPO or RTO.

## 3. Discover and inspect without changing data

Read the actual application-root outputs efs_filesystem_id, efs_access_point_id and efs_mount_target_ids. Using the expected account/region owner credentials, inspect sts get-caller-identity, efs describe-file-systems, describe-access-points, describe-mount-targets and describe-mount-target-security-groups. Supply the actual IDs, not an example. Wait for filesystem, mount targets and access point to be available. Confirm each mount target belongs to the intended VPC/AZ/SG, policy/TLS requirements and the actual directory/identity declarations. These discovery commands are an owner-run template, not executed by this tool.

## 4. Authorize and pilot an existing Linux client

Use an authorized existing Linux host in an approved client CIDR with private routing and DNS. Install a supported amazon-efs-utils package through the owner's approved package process. The intended role needs reviewed least-privilege ClientMount/ClientWrite rights for this filesystem/access point; do not grant ClientRootAccess. Review actual credentials, IAM policies and security-group outbound rules separately. The filesystem policy does not create the client's role, package, mount directory or credentials.

On that host choose an existing empty mount directory. Independently verify the actual filesystem/access-point/account/region and effective role before an explicit read-only pilot:

    sudo mount -t efs -o tls,iam,accesspoint=<actual-access-point-id>,ro <actual-filesystem-id>:/ <approved-existing-empty-mount-directory>

The angle-bracket fields are mandatory owner substitutions, not executable sample IDs. Verify the actual mount source/options, TLS/IAM authentication, application POSIX identity, root directory/mode and expected allowed/denied access without copying data. Do not assume an NFS mount without tls,iam and the exact access point satisfies this contract. EFS access points are not a complete isolation proof against other handles/access paths; review effective policies and POSIX permissions. Approve writes and an application smoke test separately after the read-only pilot; this package runs neither.

## 5. Recovery and change control

Retain the filesystem while fixing routing, IAM, POSIX or application problems. Unmount an approved client before changing mount configuration. Confirm completed backup jobs and an isolated restore into a separate filesystem, including ownership, permissions, application behavior and measured recovery time, before accepting recovery objectives. No source migration, DataSync, replication, backup/restore execution or data rollback is supplied. Review replacement/destruction and retained backups explicitly.

https://docs.aws.amazon.com/efs/latest/ug/network-access.html
https://docs.aws.amazon.com/efs/latest/ug/efs-access-points.html
https://docs.aws.amazon.com/efs/latest/ug/iam-access-control-nfs-efs.html
https://docs.aws.amazon.com/efs/latest/ug/enforce-root-directory-access-point.html
https://docs.aws.amazon.com/efs/latest/ug/enforce-identity-access-points.html
`;
