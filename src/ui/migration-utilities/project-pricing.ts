import { reportPricingEvidenceFiles, type ReportPricingEvidence } from '../../multicloud/plan/governance/pricing-evidence-files.ts';

interface ProjectFiles { readonly root: string; readonly files: Readonly<Record<string, string>> }

/** Attach reviewed evidence at fixed paths; never change the unpriced project. */
export function projectWithPricing<T extends ProjectFiles>(project: T, evidence?: ReportPricingEvidence): T {
  if (evidence === undefined) return project;
  const prefix = project.root + '/';
  const additions = reportPricingEvidenceFiles(evidence, Object.keys(project.files).filter(p => p.startsWith(prefix)).map(p => p.slice(prefix.length)));
  const files = { ...project.files };
  for (const [path, text] of Object.entries(additions)) files[prefix + path] = text;
  const labels = ['Original identity assignment', 'Current reconciliation', 'Wave pricing Markdown', 'Wave pricing CSV'];
  const paths = Object.keys(additions);
  const qualification = 'DECLARED_PLANNING_CONSISTENCY. Actual billing verified: false. This is reviewed planning evidence; it does not authorize deployment or establish production readiness. Unresolved reconciliation issues withhold totals in the attached report.';
  const markdown = (relative: string) => '\n\n## Reviewed target compute pricing evidence\n\n' + qualification + '\n\n' + paths.map((path, i) => `- [${labels[i]}](${relative}${path})`).join('\n') + '\n';
  const md = prefix + 'reports/migration-project-plan.md';
  const html = prefix + 'reports/migration-project-plan.html';
  const readme = prefix + 'README.md';
  if (typeof files[md] !== 'string' || typeof files[html] !== 'string' || typeof files[readme] !== 'string') throw Error('Pricing attachment requires the project plan Markdown, HTML and README.');
  files[md] += markdown('../');
  files[readme] += markdown('');
  const indexPath = prefix + 'reports/generated-code-index.json';
  if (typeof files[indexPath] === 'string') {
    const index: unknown = JSON.parse(files[indexPath]);
    if (!index || typeof index !== 'object' || Array.isArray(index) || Object.hasOwn(index, 'pricingEvidence')) throw Error('Project pricing index cannot overwrite an existing attachment.');
    files[indexPath] = JSON.stringify({ ...index, pricingEvidence: { targetBinding: 'DECLARED_PLANNING_CONSISTENCY', actualBillingVerified: false, files: paths.map(path => '../' + path) } }, null, 2) + '\n';
  }
  const section = '<section><h2>Reviewed target compute pricing evidence</h2><p>' + qualification + '</p><ul>' + paths.map((path, i) => `<li><a href="../${path}">${labels[i]}</a></li>`).join('') + '</ul></section>';
  if (!files[html].includes('</body>')) throw Error('Project plan HTML has no document body.');
  files[html] = files[html].replace('</body>', section + '</body>');
  return { ...project, files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) };
}

/** An absent attachment becoming requested must never be silently omitted by an in-flight export. */
export function captureReportAttachments(pricing:()=>boolean,mgn:()=>boolean){
  const pricingRequested=pricing(),mgnRequested=mgn();
  return {pricingRequested,mgnRequested,assertCurrent:()=>{if(pricing()!==pricingRequested||mgn()!==mgnRequested)throw Error('Report attachments changed during generation. Review the current attachments and download again.');}};
}

/** Guard both sides of async archive generation, including the final inventory reread. */
export async function currentProjectDownload<T>(build: () => T | Promise<T>, assertView: () => void, assertPricing?: () => Promise<void>): Promise<T> {
  assertView();
  const value = await build();
  assertView();
  if (assertPricing) await assertPricing();
  assertView();
  return value;
}
