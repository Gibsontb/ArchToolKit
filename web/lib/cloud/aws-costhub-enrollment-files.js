export const costHubEnrollmentGuide=`# Cost Optimization Hub enrollment

## Choose the actual scope
Standalone, member and management-account-only choices opt in only the controlling account. Organization scope must run from its actual management account with Organizations ALL features enabled; it opts in that account and its members and enables Cost Optimization Hub trusted access. The SDK checks the actual organization and management-account identity; a delegated administrator cannot impersonate management scope. No organization is created, no account is invited or moved, and no delegated administrator is registered.

Enabling Cost Optimization Hub authorizes importing recommendations from other AWS services into us-east-1. AWS may add recommendation sources and downstream integrations. AWS automatically creates its Cost Optimization Hub service-linked role as needed, and its predefined policy allows reading cost/organization information. Existing-role mode requires that role in the controlling account; it does not prevent AWS from creating member-account roles in an approved organization opt-in. Both modes require explicit IAM/data approval. AWS-managed role changes are part of enrollment, even though this script never directly writes IAM policies.

## Generate, inspect, apply, verify
1. Record data ownership and the exact account/organization, account role, existing enrollment manager/state, approved region and IAM/organization privileges. Use scoped create-service-linked-role permission for cost-optimization-hub.bcm.amazonaws.com and applicable role-policy permissions. Organization scope additionally needs the approved trusted-access permission and read access to organization membership/status. Do not grant broad administrative access just to bypass a denied read.
2. Use approved Python3/current boto3 and credential chain. Run python ENROLL.py for a READ-ONLY plan. It checks STS account, actual organization context, selected existing-role prerequisite/trust, enrollment state and (organization scope) current account membership and trusted access. Organization account reads may transiently contain administrative contact data; the script retains only account IDs and states, not names/emails. AccessDenied never proves standalone status or absence.
3. Run python ENROLL.py --capture to write ENROLLMENT-BASELINE.json exclusively once. The baseline binds the exact generated config to owner/organization/enrollment/role/membership metadata. Review the change and preserve the baseline in the approved boundary. There is no automatic overwrite or silent adoption of another manager.
4. Terraform files in this package ONLY check identity; terraform apply cannot enroll the account. After approval run python ENROLL.py --apply --confirm-account <12digitAccount>. It requires an unchanged baseline, rechecks scope, and submits at most ONE UpdateEnrollmentStatus(status=Active, includeMemberAccounts=<explicit scope>) with automatic write retries disabled. It performs no Compute Optimizer opt-in, enhanced paid metrics activation, preference changes, purchases or application migrations.
5. Run python ENROLL.py --verify. Require the account Active, service-linked role present, and for organization scope, trusted access plus Active enrollment for every currently ACTIVE account. New/changed organization membership requires another approved assessment. API includeMemberAccounts can be absent: the result then reports the future enrollment setting as unproven, even if all current member checks pass. Do not infer future automatic enrollment or complete recommendation coverage from Terraform state. A response/read mismatch or pending role/status is unresolved; inspect and verify after propagation rather than blindly retrying a write. The dashboard can take up to24hours to ingest recommendations. Metadata verification never proves effective IAM or realized savings.

## Existing scope and provider limits
Account-only mode will not convert an already organization-enabled management account into an account-only deployment. If organization trusted access already exists and the controlling account is inactive, stop for owner reconciliation. An already Active account needs no new account-only write. Organization mode can explicitly enable/expand member collection after the baseline/organization approvals. The API has no compare-and-swap control: coordinate a change window, and stop when the baseline changes. A concurrent change after the final read remains possible.

Pinned Terraform AWS5.100 enrollment Update sends the OLD include_member_accounts field, and its read implementation cannot reliably detect that field's drift. Its destroy calls Inactive for the controlling account. This SDK workflow avoids that resource for enrollment and does not promise Terraform-managed scope updates or automatic rollback. Reconcile any existing Terraform/other enrollment manager first.

## Authorization, cost and retirement
Commercial us-east-1 standard TLS is the only qualified control/collection path here; no GovCloud/FIPS claim. Qualify the actual civilian/DoD/State classification, data owners, cross-account recommendation aggregation, region/boundary, internal DT/APL/exceptions, CDM/DoDIN applicability, SSP/ATO and cryptographic requirements BEFORE opt-in. Organization approval must cover all affected accounts and IAM/trusted-access changes; a vendor certification is not that approval.

Cost Optimization Hub metadata is not a measured estate TCO or a savings guarantee. Compute Optimizer enrollment and paid enhanced metrics remain separate choices. Use the separate preference workflow for term/payment/discount visibility and the TCO module for actual quantities, prices and cash flows.

No opt-out is exported here. Organization opt-in cannot be undone for every member simply by opting out the management account. Coordinate individual member opt-outs, trusted access and retained role/data obligations under a separately approved retirement plan. Deleting a service-linked role requires prior opt-out; removing local files or Terraform state undoes nothing. Preserve enrollment, change and verification evidence with the migration plan.

https://docs.aws.amazon.com/cost-management/latest/userguide/coh-getting-started.html
https://docs.aws.amazon.com/cost-management/latest/userguide/coh-trusted-access.html
https://docs.aws.amazon.com/cost-management/latest/userguide/cost-optimization-hub-SLR.html
`;

