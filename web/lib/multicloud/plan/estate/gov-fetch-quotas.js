                                                            
import {awsMigrationBoundaryFindings} from '../aws-migration-boundary.js';
import {QUOTA_DEFAULTS} from './quota-data.js';

const sh=(value       )=>`'${value.replace(/'/g,`'\\''`)}'`;
const held=()=>['#!/usr/bin/env bash','set -euo pipefail',"echo 'Quota collection withheld: review the current complete GovCloud receiving boundary and design in Constraints before downloading this helper.' >&2",'exit 3',''].join('\n');
/** Undefined preserves the original commercial helper byte for byte. */
export function govFetchQuotasScript(input                          ,platforms                     ,context                                 )                 {
 const region=input.requirements.regions.aws;
 const hasGov=!!region?.primary?.startsWith('us-gov-')||!!region?.dr?.startsWith('us-gov-')||('awsMigrationBoundary' in input&&!!input.awsMigrationBoundary)||!!context?.design.platforms.some(p=>p.platform==='aws'&&p.region.startsWith('us-gov-'));
 if(!hasGov)return undefined;
 if(!context||context.plan!==input||awsMigrationBoundaryFindings(context.plan,context.design).length)return held();
 const record=context.plan.awsMigrationBoundary;
 if(!record?.review||platforms?.some(p=>p!=='aws')||region?.primary!==record.region||region.dr||context.design.platforms.some(p=>p.platform!=='aws'||p.region!==record.region))return held();
 const account=record.account,r=record.region,sts=`https://sts.${r}.amazonaws.com`,quotas=`https://servicequotas.${r}.amazonaws.com`;
 const reads=QUOTA_DEFAULTS.flatMap(q=>q.platform==='aws'&&q.fetch?.cli==='aws'?[
  `value=$(aws service-quotas get-service-quota --region "$region" --endpoint-url "$quota_endpoint" --service-code ${sh(q.fetch.serviceCode)} --quota-code ${sh(q.fetch.quotaCode)} --query 'Quota.Value' --output json) || fail 'Quota read failed; no output published.'`,
  `printf '%s' "$value" | jq -e 'type == "number" and isfinite and . >= 0' >/dev/null || fail 'Invalid or unavailable quota; no output published.'`,
  `jq -cn --arg region "$region" --arg quota ${sh(q.id)} --argjson actual "$value" '{platform:"aws",region:$region,quota:$quota,actual:$actual}' >> "$tmp/rows"`,
 ]:[]);
 return [
 '#!/usr/bin/env bash',
 '# Optional advisory quota reads only. No increase request, quota approval, or capacity acceptance.',
 '# GNU/Linux Bash, AWS CLI and jq required. Endpoint selection does not validate client cryptography or grant authorization.',
 'set -euo pipefail','umask 077',
 "fail() { echo \"$1\" >&2; exit 3; }",
 `region=${sh(r)}`,`account=${sh(account)}`,`sts_endpoint=${sh(sts)}`,`quota_endpoint=${sh(quotas)}`,
 'for command in aws jq mktemp ln; do command -v "$command" >/dev/null 2>&1 || fail "Required command missing: $command"; done',
 '[[ -z "${AWS_REGION:-}" || "$AWS_REGION" == "$region" ]] || fail "AWS_REGION contradicts reviewed region."',
 '[[ -z "${AWS_DEFAULT_REGION:-}" || "$AWS_DEFAULT_REGION" == "$region" ]] || fail "AWS_DEFAULT_REGION contradicts reviewed region."',
 '[[ -z "${AWS_USE_FIPS_ENDPOINT:-}" || "$AWS_USE_FIPS_ENDPOINT" == true ]] || fail "FIPS endpoint mode must be true."',
 '[[ -z "${AWS_USE_DUALSTACK_ENDPOINT:-}" || "$AWS_USE_DUALSTACK_ENDPOINT" == false ]] || fail "Dualstack endpoint mode must be false."',
 '[[ -z "${AWS_ENDPOINT_URL:-}" ]] || fail "Remove the global endpoint override."',
 '[[ -z "${AWS_ENDPOINT_URL_STS:-}" || "$AWS_ENDPOINT_URL_STS" == "$sts_endpoint" ]] || fail "STS endpoint override contradicts reviewed scope."',
 '[[ -z "${AWS_ENDPOINT_URL_SERVICE_QUOTAS:-}" || "$AWS_ENDPOINT_URL_SERVICE_QUOTAS" == "$quota_endpoint" ]] || fail "Service Quotas endpoint override contradicts reviewed scope."',
 '[[ -z "${AWS_ROLE_ARN:-}" || "$AWS_ROLE_ARN" == arn:aws-us-gov:iam::"$account":role/* ]] || fail "Role ARN contradicts reviewed account/partition."',
 'export AWS_REGION="$region" AWS_DEFAULT_REGION="$region" AWS_USE_FIPS_ENDPOINT=true AWS_USE_DUALSTACK_ENDPOINT=false AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true AWS_PAGER="" AWS_CLI_AUTO_PROMPT=off AWS_MAX_ATTEMPTS=1',
 'out="${1:-quotas.json}"',
 '[[ ! -e "$out" && ! -L "$out" ]] || fail "Output already exists; choose a new path."',
 'parent=$(dirname -- "$out")',
 '[[ -d "$parent" ]] || fail "Output parent must already exist."',
 'tmp=$(mktemp -d "$parent/.atk-quotas.XXXXXXXX")',
 'trap \'rm -rf -- "$tmp"\' EXIT',
 'identity=$(aws sts get-caller-identity --region "$region" --endpoint-url "$sts_endpoint" --output json) || fail "Caller identity read failed."',
 'printf \'%s\' "$identity" | jq -e --arg account "$account" \'(.Account == $account) and (.Arn | type == "string") and (.Arn | startswith("arn:aws-us-gov:sts::" + $account + ":") or startswith("arn:aws-us-gov:iam::" + $account + ":"))\' >/dev/null || fail "Caller identity contradicts reviewed account/partition."',
 ': > "$tmp/rows"',...reads,
 `jq -s --arg account "$account" --arg region "$region" --arg snapshot ${sh(record.review.snapshot)} '{kind:"archtoolkit.quotas",v:1,quotas:sort_by(.quota),provenance:{partition:"aws-us-gov",account:$account,region:$region,reviewSnapshot:$snapshot,advisory:true,quotaApproval:false,capacityAcceptance:false}}' "$tmp/rows" > "$tmp/result"`,
 'ln -T -- "$tmp/result" "$out" || fail "Output publication failed; existing paths were not replaced."',
 'echo "Quota reads completed. Import the advisory results on Capacity; no capacity reservation or approval was obtained."','',
 ].join('\n');
}
