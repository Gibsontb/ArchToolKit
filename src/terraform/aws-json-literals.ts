import { parseUniqueJson } from '../core/strict-json.ts';
import { error, type Finding } from '../core/findings.ts';
import type { BlueprintValues } from '../kit/blueprint.ts';

/** Validate JSON-looking AWS literals without rewriting Terraform expressions. */
export function awsJsonLiteralFindings(type: string, values: BlueprintValues, stringPaths: ReadonlySet<string>): Finding[] {
  if (!type.startsWith('aws_')) return [];
  const findings: Finding[] = [];
  for (const [path, raw] of Object.entries(values)) {
    if (!stringPaths.has(path) || typeof raw !== 'string' || !/^[\s]*[\[{]/.test(raw)) continue;
    try { parseUniqueJson(raw); }
    catch (cause) {
      // A raw HCL object/list is also legitimate here. Only the parser's proven
      // duplicate-key diagnostic establishes an ambiguous JSON document.
      const duplicate = cause instanceof Error && cause.message === 'JSON contains duplicate object keys.';
      const policyLiteral = /(?:^|\.)(?:policy|assume_role_policy|policy_document)$/.test(path) && /^\s*\{\s*"/.test(raw) && !/^\s*\{\s*"[^"\n]+"\s*=/.test(raw);
      if (!duplicate && !policyLiteral) continue;
      findings.push(error(duplicate ? 'terraform.aws.json-duplicate-keys' : 'terraform.aws.json-invalid', duplicate ? 'JSON literal contains duplicate object keys. Remove duplicate keys before exporting.' : 'Policy JSON literal is invalid or exceeds the supported parsing bounds. Correct the document before exporting.', { path }));
    }
  }
  return findings;
}
