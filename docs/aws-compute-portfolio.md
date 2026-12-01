# Regional EC2 compute portfolios

Use a portfolio when a target estate needs several Linux/shared/On-Demand instance types. Each group has its own explicitly reviewed instance count and monthly billable hours. CPU and RAM are included in each instance price. Storage, performance, backup, network, support, licences, migration and overlap stay separate in TCO.

1. Use the existing AWS Price List bundled-compute workflow to obtain one complete `QUOTE.json` per target instance type, in the same workload region. Qualify the actual account, metadata boundary and retention before any AWS lookup. These are observed list prices, not invoices, capacity reservations or instance-size recommendations.
2. Copy `examples/aws-compute-portfolio.json` into a working directory. Copy each quote into the relative path named by its observation. Edit groups to reference observations, enter actual whole instance counts and use decimal strings for hours, including partial hours when appropriate. Remove unused observations. One observation can serve several deliberately distinct groups of the same type.
3. Review target sizing, workload compatibility, redundancy, reservations/headroom and group membership. Prevent overlapping estate assignments from unintentionally increasing counts. Instance count is not the RVTools vCPU total; neither this tool nor a price quote performs rightsizing. Set `mappingReviewed` to `true` only after reviewing the mapping. The example's missing counts and false review flag deliberately prevent calculation.
4. From the toolkit directory, using Node24 or later, run:

   ```powershell
   node tools/build-aws-compute-portfolio.mjs "C:\path\reviewed mapping.json" "C:\path\fresh portfolio output"
   ```

   The command runs locally without credentials, SDK imports, AWS requests or purchases. Quote files must resolve inside the mapping directory. Inputs and combined portable output are bounded to16MiB. Duplicate JSON keys, group/observation IDs, ambiguous rates, conflicting type/SKU observations, mixed workload regions and invalid counts/hours are rejected. Existing output directories are never overwritten.

5. Review `CALCULATION.json` and `CALCULATION.md`. Each group's monthly amount is `instances × hours × bundled hourly rate`; totals use exact decimal arithmetic. The mapping byte hash and each rate's product/date/version/term provenance remain available. A hash does not authenticate an API response or prove workload suitability. Separate regional portfolios are required; source observations are not an atomic price snapshot.
6. In the separate TCO calculator choose **AWS**, **Monthly compute quote**, **On-demand**, and the matching region. Import `PORTFOLIO.json` using the AWS compute-report field. The browser independently validates and recalculates the embedded source observations and groups. It updates the monthly compute amount and provenance only. Inventory quantities, storage rates, other providers and the single-type instance/hour fields are preserved.
7. Review the complete comparison, including all noncompute charges and the forecast horizon. Portfolio hours describe the entered monthly scenario; the forecast repeats that monthly scenario with the selected growth assumptions. Edit monthly compute if required; the UI and downloaded CSV identify changes from the imported amount and region. Switching to hourly mode uses the separate single-type count/rate/hours, without multiplying the portfolio total again.

This implements a local regional list-price portfolio and its TCO import. Automated RVTools target assignment, Windows/paid-software/licensing portfolios, Spot/commitment/contract quotes, multi-region allocation, live capacity and complete migration execution remain separate work.
