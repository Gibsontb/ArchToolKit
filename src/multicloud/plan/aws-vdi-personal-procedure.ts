export const VDI_PERSONAL_GUIDE_FILE='AWS-NEW-WORKSPACES-PERSONAL.md';
export const VDI_PERSONAL_GUIDE=`# Explicit WorkSpaces Personal infrastructure

This profile requires an explicit Personal selection and an exact nonempty list of existing directory user names. It creates one encrypted Personal WorkSpace per declared user in each selected environment. Planning seat counts are not user identities or actual desktops. No directory users, passwords, images, guest automation or Pools are generated.

Before planning, supply each environment's required existing Directory Service directory ID and WorkSpaces bundle ID variables. They have no defaults. Verify the directory, bundle, user existence, protocol/OS compatibility, supported actual Availability Zone IDs, regional service availability, license/BYOL eligibility, authentication and private AD/DNS/routing prerequisites independently. Directory/user/bundle references and Terraform state can contain organizational or personal metadata; protect them and do not publish state or saved plans.

This finite profile accepts MicrosoftAD or ADConnector metadata in the same actual Foundation VPC; reachable cross-VPC, Simple AD and other directory architectures need their own reviewed workflow. The regional metadata read does not independently establish owner authority. The profile registers a PERSONAL directory in exactly two selected Foundation app subnets. Their actual IDs, distinct AZs, VPC and current account are checked. Additional unused app AZs are allowed. These checks do not verify that WorkSpaces supports those AZs or that AD connectivity is working. No internet access, local-administrator privilege or user credentials are inferred.

Registration is stateful and exclusive. Inspect existing WorkSpaces registration first. If the same directory is already registered, reconcile its existing settings and explicitly import its aws_workspaces_directory resource into the correct state before planning; never create a second competing registration, unregister it, or change its subnets automatically. Different environment VPCs require separate suitable directories; do not reuse a single registration across incompatible roots. Review the complete plan and existing ownership before apply. No import or apply is performed by this export.

Owner bundle and compute choices must actually support the encrypted volume sizes and AUTO_STOP settings emitted by the existing builder. A change to a user/bundle/directory can replace a desktop and destroy user data. Establish backup/restore and user communications before any modification or termination; no state removal, desktop deletion or data transfer is performed by the toolkit.

Foundation must be applied first and its actual outputs supplied. Inspect every per-user resource and exact environment ownership. Generated infrastructure and required inputs are not proof of login, client access, data recovery, performance, cost, authority approval, FIPS or live acceptance. Default Pools remains a separate unavailable/unqualified path and is never silently changed to Personal.

Primary references:
- https://docs.aws.amazon.com/workspaces/latest/adminguide/managing-wsp-personal.html
- https://docs.aws.amazon.com/workspaces/latest/adminguide/register-deregister-directory.html
- https://docs.aws.amazon.com/workspaces/latest/adminguide/azs-workspaces.html
`;
