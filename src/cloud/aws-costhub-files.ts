export const costHubGuide=`# Existing-account Cost Optimization Hub preferences

## What runs
PREFERENCES.py changes the three explicitly selected account preferences through the current SDK: savings estimation, member discount visibility, and recommendation commitment term/payment. Terraform in this package ONLY checks caller identity. It does not apply preferences. The pinned Terraform AWS5 provider lacks preferredCommitment; this workflow does not silently omit or reset that choice. Do not manage the same preferences simultaneously with the generic Terraform resource or another requester. Existing Terraform preference state must be reconciled by its owner before choosing this SDK workflow. Provider5.100 destroy resets its two supported settings to All/BeforeDiscounts, not a harmless local deletion.

The account must already be Active in Cost Optimization Hub. No opt-in, service-linked-role creation, trusted access, delegated administrator, member enrollment, Compute Optimizer activation, actual recommendation retrieval, resource changes, reservations or Savings Plans purchases are performed. Recommendation term/payment affects estimates; it never buys a commitment. Member visibility can disclose after-discount savings estimates and needs appropriate organization billing-owner approval. Account identity and enrollment are checked; the owner must independently verify billing-transfer and organization authority. The script cannot infer those rights from STS identity.

## Procedure
1. Record the account owner, existing enrollment/IAM permissions, current IaC ownership, billing-transfer role and approved settings. Bill-source accounts must use BeforeDiscounts and independently reconcile unused RI/SP commitments. A regular account selection is owner evidence, not an API-verified billing classification.
2. Use approved Python3 and a current boto3 with preferredCommitment support. Use an approved credential chain; no credential values belong in this package. Run python PREFERENCES.py. Default is read-only: it verifies account/enrollment and prints current versus desired preferences. No cost records, recommendation payloads or prices are fetched.
3. Run python PREFERENCES.py --capture to create BASELINE.json once. Review and retain that baseline and the change approval. The local baseline contains account/preference metadata; protect it under the same handling boundary. It is never overwritten automatically. Reconcile an old baseline through change control.
4. Optionally terraform init/validate/plan the identity-only module. It cannot apply the preference update. Review the SDK diff and coordinate a change window because the service has no compare-and-swap API.
5. After approval, run python PREFERENCES.py --apply --confirm-account <the12digitAccount>. The script verifies baseline ownership, unchanged current preferences and Active enrollment, submits ONE UpdatePreferences with ALL three selected settings, then independently rereads preferences. It does not retry a write automatically on failure. A mismatched response/read is an unresolved change requiring owner inspection, not permission for a blind retry.
6. Run python PREFERENCES.py --verify for an independent metadata check. Allow up to24hours for dashboard recommendations to reflect commitment preferences. If a chosen preference is unavailable for a recommendation, AWS may show another commitment with highest savings; it is not guaranteed purchasable capacity or realized savings.

## Data, cost and retirement
This initial workflow uses the commercial us-east-1 standard HTTPS control endpoint and stores no recommendation content. Do not infer approved FIPS or GovCloud availability. Existing Cost Optimization Hub enrollment aggregates potentially sensitive account recommendations into us-east-1; enrollment/Compute Optimizer and organization-wide data collection are separate authorized prerequisites. Qualify the actual civilian/DoD/State boundary, data classification, internal DT/APLs/exceptions, CDM/DoDIN applicability, SSP/ATO and cryptographic requirements. This package is not an authorization decision.

Estimates are not the estate TCO. Enter actual regional workload quantities, contract discounts, term/upfront cash flows, remaining commitments, operations and migration overlap in the separate TCO module. Do not transfer an estimated savings percentage into forced cloud savings. No paid enhanced Compute Optimizer metrics are enabled here.

For rollback, review BASELINE.json against current ownership and billing context, select its original values in a separately approved package, capture a new baseline, then apply and verify that change. There is no automatic reset, role deletion or opt-out. Preserve change records and reconcile dashboards before retirement. Removing these files cannot undo an applied setting.

https://docs.aws.amazon.com/cost-management/latest/userguide/coh-preferences.html
https://docs.aws.amazon.com/cost-management/latest/userguide/coh-getting-started.html
https://docs.aws.amazon.com/boto3/latest/reference/services/cost-optimization-hub/client/update_preferences.html
`;

