                                                                                                                                           
export function connectCasesFiles(config                  )                      {return{
 'CASES-SETUP.json':JSON.stringify({...config,prerequisitesApproved:true,maxPages:20,readOnly:true},null,2)+'\n',
 'PREFLIGHT.py':CONNECT_CASES_PREFLIGHT,
 'SERVICE-SETUP.md':`# New Cases domain for an existing Connect instance

This CloudFormation package creates exactly a Cases domain, a CASES_DOMAIN integration association to the existing instance, and a minimal Active case template. It creates no Connect instance, customer profile, custom field, layout, case record, attachment, event stream, flow, analytics or IAM policy. No AWS call occurs during generation. The initial template uses existing system fields; design and verify the agent-facing layout and business fields separately before production use.

1. Review CASES-SETUP.json and template.json locally. Account ${config.account}, region ${config.region}, existing instance ${config.instance}. Confirm the owner decision reference, actual data classification, residency, retention/legal hold, keys, logs, backups, privacy and transfer boundaries. Civilian, DoD and State product/architecture approvals and receiving-service authorization require current evidence; region availability is not an ATO or authorization to transfer classified data. This recipe supports only the documented commercial Cases regions; GovCloud, China and FIPS endpoints are not qualified here.
2. Verify Customer Profiles is already enabled for this exact Connect instance. Verify the Connect service-linked-role permissions and agent/manager security profiles required by the current Cases onboarding documentation. An approval dropdown does not grant permissions or prove these settings. This package deliberately creates no role/policy or Profiles integration; arrange missing prerequisites separately before applying. Scope deployment-role Cases create/read/tag, Connect integration create/read and any required service-role permissions to the approved resources; independently review effective IAM and organizational restrictions.
3. Install/use an approved boto3 environment, select temporary credentials for the approved account, and run python PREFLIGHT.py from this directory. The script makes only STS GetCallerIdentity, Connect DescribeInstance/ListIntegrationAssociations and Cases ListDomains reads. It checks ACTIVE instance identity, absence of an existing Cases integration and conflicting domain name. It fails closed on incomplete/repeating pagination or any AWS error and emits no discovered record data. It does not inspect case/customer records. Its bounded successful result is point-in-time evidence, not an account lock, IAM grant or assurance against concurrent changes.
4. Existing/new instances may already have Cases enabled (default on new instances since November 2026). If an association exists, STOP: this is exclusively a NEW domain recipe. Do not remove an existing domain/association or replace production data to make preflight pass. Use a separate owner-reviewed existing-domain change or migration plan. No case data migration is provided here.
5. Run approved local CloudFormation validation and create an owner-reviewed change set in the selected account/region. Re-run preflight immediately before manual execution. The template's ApprovedBoundary condition suppresses all resources outside the approved commercial account/region; it is not IAM account binding and an empty successful stack is not setup success. Inspect BoundaryMatches=true and the actual change set's three creates. Never execute an unexpected replacement/deletion. Applying the change set creates retained billable resources; local validation does not prove service availability, permissions, quotas or provider acceptance.
6. After manual deployment, inspect stack events and returned DomainArn/DomainId/TemplateId. Verify the exact instance association using read-only console/API checks. Review system title/status behavior, design any required custom fields/layout and validate initial template behavior in an approved pilot with synthetic data and authorized agent access. Customer Profiles requirements differ by current API/template usage; follow the current agent-workspace prerequisites. No case is created by this package or preflight, and stack success does not establish end-to-end agent readiness.
7. Rollback: preserve prior production instance/settings and stop before any cutover on failure. Retain/UpdateReplacePolicy Retain keeps all three resources on stack removal/replacement, including the association, which can block later associations and leave ongoing charges. Do not assume stack deletion detaches Cases or deletes data. Record retained IDs; removal, access revocation, records retention and final domain disposal require separate approval and dependency review. A domain name change is not an in-place rename; do not replace a populated domain as routine maintenance.
8. Obtain current regional Cases pricing (case usage plus any Profiles, KMS, logs, storage/attachments and integration charges), review expected volumes/support and enter actual quotes in the separate TCO module. No rate or savings assumption is embedded here. Secure the generated account identifiers and authorization metadata under the approved retention policy; keep secrets/customer/classified data out of the export.

Primary references:
https://docs.aws.amazon.com/connect/latest/adminguide/regions.html
https://docs.aws.amazon.com/connect/latest/adminguide/enable-cases.html
https://docs.aws.amazon.com/connect/latest/adminguide/required-permissions-iam-cases.html
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-cases-domain.html
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-connect-integrationassociation.html
https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-cases-template.html
https://docs.aws.amazon.com/connect/latest/APIReference/API_connect-cases_CreateTemplate.html
https://aws.amazon.com/about-aws/whats-new/2026/11/connect-cases-enabled-by-default/
`,
};}

