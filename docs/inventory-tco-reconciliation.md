# RVTools inventory and destination sizing reconciliation

Verified November 29, 2026 against the supplied consolidated workbook. The source was read locally and left unchanged. Its SHA-256 is `2a28dd7df0335bb4a614526e1b9f7590b4c6c9ca9a7780634787efbb3296b9c4` (57,341,752 bytes). No inventory was uploaded and no cloud pricing API was called.

## Independent source comparison

The production XML importer and an independent openpyxl read-only extraction agree on all twelve comparison checks: source hash, hosts, physical cores, templates, distinct RDM capacity, destination storage, and the count/CPU/RAM for both workload scopes.

| Measure | Source and importer agree |
| --- | ---: |
| Physical hosts | 534 |
| Physical cores | 34,212 |
| vInfo records | 17,241 |
| Templates | 447 |
| Workloads, including powered off | 16,794 |
| Powered-on workloads | 15,254 |
| All-workload vCPU | 110,766 |
| Powered-on vCPU | 102,568 |
| All-workload RAM | 566,969.328125 GiB |
| Powered-on RAM | 531,047.5234375 GiB |

There are no duplicate vCenter-scoped VM IDs in vInfo and no duplicate VM-scoped disk keys among workload vDisk rows in this workbook. Auxiliary CPU, memory, partition and datastore rows do not create extra VMs or add another copy of workload capacities.

## Storage reconciliation

A further read-only check on November 30 compared RDM identifiers across vCenters from the same byte-verified workbook. All 850 included raw mapping rows resolve to 437 distinct identifiers, both with and without vCenter scoping. No exact identifier crosses vCenters and no identifier has conflicting capacity values in this file. The result remains 1,606,657.2451171875 GiB; no counting rule or inventory quantity changed. The audit emits aggregate counts only, with network access disabled (`tools/audit-rvtools-rdm-scope.py`).

Destination volume sizing uses configured virtual disk capacities rather than summing datastore capacity, partition capacity and VM footprint. Raw mappings are excluded from virtual-disk capacity and included separately once per vCenter-scoped LUN.

| Component | GiB |
| --- | ---: |
| Configured non-raw virtual disks for 16,778 workloads | 33,205,789.25390625 |
| vInfo footprint fallback for 16 workloads without vDisk records | 243.068359375 |
| 437 distinct vCenter-scoped RDM LUNs | 1,606,657.2451171875 |
| Total destination capacity | 34,812,689.56738281 |

That total is **33,996.76715564728 TiB**, or **37,379.84079442739 decimal TB (37.379840794427395 PB)**. These describe the same bytes. Millions of GiB do not mean millions of TB. The importer converts RVTools MiB to GiB by dividing by 1,024 once. Decimal display conversion does not alter the quantity passed to pricing.

The estate summary's provisioned footprint is a different measure: 34,582,273.96386719 GiB excluding RDMs. Its storage includes templates, while destination workloads exclude templates. Neither datastore capacity nor consumed bytes should silently replace configured destination volume capacity.

The historical screenshot's 44,554,638.19 GiB does not match the current import. The current browser session was not inspected, so the historical value's exact origin is not established. Saved per-vendor sizing can override an import; the UI now shows imported sizing separately, identifies saved overrides, and offers **Use imported sizing** without deleting rates or another vendor's settings.

## Flow and verification

- The cost page now enables the existing one-snapshot guard. A second workbook is rejected before either is read; one coherent set of CSV tabs remains supported.
- In the cost page, CSV files that resolve to the same RVTools tab are rejected instead of silently replacing the earlier file. Other inventory callers retain their established import behavior.
- The destination scope dropdown selects all workloads or powered-on/unknown workloads. Unknown power state is included conservatively. The current workbook has no difference between powered-on and powered-on/unknown counts.
- Changing destination scope updates imported destination defaults and the priced inventory rows. It preserves manually entered on-premises quantities and explicit vendor sizing overrides.
- Reimporting a snapshot replaces quantities. It does not add to the previous import.
- Forgetting inventory clears its destination sizing defaults and removes the prior inventory rows from the page. Explicit user-entered rates and vendor overrides remain editable.
- Storage is also displayed in decimal capacity and binary capacity. Unrounded GiB remain the pricing input.

Local evidence: 172 tests in 38 suites passed in the inventory, intake, units, TCO, estate-store and import suites. `tools/check-estate-tco-sizing.mjs` passed in actual headless Chrome against the built modules, including complete-page scope changes, manual baseline preservation, two-snapshot rejection, repeated single imports, saved vendor overrides and rate preservation. The build passed. TypeScript reported no diagnostics in the changed TCO source; unrelated existing repository diagnostics remain.

Reproduce the source check with `tools/audit-rvtools-cost.mjs INPUT.xlsx IMPORT.json`, followed by `tools/audit-rvtools-source.py INPUT.xlsx SOURCE.json IMPORT.json` using Python with openpyxl. Both output aggregate evidence only. The Python audit is a developer check, not a runtime dependency of the offline toolkit. Run `npm run test:estate-tco-sizing` with the documented Playwright/Chrome environment overrides when needed.

This verifies import counting and units locally. It does not establish every destination sizing workflow, vendor quote, region, contract, migration wave or authorization gate. No rate was adjusted to force cloud savings. Published example pricing remains a partial benchmark, and full TCO still requires matching scope, confirmed resource sizes and complete destination charges.
