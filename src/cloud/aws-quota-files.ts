import {EC2_QUOTA_PROFILES} from './aws-quota-profiles.ts';

export const quotaGuide=`# Regional EC2 family quota target

Manages an EXISTING account/region quota through Terraform. If the target exceeds the actual quota, applying can submit an increase request and may create an AWS Support case. It does not create a new quota object, launch/stop instances, buy reservations, reserve capacity, modify organizations or request another family/global quota. Coordinate the single source of management with other IaC and account owners before adoption.

## Scope and demand calculation
Choose the actual receiving commercial region/account and exact purchasing option/family group. The dropdown covers the documented regional On-Demand and Spot vCPU groups, including Standard, GPU/accelerator and memory/HPC groups where listed. Each has its own quota code. Dedicated Host counts and Capacity Blocks use different limits/units and are not covered. A listed quota group does not mean every corresponding instance type exists or has available capacity in the selected region/AZ. Preflight must find the exact quota; stop on unsupported metadata rather than substituting Standard. Do not infer a quota code from a similar human-readable name.

Calculate planned cloud vCPUs from the selected instance shapes in each account/region, existing regional usage, peak migration-wave overlap, availability/DR placement and operating headroom. RVTools allocated vCPU, physical cores, active memory or an on-premises overcommit ratio cannot by themselves set this target. Spot quota does not provide reliable capacity or interruption protection. Model spending separately; a higher quota is neither a purchase nor a spend cap.

This initial workflow qualifies four US commercial regions using documented standard HTTPS Service Quotas endpoints. No FIPS/GovCloud access is claimed. Record actual civilian/DoD/State authorization, approved region/account/boundary/SSP/ATO, applicable internal architecture/APL decisions, DoDIN/CDM requirements and transport/crypto evidence before using it. Support-request/account metadata must be appropriate for the permitted support boundary. This package does not send workload data or automate console onboarding.

## Inspect before requesting
Review account onboarding before applying: Service Quotas can create AWSServiceRoleForServiceQuotas to open Support cases on your behalf. If the role is absent, include that service-managed IAM creation in the owner-approved change, with iam:CreateServiceLinkedRole restricted to servicequotas.amazonaws.com under agency IAM controls. If IAM onboarding is not approved, stop and have the account owner establish the prerequisite separately. Do not attach broad ServiceQuotasFullAccess merely to bypass a denied request. This package declares no IAM resource or Organizations integration; that does not prevent AWS from creating the service-linked role as a request side effect. The read-only inspector does not inspect that role or prove effective IAM permissions. Preserve the role's ownership and audit evidence separately; retiring this Terraform configuration does not remove it.

With approved Python3/boto3 credentials run python INSPECT.py. It reads STS identity, actual applied quota (or the AWS default only if GetServiceQuota explicitly reports NoSuchResourceException), default metadata and paged change history. It rejects foreign/global/nonadjustable/mismatched quota metadata, concurrent PENDING/CASE_OPENED requests and approved increases not yet reflected in the applied value. AccessDenied is not a missing/default quota. Review any existing management state, previous denials and relevant AWS Support cases before a new request. If the quota is already sufficient, no increase is needed.

Run terraform init/validate/plan and review exactly the intended quota target. Current metadata guards prevent a lower target and require an adjustable regional quota. Owner-apply only after the history check; do not run competing requesters. An AWS administrator can change quota/request state between inspection and apply, so coordinate a change window and handle request conflicts without blind retries. AWS decides approval, timing and any partially approved value. Plan lead time before migration waves.

## Terraform success is not applied capacity
Pinned provider5.100 can finish immediately after submitting a request. While a request is PENDING/CASE_OPENED, its Terraform value can equal the DESIRED value rather than the actual applied quota. Request IDs can clear after APPROVED/CASE_CLOSED/DENIED. Therefore neither terraform apply success, its value output nor a status label proves the requested limit is applied. After owner approval, run python INSPECT.py --applied; only the independent actual/default quota read is used for the target check. A denied/closed request does not authorize repeated automatic re-requests; reconcile it with the owner first.

Even an applied quota does not guarantee instance-type/AZ capacity, Spot fulfillment, regional service availability, subnet addresses, ENIs, storage/IOPS, licensing, security rules or application readiness. Check those separately in landing-zone/pilot planning. Quotas are account/region controls, not placement reservations. Inventory the selected family/purchasing option and test approved pilot launches through the application migration workflow; this package exports no launch operation.

## Operations and retirement
Preserve request IDs/case evidence, actual applied-limit evidence, demand calculations and owner approvals with the migration plan. Set separately approved usage/budget monitoring; this package creates no alerts. Recheck actual values and remaining headroom before each wave and reconcile automatic AWS increases. Terraform cannot lower this quota through the increase API. Provider5.100 destroy is a local no-op for the AWS quota; it does not cancel requests, undo an approved increase or remove capacity. prevent_destroy deliberately protects the management configuration. Do not remove state or weaken protections to bypass ownership/change control. Retiring this management path requires a coordinated handoff, not an assumed AWS rollback.

https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-instance-quotas.html
https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-resource-limits.html
https://docs.aws.amazon.com/general/latest/gr/servicequotas.html
https://docs.aws.amazon.com/servicequotas/latest/userguide/request-quota-increase.html
https://docs.aws.amazon.com/awssupport/latest/user/support-app-permissions.html
https://registry.terraform.io/providers/hashicorp/aws/5.100.0/docs/resources/servicequotas_service_quota
`;

