import type{Plan}from'./types.ts';
/** Callers still run the existing reviewed-boundary/export policy before emitting files. */
export const isGovGreenfieldInfrastructure=(plan:Pick<Plan,'awsMigrationBoundary'>)=>plan.awsMigrationBoundary?.workflow==='GREENFIELD_LINUX_VM';
export const GOV_GREENFIELD_INFRASTRUCTURE_GUIDE=`# GovCloud new Linux service: infrastructure deployment scope

This export provisions infrastructure from the exact owner-approved existing Linux x86_64 AMI and declared GovCloud account/region. The manifest retains every planned target and explicitly records no discovered source. A deploy item is an infrastructure target, not an MGN migration or an installed wave execution runner.

## Order of operations

1. Review the current Constraints declaration, AMI ID/owner/region/architecture, image provenance and existing baseline/access prerequisites. Owner declarations and provider/data-source checks do not independently establish ATO, cryptographic validation, entitlement or guest readiness.
2. Prepare the approved remote-state backend if included, then plan/review/apply the Foundation root at terraform/aws. Preserve the reviewed GovCloud account/region/FIPS provider and backend binding and approved credentials; do not substitute a commercial region.
3. Inspect the generated application root and its README. In a combined project this is apps/aws/prod; import the exact landing_zone output from the Foundation as instructed there, initialize, plan and obtain approval before applying. Standalone exports need the separately generated Foundation/landing-zone inputs. No Terraform or cloud call runs during export.
4. Validate the actual AMI and provisioned resources with the image/platform owners. Guest users, SSH keys, sudo policy, host keys, client cryptographic modules, networking access and installed agents must already satisfy approved image/controller procedures or be established through a separately reviewed guest-configuration process. This export creates no ansible user, SSH key, SSH trust-on-first-use policy, guest bootstrap or baseline configuration. No generic Ansible site.yml is emitted for this infrastructure-only scope. Application deployment and guest validation are separate owner procedures.
5. Review application/data acceptance, monitoring, backup and recovery independently before production use. For rollback preserve approved state/records and a reviewed Terraform change plan for only the newly created resources; inspect dependencies, retained data and shared Foundation resources before any deletion. There is no automatic source restart, reverse replication, data rollback or decommission of an existing source.

## Intentionally absent execution

No migration pending.sh, wave prepare/replicate/freeze/cutover/rollback commands, source adapter or generic guest Ansible is generated. Missing guest automation is stated explicitly, not treated as completed application deployment. Manifest/wave allocation is planning evidence only. The included Foundation/application Terraform is the deployment code for this finite profile; broader migration and guest workflows remain separate.
`;
