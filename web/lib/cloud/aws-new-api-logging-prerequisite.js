/** Regional shared API Gateway logging is an existing prerequisite, never an env-state owner. */
export function apiLoggingPreflight()       {return `#!/usr/bin/env python3
"""Read-only regional API Gateway logging prerequisite. No account mutation."""
import argparse, json, re, sys
import boto3

def check(session, account, region, role):
    if not re.fullmatch(r"[0-9]{12}", account):
        raise ValueError("Expected a literal twelve-digit account")
    if not re.fullmatch(r"[a-z]{2}-[a-z]+-[0-9]+", region) or region.startswith("us-gov-") or region.startswith("cn-"):
        raise ValueError("Select the reviewed commercial region")
    if not re.fullmatch(r"arn:aws:iam::" + account + r":role/[A-Za-z0-9_+=,.@/-]+", role):
        raise ValueError("Expected a same-account existing CloudWatch logging role ARN")
    identity = session.client("sts", region_name=region).get_caller_identity()
    if identity.get("Account") != account:
        raise ValueError("Caller account differs from the reviewed Foundation account")
    current = session.client("apigateway", region_name=region).get_account()
    if current.get("cloudwatchRoleArn") != role:
        raise ValueError("Regional API Gateway CloudWatch role is missing or differs; obtain regional-owner review before separate setup")
    return {"account": account, "region": region, "cloudwatchRoleArn": role, "readOnly": True}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", required=True)
    parser.add_argument("--region", required=True)
    parser.add_argument("--cloudwatch-role-arn", required=True)
    args = parser.parse_args()
    try:
        print(json.dumps(check(boto3.Session(), args.account, args.region, args.cloudwatch_role_arn), sort_keys=True))
    except Exception:
        print("API Gateway logging prerequisite not verified; no account configuration was changed", file=sys.stderr)
        return 3
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
`;}

export const API_LOGGING_PREREQUISITE_GUIDE=`# Regional API Gateway logging prerequisite

Each account/region has one shared API Gateway CloudWatch logging-role setting. Environment stacks do not own an aws_api_gateway_account resource and do not update this shared setting.

Before planning or applying either environment, run check-api-logging.py with the exact Foundation account, region, and owner-reviewed existing CloudWatch role ARN. This performs STS GetCallerIdentity and API Gateway GetAccount only. A match does not validate role policies, trust, log delivery or API authorization; the owner must verify those separately. Regional STS must be enabled. Repeat this read-only check immediately before apply under the same protected credentials.

## Optional separate regional-owner bootstrap for a fresh account

This is a manual prerequisite, not an automatic CI step or part of environment Terraform. The shared regional owner first records the output of:

    aws apigateway get-account --region "$REGION" --query cloudwatchRoleArn --output text

If a role is already configured, reuse it after reviewing its trust and permissions, or coordinate an explicit separately reviewed change. Never overwrite it as a side effect of this application. If the setting is empty, the regional owner may provision one dedicated IAM role trusted by apigateway.amazonaws.com with the AWS-managed AmazonAPIGatewayPushToCloudWatchLogs permissions. API Gateway does not supply SourceArn/SourceAccount for this role assumption; do not invent incompatible trust conditions. Review the account-wide role, regional STS and CloudWatch permissions first.

Under an exclusive coordinated change window, re-read GetAccount and confirm it is still empty. Only then may the regional owner explicitly configure their reviewed role:

    aws apigateway update-account --region "$REGION" --patch-operations "op=replace,path=/cloudwatchRoleArn,value=$REVIEWED_ROLE_ARN"

UpdateAccount is not a compare-and-set operation: coordinate competing writers. Re-run the read-only preflight afterwards. If managed by another Terraform state, use that owner's import/reuse process; never import the same regional Account singleton into both environment states. No role ARN, identity permission or change approval is inferred by this tool.

References: https://docs.aws.amazon.com/apigateway/latest/developerguide/set-up-logging.html and https://docs.aws.amazon.com/us_en/apigateway/latest/developerguide/cross-service-confused-deputy-prevention.html
`;
