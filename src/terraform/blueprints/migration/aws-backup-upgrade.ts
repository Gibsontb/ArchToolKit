export const AWS_BACKUP_UPGRADE_FILE='AWS-BACKUP-UPGRADE.md';export const AWS_BACKUP_UPGRADE_GUIDE=String.raw`# AWS Backup tier policy correction and existing-state review

Each configured tier now has its own aws_backup_plan.<tier> with exactly one rule. aws_backup_selection.<tier> points only to that plan. Resources=["*"] is filtered with Conditions.StringEquals on aws:ResourceTag/atk_backup=<tier> (AND). Legacy ListOfTags/selection_tag is not used: combining its OR selection with Resources=* could include all opted-in resources. Never interpret a tag match alone as proof of successful backups, service opt-in, IAM/KMS authorization or recoverability.

The old aws_backup_plan.tiers combined every tier's rule in one plan, and all assignments used that plan. A silver assignment therefore did not mean only the silver rule applied. Existing recovery points may have schedules/retention from that old plan; this correction is not retroactive proof of their protection or retention.

## New deployments

Review the actual partition/account/region, each tier's schedule/retention and optional DR copy, resource tags/opt-in and required AWS Backup service permissions. The existing shared primary/DR vaults, Vault Lock and service role remain the generated owners. IAM managed-policy ARNs use the actual provider partition. Vault Lock applies to the shared vault, not just one tier: verify every configured retention fits its enforced bounds, and review the permanence/grace period. The existing configured vault-lock settings are preserved by this correction; no lock removal or retention change is performed automatically.

Apply only an independently reviewed saved Terraform plan. Inspect each actual assignment's Conditions, resource scope, plan ID and its single matching rule after deployment. Confirm actual backup jobs and restore into an isolated destination before accepting RPO/RTO, availability or recovery claims.

## Existing exports/states: stop before applying

If an existing root/state contains aws_backup_plan.tiers, do not run an unattended apply of this generated update. The resource addresses now identify per-tier plans (for normal tiers aws_backup_plan.gold, .silver and .bronze). Selection addresses remain the normal aws_backup_selection.gold/.silver/.bronze names, but plan_id and filter structure change. HashiCorp AWS6.74 marks selection plan_id/conditions/selection_tag as ForceNew, so assignments are replaced. Plan name is also ForceNew. Removing the old address or changing a moved plan's name can propose deletion/replacement of the old plan; preserving a shared vault does not make that safe automatically.

There is no automatic moved block, import, state removal, plan deletion or recovery-point deletion in this package. A single old multi-rule plan cannot be split safely by an assumed state move. Obtain backup-owner review of current actual plan/selection IDs, rules, active jobs, recovery points, retention/legal holds and Vault Lock before choosing a controlled migration. Take and protect the current state backup; inspect terraform state list/show read-only in the protected root. Review the saved proposed diff and an owner-defined sequence to establish correct new assignments, verify jobs and avoid a protection gap before retiring any legacy assignment/plan. Do not delete recovery points or alter retention to make a plan apply. Existing vault lock may make some operations permanently unavailable. Service behavior and state addresses must be checked against the actual state/provider version.

## Outputs and consumers

plan_ids is the authoritative map of every tier to its own plan ID. Deprecated plan_id is the sole plan ID only when exactly one tier is configured; it is null for zero/multiple tiers and Terraform may omit null outputs from state/CLI output. It never aliases an arbitrary tier for a multi-tier configuration. Update external consumers to read the exact tier in plan_ids. No repository code consumer of the old aggregate backup plan_id was found; external integrations still require owner review.

## Primary references

https://docs.aws.amazon.com/aws-backup/latest/devguide/assigning-resources-json.html
https://docs.aws.amazon.com/aws-backup/latest/APIReference/API_BackupSelection.html
https://docs.aws.amazon.com/aws-backup/latest/devguide/plan-options-and-configuration.html
https://raw.githubusercontent.com/hashicorp/terraform-provider-aws/v6.74.0/internal/service/backup/selection.go
https://raw.githubusercontent.com/hashicorp/terraform-provider-aws/v6.74.0/internal/service/backup/plan.go
`;