export const CONNECT_CASES_PREFLIGHT=String.raw`"""Read-only bounded prerequisite check. Never creates or changes AWS resources."""
import json
import re
from pathlib import Path

REGIONS = {"us-east-1", "us-west-2", "af-south-1", "ap-northeast-2", "ap-southeast-1", "ap-southeast-2", "ap-northeast-1", "ca-central-1", "eu-central-1", "eu-west-2"}

def preflight(config, session=None):
    account, region, instance = config.get("account", ""), config.get("region", ""), config.get("instance", "")
    match = re.fullmatch(r"arn:aws:connect:([^:]+):([0-9]{12}):instance/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", instance)
    if not re.fullmatch(r"[0-9]{12}", account) or region not in REGIONS or not match or match[1] != region or match[2] != account:
        raise ValueError("Approved account/region/instance mismatch")
    for key, maximum in (("domainName", 100), ("templateName", 100), ("authorization", 200)):
        value = config.get(key)
        if not isinstance(value, str) or not value or len(value) > maximum or value != value.strip() or any(ord(c) < 32 or 127 <= ord(c) <= 159 for c in value):
            raise ValueError("Invalid non-sensitive setup metadata: " + key)
    pages = config.get("maxPages", 20)
    if type(pages) is not int or not 1 <= pages <= 50 or config.get("prerequisitesApproved") is not True or config.get("readOnly") is not True:
        raise ValueError("Explicit prerequisite approval/read-only bounded configuration required")
    import boto3
    from botocore.config import Config
    session = session or boto3.Session(region_name=region)
    sdk = Config(region_name=region, signature_version="v4", retries={"total_max_attempts": 1}, connect_timeout=10, read_timeout=20, ignore_configured_endpoint_urls=True, use_fips_endpoint=False, use_dualstack_endpoint=False)
    def client(service, endpoint):
        return session.client(service, region_name=region, endpoint_url="https://" + endpoint + "." + region + ".amazonaws.com", config=sdk)
    sts = client("sts", "sts")
    identity = sts.get_caller_identity()
    if identity.get("Account") != account or not re.fullmatch(r"arn:aws:(?:sts|iam)::" + account + r":.+", identity.get("Arn", "")):
        raise ValueError("Caller account/partition mismatch")
    connect = client("connect", "connect")
    detail = connect.describe_instance(InstanceId=match[3]).get("Instance", {})
    if detail.get("Arn") != instance or detail.get("Id") != match[3] or detail.get("InstanceStatus") != "ACTIVE":
        raise ValueError("Existing instance identity or ACTIVE state not verified")
    def scan(call, request, token_key, result_key, callback):
        token, seen = None, set()
        for _ in range(pages):
            response = call(**dict(request, **({token_key: token} if token else {})))
            records = response.get(result_key, [])
            if not isinstance(records, list):
                raise ValueError("Malformed list response")
            for record in records:
                callback(record)
            token = response.get(token_key)
            if not token:
                return
            if not isinstance(token, str) or token in seen:
                raise ValueError("Repeated or invalid pagination token")
            seen.add(token)
        raise ValueError("Incomplete preflight: page limit reached")
    def association(record):
        # A filtered nonempty association response means this NEW-domain recipe is ineligible.
        raise ValueError("An existing Cases association must be handled separately; no replacement performed")
    scan(connect.list_integration_associations, {"InstanceId": match[3], "IntegrationType": "CASES_DOMAIN", "MaxResults": 100}, "NextToken", "IntegrationAssociationSummaryList", association)
    cases = client("connectcases", "cases")
    def domain(record):
        if not isinstance(record, dict) or not isinstance(record.get("name"), str):
            raise ValueError("Malformed domain summary")
        if record["name"] == config["domainName"]:
            raise ValueError("Domain name already exists; no new domain created")
    scan(cases.list_domains, {"maxResults": 100}, "nextToken", "domains", domain)
    return {"preflightPassed": True, "readOnly": True, "account": account, "region": region, "resourcesCreated": False, "prerequisitesIndependentlyConfirmed": True}

if __name__ == "__main__":
    result = preflight(json.loads(Path(__file__).with_name("CASES-SETUP.json").read_text(encoding="utf-8")))
    print(json.dumps(result, indent=2))
`;
