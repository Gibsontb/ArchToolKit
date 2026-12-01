export const costHubDelegateGuide=`# Delegate Cost Optimization Hub administration

## Prerequisites and grant
Run from the actual management account of the expected ALL-features organization. The selected account must be a different existing ACTIVE member, both accounts must already be Active in Cost Optimization Hub, and its organization trusted access must already be enabled. Complete enrollment first. This workflow does not create/invite accounts, create roles, opt in accounts, enable trusted access, install agents or change any preference. SDK code registers only the exact selected member for cost-optimization-hub.bcm.amazonaws.com. Terraform files ONLY verify caller identity and cannot register it.

A delegate can access organization recommendations and perform most Cost Optimization Hub actions, including preferences. It cannot change the management account’s opt-in status. Obtain organization billing/data-owner approval for this access and applicable IAM/SCP controls. A record of registration is not effective access or complete data visibility proof. The service supports one delegate per organization: a different existing delegate causes a hard stop, never silent deregistration/replacement.

## Procedure
1. Use approved Python3/current boto3 and management-account credentials through an approved chain. Run python DELEGATE.py for the default read-only plan. It verifies caller, actual organization/master identity, exact member ARN and current State (with legacy Status fallback), existing trusted access, both enrollment statuses and current service-specific delegate list. DescribeAccount can transiently return names/emails; the snapshot retains only IDs/ARN/state. AccessDenied is not absence.
2. Run python DELEGATE.py --capture once to create DELEGATE-BASELINE.json without overwriting it. Review the exact generated config and metadata snapshot against existing IaC/administration ownership. An unchanged baseline and a coordinated change window are required because registration has no compare-and-swap API.
3. After approval run python DELEGATE.py --apply --confirm-account <managementAccountId>. It rechecks prerequisites and the baseline, calls RegisterDelegatedAdministrator at most once with the exact account/service principal, with automatic write retries disabled, then independently rechecks registration. If already delegated to the same member, it performs no write. Failure/propagation mismatch requires inspection and a later verify, not automatic retries or rollback grants.
4. Run python DELEGATE.py --verify. Require the sole registered administrator to be the selected member and prerequisites still valid. Separately qualify the delegate’s actual IAM, organization view, recommendation freshness and permitted preference changes through an approved pilot. No recommendation payloads, billing records or secrets are fetched by this inspector.

## Boundaries, cost and retirement
The initial workflow uses commercial us-east-1 standard TLS for Organizations/STS/Cost Optimization Hub. No FIPS/GovCloud qualification is claimed. Approve the actual civilian/DoD/State handling, organization-wide recommendation visibility, account identities, boundary/SSP/ATO, DT/APL/exceptions and applicable CDM/DoDIN/cryptographic requirements. Registration does not grant an ATO or permission to transfer classified data across boundaries. Keep snapshots in the approved metadata boundary.

No commitments or resources are purchased. Delegate access can allow subsequent preference changes; review actual term/payment/discount settings separately. Use the separate TCO module for priced scenarios and never treat registration or an optimization estimate as guaranteed savings.

For replacement/retirement, coordinate the old delegate, revoke or reconcile its independent IAM access, preserve records, and obtain a separate owner-approved deregistration. The documented command is aws organizations deregister-delegated-administrator --account-id <oldMemberId> --service-principal cost-optimization-hub.bcm.amazonaws.com. Do not automatically execute it or assume it opts out accounts/deletes recommendation history. Confirm deregistration before capturing a fresh baseline and registering a new delegate. This package exports no deregistration or account/role deletion operation; deleting its local files changes nothing in AWS.

https://docs.aws.amazon.com/cost-management/latest/userguide/coh-delegated-admin.html
https://docs.aws.amazon.com/cost-management/latest/userguide/coh-trusted-access.html
`;
export const costHubDelegateProgram=String.raw`import argparse,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config
SERVICE='cost-optimization-hub.bcm.amazonaws.com'
def require(condition,message):
    if not condition:raise ValueError(message)
def digest(value):return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def execute(c,action='plan',baseline=None,confirm_account=None,session=None):
    require(c.get('region')=='us-east-1' and c.get('approved') is True and re.fullmatch(r'\d{12}',str(c.get('account',''))) and re.fullmatch(r'\d{12}',str(c.get('delegate',''))) and c['delegate']!=c['account'] and re.fullmatch(r'o-[a-z0-9]{10,32}',str(c.get('organization',''))),'Invalid delegate/account/organization/region/approval')
    require(action in ('plan','capture','apply','verify'),'Invalid action')
    if action=='apply':require(confirm_account==c['account'],'Explicit management account confirmation required')
    session=session or boto3.Session();cfg=Config(region_name='us-east-1',use_fips_endpoint=False,retries={'max_attempts':0,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong management account/partition')
    org=session.client('organizations',config=cfg);hub=session.client('cost-optimization-hub',config=cfg)
    def pages(client,operation,key,token_key='NextToken',**args):
        token=None;seen=set();items=[]
        while True:
            page=getattr(client,operation)(**args,**({token_key:token} if token else {}));items.extend(page.get(key,[]));token=page.get(token_key)
            if not token:return items
            require(token not in seen,'Repeated metadata token');seen.add(token)
    def state():
        organization=org.describe_organization().get('Organization',{})
        require(organization.get('Id')==c['organization'] and organization.get('MasterAccountId')==c['account'] and organization.get('FeatureSet')=='ALL','Wrong organization, management identity or feature set')
        target=org.describe_account(AccountId=c['delegate']).get('Account',{});target_state=target.get('State') or target.get('Status')
        arn='arn:aws:organizations::'+c['account']+':account/'+c['organization']+'/'+c['delegate']
        require(target.get('Id')==c['delegate'] and target.get('Arn')==arn and target_state=='ACTIVE','Member absent, foreign or inactive')
        services=pages(org,'list_aws_service_access_for_organization','EnabledServicePrincipals',MaxResults=100)
        require(any(s.get('ServicePrincipal')==SERVICE for s in services),'Cost Optimization Hub trusted access must already be enabled')
        enrollment={}
        for account_id in (c['account'],c['delegate']):
            rows=pages(hub,'list_enrollment_statuses','items',token_key='nextToken',accountId=account_id,includeOrganizationInfo=False,maxResults=100)
            require(len(rows)==1 and rows[0].get('accountId')==account_id and rows[0].get('status')=='Active','Both exact accounts must already be Active in Cost Optimization Hub');enrollment[account_id]='Active'
        admins=pages(org,'list_delegated_administrators','DelegatedAdministrators',ServicePrincipal=SERVICE,MaxResults=20)
        require(len(admins)<=1 and all(re.fullmatch(r'\d{12}',str(a.get('Id',''))) for a in admins),'Unexpected administrator metadata')
        require(not admins or (admins[0].get('Id')==c['delegate'] and admins[0].get('Arn')==arn and (admins[0].get('State') or admins[0].get('Status'))=='ACTIVE'),'Another or inactive administrator exists; no automatic replacement')
        return {'organization':c['organization'],'managementAccount':c['account'],'target':{'id':c['delegate'],'arn':arn,'state':target_state},'trustedAccess':True,'enrollment':enrollment,'administrators':[a['Id'] for a in admins]}
    current=state()
    if action=='capture':return {'configSha256':digest(c),'state':current}
    change_needed=not current['administrators']
    if action=='apply':
        require(isinstance(baseline,dict) and baseline.get('configSha256')==digest(c) and baseline.get('state')==current,'Missing/foreign/stale baseline; no registration submitted')
        if change_needed:
            org.register_delegated_administrator(AccountId=c['delegate'],ServicePrincipal=SERVICE);current=state()
        require(current['administrators']==[c['delegate']],'Registration not visible; inspect before retry')
    elif action=='verify':require(current['administrators']==[c['delegate']],'Selected member is not registered')
    return {'account':c['account'],'delegate':c['delegate'],'action':action,'state':current,'changeNeededAtInspection':change_needed,'registrationVerified':action in ('apply','verify'),'effectiveIamOrDataVisibilityProven':False}
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Default read-only; explicit registration grants Cost Optimization Hub delegated administration.')
    group=parser.add_mutually_exclusive_group();group.add_argument('--capture',action='store_true');group.add_argument('--apply',action='store_true');group.add_argument('--verify',action='store_true');parser.add_argument('--confirm-account');args=parser.parse_args()
    root=Path(__file__).resolve().parent;c=json.loads((root/'DELEGATE-CONFIG.json').read_text());path=root/'DELEGATE-BASELINE.json';action='apply' if args.apply else 'capture' if args.capture else 'verify' if args.verify else 'plan'
    if action=='capture':require(not path.exists(),'Baseline exists; no automatic overwrite')
    result=execute(c,action,json.loads(path.read_text()) if action=='apply' else None,args.confirm_account)
    if action=='capture':
        with path.open('x',encoding='utf8') as handle:json.dump(result,handle,indent=2)
    print(json.dumps(result,indent=2))
`;