export const costHubProgram=String.raw`import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition,message):
    if not condition:raise ValueError(message)

def preferences(value):
    mode=value.get('savingsEstimationMode');visibility=value.get('memberAccountDiscountVisibility');commitment=value.get('preferredCommitment') or {}
    require(mode in ('BeforeDiscounts','AfterDiscounts') and visibility in ('All','None'),'Invalid preference response')
    require(isinstance(commitment,dict) and not set(commitment)-{'term','paymentOption'},'Unknown commitment fields require review')
    term=commitment.get('term') or 'ThreeYears';payment=commitment.get('paymentOption') or 'AllUpfront'
    require(term in ('OneYear','ThreeYears') and payment in ('AllUpfront','PartialUpfront','NoUpfront'),'Invalid commitment values')
    return {'savingsEstimationMode':mode,'memberAccountDiscountVisibility':visibility,'preferredCommitment':{'term':term,'paymentOption':payment}}

def execute(c,action='plan',baseline=None,confirm_account=None,session=None):
    require(c.get('region')=='us-east-1' and re.fullmatch(r'\d{12}',str(c.get('account',''))) and c.get('approved') is True,'Invalid account, region or owner approval')
    require(action in ('plan','capture','apply','verify'),'Invalid action')
    require(c.get('billing') in ('regular','bill-source'),'Invalid billing context')
    desired=preferences(c['desired'])
    require(c['billing']!='bill-source' or desired['savingsEstimationMode']=='BeforeDiscounts','Bill-source accounts cannot enable AfterDiscounts')
    require(set(c['desired'])=={'savingsEstimationMode','memberAccountDiscountVisibility','preferredCommitment'},'Unexpected desired preference fields')
    if action=='apply':require(confirm_account==c['account'],'Explicit apply account confirmation required')
    session=session or boto3.Session();sdk=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':0,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong preference owner or partition')
    client=session.client('cost-optimization-hub',config=sdk)
    require('preferredCommitment' in client.meta.service_model.operation_model('UpdatePreferences').input_shape.members,'SDK lacks commitment preferences; use an approved current boto3')
    token=None;seen=set();accounts=[]
    while True:
        page=client.list_enrollment_statuses(accountId=c['account'],includeOrganizationInfo=False,maxResults=100,**({'nextToken':token} if token else {}))
        accounts.extend(page.get('items',[]));token=page.get('nextToken')
        if not token:break
        require(token not in seen,'Repeated enrollment token');seen.add(token)
    require(len(accounts)==1 and accounts[0].get('accountId')==c['account'] and accounts[0].get('status')=='Active','Exact account must already be Active; enrollment is not performed')
    current=preferences(client.get_preferences())
    if action=='capture':return {'account':c['account'],'region':c['region'],'preferences':current}
    if action=='apply':
        require(isinstance(baseline,dict) and baseline.get('account')==c['account'] and baseline.get('region')==c['region'],'Missing or foreign baseline')
        require(preferences(baseline.get('preferences',{}))==current,'Preferences changed after baseline; coordinate owner before applying')
        if current!=desired:
            response=client.update_preferences(**c['desired'])
            require(preferences(response)==desired,'Update response differs; inspect actual state before any retry')
            current=preferences(client.get_preferences())
        require(current==desired,'Stored preferences differ; inspect actual state before any retry')
    elif action=='verify':require(current==desired,'Stored preferences do not match selected settings')
    return {'account':c['account'],'action':action,'current':current,'desired':desired,'changeNeeded':current!=desired,'billingAndOrganizationAuthorityProven':False,'realizedSavingsOrRecommendationRefreshProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Existing enrolled account preferences; default read-only. No enrollment, purchases or workload changes.')
    group=parser.add_mutually_exclusive_group();group.add_argument('--capture',action='store_true');group.add_argument('--apply',action='store_true');group.add_argument('--verify',action='store_true');parser.add_argument('--confirm-account');args=parser.parse_args()
    root=Path(__file__).resolve().parent;c=json.loads((root/'COSTHUB-CONFIG.json').read_text());path=root/'BASELINE.json';action='apply' if args.apply else 'capture' if args.capture else 'verify' if args.verify else 'plan'
    if action=='capture':require(not path.exists(),'Baseline already exists; no automatic overwrite')
    baseline=json.loads(path.read_text()) if action=='apply' else None
    result=execute(c,action,baseline,args.confirm_account)
    if action=='capture':
        with path.open('x',encoding='utf8') as handle:json.dump(result,handle,indent=2)
    print(json.dumps(result,indent=2))
`;
