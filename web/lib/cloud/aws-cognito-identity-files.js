const configuration=String.raw`
def read_json(raw):
    import math
    if isinstance(raw,str):raw=raw.encode('utf-8')
    if not isinstance(raw,bytes) or len(raw)>65536:raise ValueError('Invalid JSON size')
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result:raise ValueError('Duplicate JSON key')
            result[key]=value
        return result
    def invalid(value):raise ValueError('Nonfinite JSON')
    def finite(value):
        number=float(value)
        if not math.isfinite(number):raise ValueError('Nonfinite JSON number')
        return number
    return json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid,parse_float=finite)

def load_configuration():
    with Path(__file__).with_name('IDENTITY-CONFIG.json').open('rb') as source:c=read_json(source.read(65537))
    keys={'region','partition','name','account','userPool','client','bucket','prefix','kms','providerName','roleName','roleArn','bucketArn'}
    if not isinstance(c,dict) or set(c)!=keys or not all(isinstance(value,str) for value in c.values()):raise ValueError('Invalid configuration shape/types')
    region,partition,account=c['region'],c['partition'],c['account']
    if region not in ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'] or partition!=('aws-us-gov' if region.startswith('us-gov-') else 'aws'):raise ValueError('Invalid region/partition')
    if not re.fullmatch(r'[0-9]{12}',account) or not re.fullmatch(r'[a-z][a-z0-9-]{1,38}[a-z0-9]',c['name']):raise ValueError('Invalid owner/name')
    if not re.fullmatch(re.escape(region)+r'_[A-Za-z0-9]{1,32}',c['userPool']) or not re.fullmatch(r'[a-z0-9]{5,128}',c['client']):raise ValueError('Invalid source pool/client')
    if not re.fullmatch(r'[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]',c['bucket']) or '..' in c['bucket'] or re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+',c['bucket']):raise ValueError('Invalid bucket')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_/-]{0,126}/',c['prefix']) or '//' in c['prefix']:raise ValueError('Invalid shared prefix')
    if not re.fullmatch(re.escape('arn:'+partition+':kms:'+region+':'+account+':key/')+r'(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})',c['kms']):raise ValueError('Invalid owned key ARN')
    derived={'providerName':'cognito-idp.'+region+'.amazonaws.com/'+c['userPool'],'roleName':c['name']+'-authenticated','roleArn':'arn:'+partition+':iam::'+account+':role/'+c['name']+'-authenticated','bucketArn':'arn:'+partition+':s3:::'+c['bucket']}
    if any(c[key]!=value for key,value in derived.items()):raise ValueError('Invalid derived identity')
    return c

def expected_policy(c):
    return {'Version':'2012-10-17','Statement':[
      {'Sid':'ReadApprovedSharedPrefix','Effect':'Allow','Action':['s3:GetObject'],'Resource':[c['bucketArn']+'/'+c['prefix']+'*']},
      {'Sid':'ListApprovedSharedPrefix','Effect':'Allow','Action':['s3:ListBucket'],'Resource':[c['bucketArn']],'Condition':{'StringLike':{'s3:prefix':[c['prefix']+'*']}}},
      {'Sid':'DecryptApprovedS3Key','Effect':'Allow','Action':['kms:Decrypt'],'Resource':[c['kms']],'Condition':{'StringEquals':{'kms:ViaService':'s3.'+c['region']+'.amazonaws.com'},'StringLike':{'kms:EncryptionContext:aws:s3:arn':[c['bucketArn'],c['bucketArn']+'/'+c['prefix']+'*']}}}]}
`;
export const cognitoIdentityInspection=String.raw`#!/usr/bin/env python3
"""Pool/role/bucket/key metadata only. No user, token, client secret, credentials or object bodies."""
import argparse,json,re,sys
from pathlib import Path
from urllib.parse import unquote
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
${configuration}
def require(ok,message):
    if not ok: raise ValueError(message)
def pages(method,**request):
    token=None;seen=set()
    for page in range(100):
        response=method(**request,**({'NextToken':token} if token else {}));yield response
        token=response.get('NextToken')
        if token is None or token=='':return
        require(isinstance(token,str) and len(token)<=2048,'Invalid pagination token')
        require(token not in seen,'Repeated service pagination token');seen.add(token)
    raise ValueError('Metadata pagination limit exceeded')
def iam_pages(method,**request):
    marker=None;seen=set()
    for page in range(100):
        response=method(**request,**({'Marker':marker} if marker else {}));yield response
        if not response.get('IsTruncated'):return
        marker=response.get('Marker');require(isinstance(marker,str) and 0<len(marker)<=2048 and marker not in seen,'Invalid/repeated IAM pagination marker');seen.add(marker)
    raise ValueError('IAM pagination limit exceeded')
def document(value): return read_json(unquote(value)) if isinstance(value,str) else value
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--identity-pool');args=parser.parse_args()
    c=load_configuration()
    if args.identity_pool:require(re.fullmatch(re.escape(c['region'])+r':[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',args.identity_pool),'Invalid exact regional identity pool ID')
    session=boto3.Session(region_name=c['region']);cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    clients={n:session.client(n,region_name=c['region'],config=cfg) for n in ['sts','cognito-idp','cognito-identity','s3','kms','iam']}
    caller=clients['sts'].get_caller_identity()
    require(caller.get('Account')==c['account'] and re.fullmatch('arn:'+c['partition']+r':(?:iam|sts)::'+c['account']+r':[^\s]+',caller.get('Arn','')),'Wrong expected source/role owner identity')
    user=clients['cognito-idp'].describe_user_pool(UserPoolId=c['userPool'])['UserPool']
    require(user.get('Id')==c['userPool'] and user.get('Arn')=='arn:'+c['partition']+':cognito-idp:'+c['region']+':'+c['account']+':userpool/'+c['userPool'],'Source user pool owner/identity mismatch')
    app_clients=[v for r in pages(clients['cognito-idp'].list_user_pool_clients,UserPoolId=c['userPool'],MaxResults=60) for v in r.get('UserPoolClients',[])]
    require(len({v['ClientId'] for v in app_clients})==len(app_clients),'Duplicate app client metadata')
    selected=[v for v in app_clients if v.get('ClientId')==c['client']];require(len(selected)==1 and selected[0].get('UserPoolId')==c['userPool'],'Exact app client is not in source user pool')
    # Public-client/no-secret and detailed auth settings require independent owner confirmation.
    s3=clients['s3'];base={'Bucket':c['bucket'],'ExpectedBucketOwner':c['account']}
    location=s3.get_bucket_location(**base).get('LocationConstraint') or 'us-east-1';require(location==c['region'],'Bucket region mismatch')
    require(s3.get_bucket_versioning(**base).get('Status')=='Enabled','Bucket versioning must be enabled')
    blocks=s3.get_public_access_block(**base)['PublicAccessBlockConfiguration'];require(all(blocks.get(k) is True for k in ['BlockPublicAcls','IgnorePublicAcls','BlockPublicPolicy','RestrictPublicBuckets']),'All bucket public-access blocks required')
    require(s3.get_bucket_ownership_controls(**base).get('OwnershipControls',{}).get('Rules')==[{'ObjectOwnership':'BucketOwnerEnforced'}],'Bucket ownership controls mismatch')
    rules=s3.get_bucket_encryption(**base)['ServerSideEncryptionConfiguration']['Rules'];require(len(rules)==1,'Expected one default encryption rule');encryption=rules[0]['ApplyServerSideEncryptionByDefault']
    require(encryption.get('SSEAlgorithm')=='aws:kms' and encryption.get('KMSMasterKeyID')==c['kms'],'Bucket default customer encryption key mismatch')
    key=clients['kms'].describe_key(KeyId=c['kms'])['KeyMetadata'];require(key.get('Arn')==c['kms'] and key.get('AWSAccountId')==c['account'] and key.get('KeyManager')=='CUSTOMER' and key.get('KeyState')=='Enabled' and key.get('KeySpec')=='SYMMETRIC_DEFAULT' and key.get('KeyUsage')=='ENCRYPT_DECRYPT','Customer key metadata mismatch')
    pools=[p for r in pages(clients['cognito-identity'].list_identity_pools,MaxResults=60) for p in r.get('IdentityPools',[])];require(len({p['IdentityPoolId'] for p in pools})==len(pools),'Duplicate identity pool inventory')
    if not args.identity_pool:
        require(not any(p.get('IdentityPoolName')==c['name'] for p in pools),'Identity pool name exists; reconcile')
        try: clients['iam'].get_role(RoleName=c['roleName'])
        except ClientError as error:require(error.response.get('Error',{}).get('Code')=='NoSuchEntity','Role lookup failed; absence not established')
        else:raise ValueError('Role name exists; reconcile rather than modify/adopt')
        print(json.dumps({'preflightMetadataVerified':True,'appClientMembershipVerified':True,'publicClientSettingsIndependentlyRequired':True,'allClientAuthenticatedUsersSharePrefix':True,'effectiveAuthorizationProven':False}));return
    selected=[p for p in pools if p['IdentityPoolId']==args.identity_pool];require(len(selected)==1 and selected[0].get('IdentityPoolName')==c['name'],'Exact account-owned identity pool inventory mismatch')
    client=clients['cognito-identity'];pool=client.describe_identity_pool(IdentityPoolId=args.identity_pool)
    require(pool.get('IdentityPoolId')==args.identity_pool and pool.get('IdentityPoolName')==c['name'] and pool.get('AllowUnauthenticatedIdentities') is False and pool.get('AllowClassicFlow') is False,'Pool identity/guest/classic flow mismatch')
    require(pool.get('CognitoIdentityProviders')==[{'ClientId':c['client'],'ProviderName':c['providerName'],'ServerSideTokenCheck':True}] and not any(pool.get(k) for k in ['SupportedLoginProviders','DeveloperProviderName','OpenIdConnectProviderARNs','SamlProviderARNs']),'Unreviewed identity providers or token-check settings')
    roles=client.get_identity_pool_roles(IdentityPoolId=args.identity_pool);require(roles.get('IdentityPoolId')==args.identity_pool and roles.get('Roles')=={'authenticated':c['roleArn']} and not roles.get('RoleMappings'),'Unreviewed role mappings/guest/alternate role')
    iam=clients['iam'];role=iam.get_role(RoleName=c['roleName'])['Role'];require(role.get('Arn')==c['roleArn'] and role.get('RoleName')==c['roleName'] and role.get('MaxSessionDuration')==3600,'Role owner/name/session bound mismatch')
    trust={'Version':'2012-10-17','Statement':[{'Effect':'Allow','Principal':{'Federated':'cognito-identity.amazonaws.com'},'Action':'sts:AssumeRoleWithWebIdentity','Condition':{'StringEquals':{'cognito-identity.amazonaws.com:aud':args.identity_pool},'ForAnyValue:StringLike':{'cognito-identity.amazonaws.com:amr':'authenticated'}}}]}
    require(document(role.get('AssumeRolePolicyDocument'))==trust,'Role trust is not exact authenticated audience')
    names=[name for r in iam_pages(iam.list_role_policies,RoleName=c['roleName'],MaxItems=1000) for name in r.get('PolicyNames',[])];require(names==['prefix-read'],'Unexpected inline role policies')
    require(not [p for r in iam_pages(iam.list_attached_role_policies,RoleName=c['roleName'],MaxItems=1000) for p in r.get('AttachedPolicies',[])],'Unexpected managed role policy')
    policy=iam.get_role_policy(RoleName=c['roleName'],PolicyName='prefix-read');expected=expected_policy(c)
    require(document(policy.get('PolicyDocument'))==expected,'Role prefix/key access policy mismatch')
    print(json.dumps({'identityPoolRoleMetadataVerified':True,'allClientAuthenticatedUsersSharePrefix':True,'publicClientSettingsIndependentlyRequired':True,'effectiveAuthorizationProven':False,'issuedCredentialRevocationProven':False,'actualObjectEncryptionProven':False,'ownerLiveFederationAndScopeTestsRequired':True},sort_keys=True))
if __name__=='__main__':
    try:main()
    except Exception:
        print('Cognito identity metadata check failed. Reconcile approved pool/client/bucket/key/role scope and read permissions; no users, tokens, credentials or object contents were requested.',file=sys.stderr);sys.exit(1)
`;

