export const stsIdentityGuide=`# Verify the existing caller identity

This package performs one regional STS GetCallerIdentity read using existing temporary credentials. It creates no infrastructure, credentials, sessions or permissions. Configure an approved federated/role session outside this package; never paste credentials or session tokens into the toolkit or config.

Prerequisites: use the toolkit IAM role/trust workflow (service aws-identity-and-access-management, resource aws_service_iam) for workload role/trust configuration, or IAM Identity Center (service aws-iam-identity-center, resource aws_service_identity_center) for approved workforce access. Existing identities should be reused. These are separate configuration workflows, not automatic STS provisioning.

1. Approve the exact account and caller ARN, including the actual assumed-role session name, and local identity metadata retention. Obtain the expected identity independently; do not accept an unexpected response by copying it back into the config. Session names change on renewed sessions: review and regenerate the expected ARN instead of using a wildcard. This scope accepts only commercial AWS assumed-role sessions, not users/root/federated-user or other partitions.
2. Use one of the four reviewed US commercial regions. Verify regional STS activation/credential validity, endpoint reachability and your actual authorization boundary. Regional endpoints reduce dependency on the global endpoint. This recipe makes no GovCloud, FIPS, validated crypto, classification, ATO, APL or application permission claim.
3. Use approved Python and boto3 from requirements.txt. Run python CHECK-IDENTITY.py --config STS-IDENTITY-CONFIG.json --output fresh-identity.json in an approved shell with an existing short-lived role credential session. The reader rejects missing session tokens; credential validity is checked by STS, not inferred from identity metadata; the SDK may refresh the approved existing credential provider chain. Credential retrieval mechanisms remain your separately approved environment.
4. The reader pins the regional STS endpoint, SigV4 and one total attempt, ignoring configured endpoint overrides. It calls GetCallerIdentity once and checks the exact account and ARN before writing a new file exclusively. Only account, caller ARN, region, observation time and identity-only/non-authorization flags are output; no UserId, credentials, tokens, response metadata or raw errors. Failure emits a generic message. Retain/delete the identity report under your approved records policy; there is no deployment or rollback resource to remove.
5. GetCallerIdentity needs no IAM permission and can succeed even when explicitly denied. A match proves only which credentials were used at that moment; it does not prove least privilege, trust/MFA/session policy, expiry horizon, application authorization, service access or migration readiness. Verify those separately and stop work on mismatch.

Official references:
- https://docs.aws.amazon.com/STS/latest/APIReference/API_GetCallerIdentity.html
- https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_enable-regions.html
- https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html
- https://docs.aws.amazon.com/singlesignon/latest/userguide/what-is.html

No price/savings is inferred. Track separately applicable identity, logging, network and operational costs in the independent TCO module.
`;
export const stsIdentityProgram=String.raw`import argparse,json,re,sys
from datetime import datetime,timezone
from pathlib import Path
import boto3
from botocore.config import Config

REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
def require(ok):
    if not ok:raise ValueError('Identity verification failed')
def unique(pairs):
    result={}
    for key,value in pairs:
        require(key not in result);result[key]=value
    return result
def validate(c):
    require(type(c) is dict and set(c)=={'region','account','principal','approved'})
    require(type(c['region']) is str and c['region'] in REGIONS and type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']) and c['approved'] is True)
    require(type(c['principal']) is str and re.fullmatch(r'arn:aws:sts::'+c['account']+r':assumed-role/[A-Za-z0-9_+=,.@-]{1,64}/[A-Za-z0-9_+=,.@-]{2,64}',c['principal']))
    return c
def load_config(file):
    with Path(file).open('rb') as stream:raw=stream.read(8193)
    require(len(raw)<=8192)
    return validate(json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in()).throw(ValueError('Invalid constant'))))
def make_client(c,session_factory=None):
    validate(c);session=(session_factory or boto3.Session)();credentials=session.get_credentials();require(credentials is not None)
    frozen=credentials.get_frozen_credentials();require(type(frozen.token) is str and bool(frozen.token) and bool(frozen.access_key) and bool(frozen.secret_key))
    cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    return session.client('sts',region_name=c['region'],endpoint_url='https://sts.'+c['region']+'.amazonaws.com',config=cfg)
def inspect_identity(c,client):
    validate(c);identity=client.get_caller_identity();require(type(identity) is dict and type(identity.get('Account')) is str and type(identity.get('Arn')) is str and identity['Account']==c['account'] and identity['Arn']==c['principal'])
    return {'account':c['account'],'principal':c['principal'],'region':c['region'],'observedAt':datetime.now(timezone.utc).isoformat(),'identityOnly':True,'authorizationProven':False}
def run(config,output,session_factory=None):
    c=load_config(config);target=Path(output);require(not target.exists());client=make_client(c,session_factory);result=inspect_identity(c,client)
    with target.open('x',encoding='utf-8') as stream:json.dump(result,stream,indent=2);stream.write('\n')
    return result
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--config',required=True);parser.add_argument('--output',required=True);args=parser.parse_args()
    try:run(args.config,args.output)
    except Exception:print('Identity verification failed; no verified identity report was produced. Review the approved configuration and credential session.',file=sys.stderr);return 1
    print('Identity-only report saved; application authorization is not established.');return 0
if __name__=='__main__':raise SystemExit(main())
`;