export const costHubEnrollmentProgram=String.raw`import argparse,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
SERVICE='cost-optimization-hub.bcm.amazonaws.com'
ROLE='AWSServiceRoleForCostOptimizationHub'
def require(condition,message):
    if not condition:raise ValueError(message)
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def sequence(value):return value if isinstance(value,list) else [value]
def execute(c,action='plan',baseline=None,confirm_account=None,session=None):
    require(c.get('region')=='us-east-1' and re.fullmatch(r'\d{12}',str(c.get('account',''))) and c.get('approved') is True,'Invalid region/account/approval')
    require(c.get('scope') in ('standalone','member','management-account','organization') and c.get('role') in ('existing','service-managed'),'Invalid scope/role handling')
    require(action in ('plan','capture','apply','verify'),'Invalid action')
    whole=c['scope']=='organization';management=c['scope'] in ('management-account','organization')
    require((c['scope']=='standalone' and c.get('organization') is None) or (c['scope']!='standalone' and re.fullmatch(r'o-[a-z0-9]{10,32}',str(c.get('organization','')))),'Invalid organization ID')
    require(not whole or c.get('organizationApproved') is True,'Organization collection/trusted access/IAM approval required')
    if action=='apply':require(confirm_account==c['account'],'Explicit controlling account confirmation required')
    session=session or boto3.Session();cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'max_attempts':0,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity()
    require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong controlling account/partition')
    org=session.client('organizations',config=cfg);iam=session.client('iam',config=cfg);hub=session.client('cost-optimization-hub',config=cfg)
    def pages(client,operation,key,token_key='nextToken',**args):
        token=None;seen=set();items=[];extras=[]
        while True:
            page=getattr(client,operation)(**args,**({token_key:token} if token else {}));items.extend(page.get(key,[]));extras.append(page);token=page.get(token_key)
            if not token:return items,extras
            require(token not in seen,'Repeated metadata token');seen.add(token)
    def state():
        try:organization=org.describe_organization().get('Organization',{})
        except ClientError as error:
            if error.response.get('Error',{}).get('Code')!='AWSOrganizationsNotInUseException':raise
            organization=None
        if c['scope']=='standalone':require(organization is None,'Account belongs to an organization; choose its actual role')
        else:
            require(isinstance(organization,dict) and organization.get('Id')==c['organization'],'Wrong organization')
            if management:require(organization.get('MasterAccountId')==c['account'],'Only actual management account may use this scope')
            else:require(organization.get('MasterAccountId')!=c['account'],'This is the management account, not a member')
            if whole:require(organization.get('FeatureSet')=='ALL','Organization opt-in requires ALL features')
        accounts={c['account']:'ACTIVE'};trusted=None
        if management:
            services,_=pages(org,'list_aws_service_access_for_organization','EnabledServicePrincipals',token_key='NextToken',MaxResults=100)
            trusted=any(s.get('ServicePrincipal')==SERVICE for s in services)
        if whole:
            members,_=pages(org,'list_accounts','Accounts',token_key='NextToken',MaxResults=20);accounts={}
            for account in members:
                account_id=account.get('Id');status=account.get('State') or account.get('Status')
                require(re.fullmatch(r'\d{12}',str(account_id)) and status in ('PENDING_ACTIVATION','ACTIVE','SUSPENDED','PENDING_CLOSURE','CLOSED'),'Unknown organization account state')
                require(account_id not in accounts,'Duplicate organization account');accounts[account_id]=status
            require(accounts.get(c['account'])=='ACTIVE','Management account absent/inactive in organization metadata')
        role=None
        try:role=iam.get_role(RoleName=ROLE).get('Role',{})
        except ClientError as error:
            if error.response.get('Error',{}).get('Code')!='NoSuchEntity':raise
        policy_hash=None
        if role is not None:
            path='/aws-service-role/'+SERVICE+'/'
            require(role.get('RoleName')==ROLE and role.get('Path')==path and role.get('Arn')=='arn:aws:iam::'+c['account']+':role'+path+ROLE,'Wrong service-linked-role identity')
            policy=role.get('AssumeRolePolicyDocument',{});policy=json.loads(policy) if isinstance(policy,str) else policy
            statements=sequence(policy.get('Statement',[]));require(bool(statements),'Missing service-linked-role trust')
            require(all(s.get('Effect')=='Allow' and s.get('Principal')=={'Service':SERVICE} and sequence(s.get('Action'))==['sts:AssumeRole'] for s in statements),'Unexpected service-linked-role trust')
            policy_hash=digest(policy)
        rows,raw=pages(hub,'list_enrollment_statuses','items',maxResults=100,includeOrganizationInfo=whole,**({} if whole else {'accountId':c['account']}))
        statuses={}
        for row in rows:
            account_id=row.get('accountId');status=row.get('status')
            require(account_id in accounts and account_id not in statuses and status in ('Active','Inactive'),'Unexpected/duplicate account enrollment metadata');statuses[account_id]=status
        flags={p['includeMemberAccounts'] for p in raw if p.get('includeMemberAccounts') is not None};require(len(flags)<=1 and all(type(f) is bool for f in flags),'Inconsistent member enrollment setting')
        return {'organization':organization.get('Id') if organization else None,'managementAccount':organization.get('MasterAccountId') if organization else None,'accountStates':dict(sorted(accounts.items())),'enrollment':dict(sorted(statuses.items())),'includeMemberAccounts':next(iter(flags)) if flags else None,'trustedAccess':trusted,'rolePresent':role is not None,'roleTrustSha256':policy_hash}
    def verify(current):
        require(current['enrollment'].get(c['account'])=='Active' and current['rolePresent'],'Enrollment/role not yet ready; inspect before retry')
        if whole:
            require(current['trustedAccess'] is True,'Organization trusted access not enabled')
            require(all(current['enrollment'].get(a)=='Active' for a,s in current['accountStates'].items() if s=='ACTIVE'),'Current active members not all enrolled; inspect propagation/scope')
            require(current['includeMemberAccounts'] is not False,'Member enrollment setting differs from organization scope')
    current=state()
    require(c['role']!='existing' or current['rolePresent'],'Existing-role mode requires the controlling-account role')
    if action=='capture':return {'configSha256':digest(c),'state':current}
    owner_active=current['enrollment'].get(c['account'])=='Active'
    change_needed=(not owner_active or not current['rolePresent']) if not whole else not(owner_active and current['rolePresent'] and current['trustedAccess'] is True and current['includeMemberAccounts'] is True and all(current['enrollment'].get(a)=='Active' for a,s in current['accountStates'].items() if s=='ACTIVE'))
    if not whole and management and change_needed:require(current['trustedAccess'] is False,'Organization integration exists; reconcile instead of changing management-account scope')
    if action=='apply':
        require(isinstance(baseline,dict) and baseline.get('configSha256')==digest(c) and baseline.get('state')==current,'Missing/foreign/stale baseline; no enrollment submitted')
        if change_needed:
            response=hub.update_enrollment_status(status='Active',includeMemberAccounts=whole)
            require(response.get('status')=='Active','Enrollment response unresolved; inspect before retry')
            current=state()
        verify(current)
    elif action=='verify':verify(current)
    return {'account':c['account'],'scope':c['scope'],'action':action,'state':current,'changeNeededAtInspection':change_needed,'currentScopeVerified':action in ('apply','verify'),'futureMemberEnrollmentSettingProven':whole and current['includeMemberAccounts'] is True,'effectiveIamOrRecommendationCoverageProven':False}
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Default read-only. Explicit enrollment can authorize collection, create service roles and enable organization trusted access.')
    group=parser.add_mutually_exclusive_group();group.add_argument('--capture',action='store_true');group.add_argument('--apply',action='store_true');group.add_argument('--verify',action='store_true');parser.add_argument('--confirm-account');args=parser.parse_args()
    root=Path(__file__).resolve().parent;c=json.loads((root/'ENROLLMENT-CONFIG.json').read_text());path=root/'ENROLLMENT-BASELINE.json';action='apply' if args.apply else 'capture' if args.capture else 'verify' if args.verify else 'plan'
    if action=='capture':require(not path.exists(),'Baseline exists; no automatic overwrite')
    result=execute(c,action,json.loads(path.read_text()) if action=='apply' else None,args.confirm_account)
    if action=='capture':
        with path.open('x',encoding='utf8') as handle:json.dump(result,handle,indent=2)
    print(json.dumps(result,indent=2))
`;