export const cognitoFederationCheck=String.raw`#!/usr/bin/env python3
"""EXPLICIT owner-approved live federation test. Never prints tokens or temporary credentials."""
import argparse,base64,getpass,json,re,subprocess,sys,time
from datetime import datetime,timezone
from pathlib import Path
import boto3
from botocore.config import Config
${configuration}
def require(ok,message):
    if not ok:raise ValueError(message)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--identity-pool',required=True);parser.add_argument('--confirm-approved-federation',action='store_true');args=parser.parse_args()
    require(args.confirm_approved_federation,'Explicit approved federation confirmation required')
    root=Path(__file__).resolve().parent;c=load_configuration()
    require(re.fullmatch(re.escape(c['region'])+r':[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',args.identity_pool),'Invalid exact regional identity pool ID')
    checked=subprocess.run([sys.executable,str(root/'INSPECT.py'),'--identity-pool',args.identity_pool],capture_output=True,text=True,timeout=300)
    require(checked.returncode==0,'Owner metadata inspection failed; no federation attempted')
    token=getpass.getpass('Approved user-pool ID token (hidden): ')
    require(len(token)<=32768 and re.fullmatch(r'[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+',token),'Invalid bounded ID-token representation')
    encoded=token.split('.')[1];claims=read_json(base64.urlsafe_b64decode(encoded+'='*((-len(encoded))%4)))
    require(isinstance(claims,dict) and type(claims.get('exp')) in (int,float) and type(claims.get('nbf',0)) in (int,float),'Invalid token time claims')
    require(claims.get('token_use')=='id' and claims.get('aud')==c['client'] and claims.get('iss')=='https://'+c['providerName'] and float(claims.get('exp',0))>time.time() and float(claims.get('nbf',0))<=time.time(),'Wrong/expired/not-yet-valid token claims')
    # Local claims checks only reject mismatches. Cognito validates the actual signature/token.
    config=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':1});session=boto3.Session(region_name=c['region']);client=session.client('cognito-identity',region_name=c['region'],config=config)
    logins={c['providerName']:token};identity=client.get_id(AccountId=c['account'],IdentityPoolId=args.identity_pool,Logins=logins)['IdentityId']
    require(re.fullmatch(re.escape(c['region'])+r':[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}',identity),'Unexpected identity ID region/format')
    response=client.get_credentials_for_identity(IdentityId=identity,Logins=logins);require(response.get('IdentityId')==identity,'Credential identity mismatch');credentials=response['Credentials']
    require(isinstance(credentials.get('Expiration'),datetime) and credentials['Expiration'].tzinfo is not None and credentials['Expiration']>datetime.now(timezone.utc),'Temporary credentials are expired or lack expiration')
    temporary=boto3.Session(region_name=c['region'],aws_access_key_id=credentials['AccessKeyId'],aws_secret_access_key=credentials['SecretKey'],aws_session_token=credentials['SessionToken'])
    caller=temporary.client('sts',region_name=c['region'],config=config).get_caller_identity();expected='arn:'+c['partition']+':sts::'+c['account']+':assumed-role/'+c['roleName']+'/'
    require(caller.get('Account')==c['account'] and caller.get('Arn','').startswith(expected) and len(caller['Arn'])>len(expected),'Federated credential role/account mismatch')
    print(json.dumps({'authenticatedRoleVerified':True,'sharedPrefixReadProven':False,'outOfScopeDenialProven':False,'credentialRevocationProven':False,'ownerApplicationAndObjectAuthorizationTestsRequired':True},sort_keys=True))
if __name__=='__main__':
    try:main()
    except Exception:
        print('Approved federation check failed. Token/credential details are suppressed; reconcile metadata, user/client authorization and temporary-role policy through the owner process.',file=sys.stderr);sys.exit(1)
`;