export const quotaInspection=String.raw`import argparse,json,math,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def inspect(config,applied=False,session=None):
    region,account,profile,service,code,desired=(config[k] for k in ('region','account','profile','service','code','desired'))
    profiles=${JSON.stringify(Object.fromEntries(Object.entries(EC2_QUOTA_PROFILES).map(([key,value])=>[key,value.code])))}
    if region not in ('us-east-1','us-east-2','us-west-1','us-west-2') or not re.fullmatch(r'\d{12}',account) or service!='ec2' or profiles.get(profile)!=code or type(desired) is not int or not 1<=desired<=1000000000:raise ValueError('Invalid quota scope/target')
    session=session or boto3.Session();sdk=Config(region_name=region,use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Wrong quota caller')
    client=session.client('service-quotas',config=sdk)
    def quota_value(quota):
        if quota.get('ServiceCode')!=service or quota.get('QuotaCode')!=code or quota.get('GlobalQuota') is not False or quota.get('Adjustable') is not True:raise ValueError('Mismatched/nonadjustable/global quota')
        if not re.fullmatch(r'arn:aws:servicequotas:'+region+':(?:'+account+r')?:ec2/'+code,quota.get('QuotaArn','')):raise ValueError('Wrong quota ARN scope')
        value=quota.get('Value')
        if type(value) not in (int,float) or not math.isfinite(value) or value<0:raise ValueError('Invalid quota value')
        return value
    default=client.get_aws_default_service_quota(ServiceCode=service,QuotaCode=code).get('Quota',{})
    default_value=quota_value(default)
    try:current=client.get_service_quota(ServiceCode=service,QuotaCode=code).get('Quota',{});source='applied'
    except ClientError as error:
        if error.response.get('Error',{}).get('Code')!='NoSuchResourceException':raise
        current=default;source='aws-default-no-applied-value'
    current_value=quota_value(current)
    token=None;seen=set();requests=[]
    while True:
        response=client.list_requested_service_quota_change_history_by_quota(ServiceCode=service,QuotaCode=code,MaxResults=100,**({'NextToken':token} if token else {}))
        requests.extend(response.get('RequestedQuotas',[]));token=response.get('NextToken')
        if not token:break
        if token in seen:raise ValueError('Repeated history pagination token')
        seen.add(token)
    pending=[]
    for request in requests:
        if request.get('ServiceCode')!=service or request.get('QuotaCode')!=code:raise ValueError('History returned another quota')
        status=request.get('Status')
        if status not in ('PENDING','CASE_OPENED','APPROVED','DENIED','CASE_CLOSED','NOT_APPROVED','INVALID_REQUEST'):raise ValueError('Unknown request status; owner review required')
        value=request.get('DesiredValue')
        if type(value) not in (int,float) or not math.isfinite(value) or value<0:raise ValueError('Invalid requested quota value')
        if status in ('PENDING','CASE_OPENED') or (status=='APPROVED' and value>current_value):pending.append(request)
    if applied:
        if current_value<desired:raise ValueError('Target not applied; Terraform desired value/request approval is not actual quota')
        status='target-applied-capacity-not-proven'
    elif current_value>=desired:status='already-sufficient-no-increase-needed'
    else:
        if pending:raise ValueError('Existing pending/unapplied-approved request; coordinate owner and wait')
        status='metadata-checked-owner-may-review-request'
    return {'status':status,'region':region,'profile':profile,'actualQuotaValue':current_value,'actualValueSource':source,'awsDefaultValue':default_value,'desiredTarget':desired,'historyCount':len(requests),'pendingOrUnappliedApprovedCount':len(pending),'instanceCapacityOrWorkloadReadinessProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Quota metadata only; no request, support case or instance operation')
    parser.add_argument('--applied',action='store_true');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('QUOTA-CONFIG.json').read_text()),args.applied),indent=2))
`;
