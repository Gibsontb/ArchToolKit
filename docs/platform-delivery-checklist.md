# AWS completion and Azure reuse

The fixed baseline is `platform-delivery-scope.json`: 702 AWS catalog entries and 397 Azure entries captured from the existing dropdowns. These are catalog entries, not 1,099 separate deployment products. The checklist must classify every entry; aliases, runtime APIs and retired products must not become duplicate infrastructure forms. Catalog additions require an explicit scope review rather than silently moving the finish line. Existing entries can gain implementations; acknowledge reviewed wiring through the digest in the status report.

`platform-delivery-status.json` is generated from that baseline and `platform-delivery-reviews.json`. An unreviewed row means its completion review is still open; it does not mean its existing code or earlier passing tests disappeared. The detailed verification history remains in `platform-services-handoff.md`. Review evidence is recorded explicitly, never inferred from a file name, a generic resource form, or the total test count.

## Finish criteria

- [ ] Every baseline entry has an explicit disposition: workflow, runtime API, alias, retired, or not independently deployable, with a reason. Retired/nondeployable decisions include primary sources; retired exports have a negative regression. Aliases close only with their canonical service.
- [ ] Every workflow/runtime entry has a reviewed variant list. Record supported variants and why remaining catalog resource types belong elsewhere or are unsupported. A single happy path does not close an entire product.
- [ ] Each variant records evidence for requirements, implementation, invalid inputs, code export, provider validation, browser flow, procedures, cost inputs, and data boundary. Runtime APIs record their actual SDK/configuration validation rather than a fictitious Terraform resource.
- [ ] Inventory is read once; VM/host/datastore/RDM identities and MB/GB/TB/PB versus MiB/GiB/TiB conversions reconcile against source totals.
- [ ] Inventory drives target sizing with explicit allocation/usage/headroom choices; missing utilization is not invented.
- [ ] Platform and region choices propagate through service setup, landing zone, code and reports; new service versus migration and N/A flows remain intact.
- [ ] Editable on-premises and destination TCO use matching quantities, rates, periods and currency. Show CPU/RAM/storage and bundled-price treatment, provider-specific changes, one-time/dual-run costs and yearly totals. Never force an assumed savings percentage.
- [ ] Dependency-aware waves produce prerequisites, owner tasks, migration/replication, test, rollback, cutover and decommission steps appropriate to the actual destination.
- [ ] The downloadable project plan/report includes the chosen service variants, actual exported Terraform/Ansible or SDK procedures, prerequisites and explicit manual steps.
- [ ] Civilian, DoD and State data/authorization selections constrain the actual offering/boundary. APL, FIPS/STIG, FedRAMP/impact-level and ATO evidence are exact offering/version decisions, not blanket vendor approval claims.
- [ ] Inventory, TCO, migration and VCF remain separate working modules; navigation and existing dropdowns pass regression checks.

Local software completion and live deployment are separate. This project does not authorize deploying customer resources to prove completion. Live tests require a separately authorized account/boundary and remain explicitly unrun until then.

## Execution order

1. Finish the active AWS governance/cost items: Cost Optimization Hub and RAM; reconcile related enrollment, sharing and IAM prerequisites.
2. Work the frozen AWS rows by canonical family: identity/governance; networking; compute/containers; storage/backup; database/data/analytics; applications/integration; operations/security. Reuse existing working modules and inspect native/generic forms before writing a replacement. Close runtime/alias/retired rows through the appropriate route.
3. Close the eight integration gates above using representative complete estate-to-target scenarios, including new service, migration and existing-platform change.
4. Run the AWS acceptance set once for the final candidate; repeat only affected checks after corrections.
5. Continue Azure and subsequent platforms in the established dropdown order using the same disposition, variant, evidence and integration structure.

## Make Azure faster

Reuse form rendering, conditional inputs, account/region guards, export invalidation, package assembly, inventory quantities, TCO units, wave planning, report generation, and this checklist. Keep cloud-specific resource definitions, identity scopes, endpoints, pricing units and sovereign-cloud availability in platform adapters. Do not copy AWS account IDs, partitions, FIPS assumptions, IAM controls or service retirement rules into Azure.

Validate equivalent Azure resource families in batches with shared fixtures and the pinned provider schema. Reuse actual existing Azure modules first. Add a service-specific inspector only where its API or dependencies require one; don't repeat SDK tests for an SDK the workflow does not use. Capture fixtures once, reuse regional/variant matrices, cache provider downloads, and avoid rerunning all browser exports for an unchanged guide sentence. This replaces the per-service research/build/check routine where behavior is shared without skipping real differences.

The package validator now reuses a successful provider check within the same batch only for byte-identical, self-contained identity-only Terraform modules. It records `reusedFrom` for each such package. Any resource/module/import/JSON configuration, external data source, file/template/path dependency, changed Terraform content, or diagnostics requires its own validation. Independent SDK/configuration variants still run their actual SDK and browser checks. The same narrow rule supports Azure client identity modules.

Provider dependency locks can also be shared within a batch of self-contained resource roots when their complete Terraform requirements and configured provider namespaces match exactly. Each root still runs its own `init -lockfile=readonly` and `validate`; this does not reuse a resource validation result. Modules, imports, Terraform JSON, file/path dependencies, external data and undeclared provider namespaces are excluded. Reports identify `providerLockReusedFrom`. This reduces repeated version resolution without assuming AWS resource definitions or versions apply to Azure.

## Commands and review format

`npm run delivery:status` refreshes the status. `npm run delivery:check` intentionally fails while any catalog review, variant, integration or scope change remains open. `npm run test:delivery` verifies the completion rules. Status generation does not modify the frozen scope or review evidence.

Reviews are keyed by platform, then `services`, then exact catalog ID. A workflow review has `disposition`, `rationale`, `variantCoverage`, and `variants`. Each variant has an `id` and `evidence` mapping the nine gate IDs exported by `tools/platform-delivery.mjs` to actual source/test/report references. Leave missing evidence empty. `reviewedWiring` can acknowledge the current digest after an implementation changes. `integrations` maps each of the eight exported integration IDs to actual scenario evidence. Do not mark a whole product verified just because a narrow variant passes.
