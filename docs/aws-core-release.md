# Core RVTools-to-AWS migration release

Priority agreed December 14, 2026: finish this usable migration workflow before expanding or closing the wider AWS catalog. This release does not imply completion of all 702 catalog entries or a live deployment.

## Acceptance

- Import the supported RVTools workbook without sampling rows. Preserve vCenter scope, templates, storage units and shared-RDM capacity accounting. Preserve separate inventory, TCO, migration and VCF modules.
- Carry stable inventory identities through source selection, target sizing and reviewed pricing. Duplicate VM names must not omit resources. AWS Terraform keys, outputs, execution references and source manifests must remain consistent across rename/reorder. Existing Terraform state must not be silently destroyed by a key transition.
- Price explicit supported AWS instance/OS/license selections once. Preserve independent editable on-premises assumptions and separate storage/shared-RDM costs. Retain the qualified 16,794-VM assignment export/restore path and compact browser persistence. Synthetic rates are test fixtures, not actual estate prices or savings.
- Bind approved VMware BIOS/SMBIOS metadata, stable source UID and recorded bootstrap handoff to the exact planned MGN source. Recheck account, region, source ARN, BIOS, user ID and launch-template pointer before runtime actions. Invalid/ambiguous bindings must stop execution. Preserve independent pilot, cutover and recovery checks; never execute AWS actions during local qualification.
- Deliver one combined project archive with the project plan, waves, current reviewed pricing evidence, exact procedure/code index, source reconciliation and explicit remaining operational requirements. Revalidate current inventory and plan/wave/design context before download. Never reuse stale owner review.
- Represent supported destinations and government/data-handling requirements honestly. Unsupported/unqualified boundaries and unresolved RDM/shared-storage designs must be explicit and must not become approved execution paths. Endpoint selection is not a client cryptographic certificate, ATO or product approval.

## Bounded verification

Reuse recorded unchanged SDK/provider/browser evidence. Add focused checks for changed identity, execution and archive paths. Finish with a representative Linux/Windows workflow and a changed-identity/context failure. Keep catalog-level and live operational acceptance separate; do not relabel a reused validation as a new run.

## Current parallel ownership

- `aws_stable_keys`: AWS grid/resource keys, manifest/adoption consistency and existing-state protection.
- `aws_execution`: optional recorded MGN binding consumption and guarded execution-kit selection.
- `aws_project_delivery`: fresh reviewed pricing in the combined project archive and report links.
- Root: acceptance integration, targeted verification and `platform-services-handoff.md`.

Status: core pricing/identity/execution path locally qualified December 14, 2026. Complete project delivery remains in progress: attach the current reviewed MGN binding batch, pending coverage and exact bootstrap/pilot/cutover references to the combined archive. Broader AWS service catalog and operational acceptance remain open.

## December 14 verification checkpoint

- Stable identities: 80 focused identity/execution tests passed. Terraform 1.17.2 with cached AWS 6.74 mock provider proved stable apply/plan and rejected a destructive legacy-name/key transition: `.work/tmp/aws-stable-identity-tUe8FP/report.json`. State transitions require explicit owner-reviewed mapping; no state migration was performed.
- Execution: 38 scenarios/40 modeled reads passed in `.work/tmp/mgn-binding-runtime-HwnY79/report.json`. Two native Bash cases passed in `.work/tmp/mgn-binding-native-JzhcG3/report.json`, exercising generated functions with mocked external tools. No AWS calls occurred.
- Final pricing/archive proof `.work/tmp/project-pricing-ui-XRvzXG/report.json` passed four evidence attachments, original assignment preservation, stale source/context rejection, two same-name/distinct-UID keyed adoption entries, manifest/code identity consistency and the exact current execution helper. ZIP: `.work/tmp/project-pricing-ui-XRvzXG/combined-project.zip` (SHA256 `64de7a798b3ceeadba2e5c38cc0106473efec881499f23dd7f5d45a9cc179270`). These are generated adoption entries, not two provisioned resources.
- Final integration repaired the discovered combined compute/adoption path mismatch. Per-item validated Terraform directories now route MGN reads and cutover adoption to `apps/aws/prod`; caches cannot leak between roots. Nonprod copies remain separate. Omitting the canonical production compute stack withholds execution files. Standalone kits preserve their existing fallback. Nine focused routing checks and three report/pricing helper tests passed.
- Current native proof `.work/tmp/mgn-binding-native-teQ4DY/report.json` passed two guards and six directory/cache/override/traversal checks with mocked tools. Exact MGN script SHA256 `edba911d13f1ce0759e14975d1c3792504cb718241ff0d2e96f12f56d5f8dde2` matches the final ZIP. All 23 generated shell files passed Bash syntax-only checks: `.work/tmp/core-shell-syntax-dec14/report.json`. No generated migration scripts or AWS actions were executed by this syntax pass.
- Final build: 1,086 modules/16 assets. Final TypeScript log `.work/tmp/core-release-typecheck-dec14-integrated.log` has no diagnostics in changed execution, design, binding, report or pricing paths. Global typechecking remains blocked by pre-existing unrelated errors; this is not a global pass.
- Full-size RVTools assignment and source reconciliation evidence are reused explicitly from the prior checkpoint, rather than rerun. Original workbook bytes are not embedded or cloned; supported worksheet rows remain available through the inventory module.

Operational acceptance still requires owner-approved account/region and destination boundary, authoritative price quotes, source identity checks, replication readiness, pilot/rollback and application sign-off. Local proofs establish generated workflow behavior, not a completed migration or government authorization.
