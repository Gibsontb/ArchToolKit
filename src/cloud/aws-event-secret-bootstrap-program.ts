/** First stage needs no broker/function IDs and never creates or reads credentials. */
export const EVENT_SECRET_BOOTSTRAP_PROGRAM=String.raw`#!/usr/bin/env python3
import argparse,hashlib,json,re,sys
def main():
    p=argparse.ArgumentParser(description='Prepare/create an EMPTY customer-key protected consumer-secret container after Foundation. No credential value is created or read.')
    p.add_argument('--account',required=True);p.add_argument('--region',required=True);p.add_argument('--name',required=True);p.add_argument('--kms-key-arn',required=True);p.add_argument('--action',choices=('prepare','create','inspect-empty'),default='prepare');p.add_argument('--expected-config-sha256');p.add_argument('--acknowledge-effects',action='store_true');a=p.parse_args()
    if not re.fullmatch(r'[0-9]{12}',a.account) or not re.fullmatch(r'(?:us|eu|ap|ca|sa|af|me|il|mx)-(?:east|west|north|south|central|northeast|northwest|southeast|southwest)-[1-9]',a.region) or not re.fullmatch(r'[A-Za-z0-9/_+=.@-]{1,512}',a.name) or not re.fullmatch('arn:aws:kms:'+re.escape(a.region)+':'+a.account+r':key/[a-f0-9-]{36}',a.kms_key_arn):raise ValueError('Invalid owner metadata')
    body={'account':a.account,'region':a.region,'name':a.name,'kmsKeyArn':a.kms_key_arn};h=hashlib.sha256(json.dumps(body,sort_keys=True,separators=(',',':')).encode()).hexdigest()
    if a.action=='prepare':print(json.dumps({'status':'PREPARED_EMPTY_CONTAINER_NO_NETWORK','configurationSha256':h}));return
    if a.expected_config_sha256!=h or not a.acknowledge_effects:raise ValueError('Exact prepared review required')
    import os,boto3
    from botocore.config import Config
    if os.environ.get('AWS_USE_FIPS_ENDPOINT','').lower() in ('true','1') or any(k.startswith('AWS_ENDPOINT_URL') for k in os.environ):raise ValueError('Endpoint policy outside finite standard commercial workflow')
    session=boto3.Session(region_name=a.region)
    if session.get_partition_for_region(a.region)!='aws':raise ValueError('Commercial scope required')
    cfg=Config(region_name=a.region,retries={'mode':'standard','max_attempts':3},ignore_configured_endpoint_urls=True)
    if session.client('sts',config=cfg).get_caller_identity()['Account']!=a.account:raise ValueError('Account differs')
    key=session.client('kms',config=cfg).describe_key(KeyId=a.kms_key_arn)['KeyMetadata']
    if key.get('Arn')!=a.kms_key_arn or key.get('KeyState')!='Enabled' or key.get('KeyManager')!='CUSTOMER':raise ValueError('Customer key differs')
    sm=session.client('secretsmanager',config=cfg)
    if a.action=='create':
        # No SecretString/SecretBinary: this action creates only a metadata container. Existing names fail, never update.
        result=sm.create_secret(Name=a.name,KmsKeyId=a.kms_key_arn,Description='Owner-created empty consumer credential container; no credentials or application readiness implied')
        identity=result['ARN']
    else:identity=a.name
    meta=sm.describe_secret(SecretId=identity)
    if meta.get('Name')!=a.name or meta.get('KmsKeyId')!=a.kms_key_arn or meta.get('VersionIdsToStages') or meta.get('DeletedDate') or not meta.get('ARN','').startswith('arn:aws:secretsmanager:'+a.region+':'+a.account+':secret:'):raise ValueError('Container is not the exact empty owner resource; no update/delete attempted')
    print(json.dumps({'status':'EMPTY_CONTAINER_VERIFIED','configurationSha256':h,'secretArn':meta['ARN'],'kmsKeyArn':a.kms_key_arn,'empty':True,'appInfrastructureApplied':False}))
if __name__=='__main__':
    try:main()
    except Exception:print('HELD: empty-container stage failed. Existing secret values are never read, overwritten or deleted; inspect privately before retrying.',file=sys.stderr);sys.exit(2)
`;
