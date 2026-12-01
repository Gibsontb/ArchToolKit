export const codeArtifactInspection=String.raw`#!/usr/bin/env python3
"""Metadata-only empty-domain staging checks; no token, login or package transfer."""
import argparse,json
from pathlib import Path
from urllib.parse import urlsplit
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def require(ok,message):
    if not ok:raise ValueError(message)

def pages(method,key,**request):
    token=None;seen=set()
    for _ in range(1000):
        r=method(**request,**({'nextToken':token} if token else {}));yield r.get(key,[]);token=r.get('nextToken')
        if not token:return
        require(token not in seen,'Repeated artifact inventory token');seen.add(token)
    raise ValueError('Artifact inventory pagination limit exceeded')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--deployed',action='store_true');args=parser.parse_args()
    c=json.loads(Path(__file__).with_name('ARTIFACT-CONFIG.json').read_text());session=boto3.Session(region_name=c['region']);cfg=Config(use_fips_endpoint=False,retries={'mode':'standard','max_attempts':3})
    require(session.client('sts',config=cfg).get_caller_identity()['Account']==c['account'],'Wrong artifact owner account')
    k=session.client('kms',config=cfg).describe_key(KeyId=c['key'])['KeyMetadata']
    require(k.get('Arn')==c['key'] and k.get('AWSAccountId')==c['account'] and k.get('KeyManager')=='CUSTOMER' and k.get('KeyState')=='Enabled' and k.get('KeySpec')=='SYMMETRIC_DEFAULT' and k.get('KeyUsage')=='ENCRYPT_DECRYPT','Unusable customer encryption key')
    client=session.client('codeartifact',config=cfg);domain={'domain':c['domain'],'domainOwner':c['account']};repo={**domain,'repository':c['repository']}
    if not args.deployed:
        try:client.describe_domain(**domain)
        except ClientError as exc:
            if exc.response['Error']['Code']!='ResourceNotFoundException':raise
        else:raise ValueError('Domain exists; reconcile ownership/state instead of duplicating')
        print(json.dumps({'preflightMetadataVerified':True,'domainAbsent':True,'keyGrantAuthorizationProven':False,'fipsAccessQualified':False}));return
    d=client.describe_domain(**domain)['domain']
    require(d.get('arn')==c['domainArn'] and d.get('name')==c['domain'] and d.get('owner')==c['account'],'Unexpected domain identity')
    require(d.get('status')=='Active' and d.get('encryptionKey')==c['key'],'Domain not active with expected key')
    require(d.get('repositoryCount')==1 and d.get('assetSizeBytes')==0,'Staging domain not sole empty repository')
    repositories=[r for page in pages(client.list_repositories_in_domain,'repositories',**domain,maxResults=100) for r in page]
    require(len(repositories)==1 and repositories[0].get('arn')==c['repoArn'] and repositories[0].get('name')==c['repository'],'Unexpected domain repository inventory')
    r=client.describe_repository(**repo)['repository']
    require(r.get('arn')==c['repoArn'] and r.get('name')==c['repository'] and r.get('domainName')==c['domain'] and r.get('domainOwner')==c['account'] and r.get('administratorAccount')==c['account'],'Unexpected repository identity')
    require(not r.get('upstreams') and not r.get('externalConnections'),'Unexpected package upstream or public connection')
    require(not any(page for page in pages(client.list_packages,'packages',**repo,maxResults=100)),'Repository not empty')
    for method,request in [(client.get_domain_permissions_policy,domain),(client.get_repository_permissions_policy,repo)]:
        try:p=method(**request).get('policy')
        except ClientError as exc:
            if exc.response['Error']['Code']!='ResourceNotFoundException':raise
        else:require(not p,'Unexpected artifact resource policy; review effective access')
    for arn,name in [(c['domainArn'],c['domain']),(c['repoArn'],c['repository'])]:
        tags=client.list_tags_for_resource(resourceArn=arn).get('tags',[])
        require(len({t['key'] for t in tags})==len(tags) and any(t.get('key')=='Name' and t.get('value')==name for t in tags),'Artifact management tags changed')
    endpoint=client.get_repository_endpoint(**repo,format=c['format'])['repositoryEndpoint'];u=urlsplit(endpoint)
    host=c['domain']+'-'+c['account']+'.d.codeartifact.'+c['region']+'.amazonaws.com'
    require(u.scheme=='https' and u.hostname==host and not u.username and not u.password and u.port in [None,443] and not u.query and not u.fragment and u.path=='/'+c['format']+'/'+c['repository']+'/','Unexpected package endpoint')
    print(json.dumps({'emptyRepositoryMetadataVerified':True,'fipsAccessQualified':False,'networkPrivatePathProven':False,'identityAccessProven':False,'packageMigrationProven':False}))

if __name__=='__main__':main()
`;
