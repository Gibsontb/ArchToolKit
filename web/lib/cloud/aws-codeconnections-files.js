export const codeConnectionsInspection=String.raw`#!/usr/bin/env python3
"""Connection metadata only; no OAuth, source reads, UseConnection or provider mutations."""
import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(ok,message):
    if not ok:raise ValueError(message)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--connection');parser.add_argument('--available',action='store_true');args=parser.parse_args()
    require(not args.available or args.connection,'Available checks require an exact connection ARN')
    c=json.loads(Path(__file__).with_name('SOURCE-CONFIG.json').read_text());uuid=r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
    if args.connection:require(re.fullmatch(re.escape(c['prefix'])+uuid,args.connection),'Unexpected connection owner/region/modern ARN')
    session=boto3.Session(region_name=c['region']);cfg=Config(use_fips_endpoint=True,retries={'mode':'standard','max_attempts':3})
    require(session.client('sts',config=cfg).get_caller_identity()['Account']==c['account'],'Wrong connection owner account');client=session.client('codeconnections',config=cfg)
    connections=[];token=None;seen=set()
    for _ in range(1000):
        page=client.list_connections(MaxResults=100,**({'NextToken':token} if token else {}));connections.extend(page.get('Connections',[]));token=page.get('NextToken')
        if not token:break
        require(token not in seen,'Repeated connection inventory token');seen.add(token)
    else:raise ValueError('Connection inventory pagination limit exceeded')
    require(len({v['ConnectionArn'] for v in connections})==len(connections),'Duplicate connection inventory')
    for v in connections:
        owner=v.get('OwnerAccountId','');require(re.fullmatch(r'[0-9]{12}',owner),'Missing connection inventory owner')
        require(re.fullmatch(re.escape('arn:aws:')+r'(?:codeconnections|codestar-connections):'+re.escape(c['region']+':'+owner+':connection/')+uuid,v['ConnectionArn']),'Unexpected inventory ARN/owner/region')
    if not args.connection:
        require(not any(v.get('OwnerAccountId')==c['account'] and v.get('ConnectionName')==c['name'] for v in connections),'Owned connection name exists; reconcile state instead of duplicating')
        print(json.dumps({'preflightMetadataVerified':True,'ownedSameNameConnectionAbsent':True,'sharedConnectionsObserved':any(v['OwnerAccountId']!=c['account'] for v in connections),'providerAuthorizationProven':False}));return
    require(sum(v['ConnectionArn']==args.connection for v in connections)==1,'Expected connection missing from inventory')
    v=client.get_connection(ConnectionArn=args.connection)['Connection']
    require(v.get('ConnectionArn')==args.connection and v.get('OwnerAccountId')==c['account'],'Unexpected returned connection identity/owner')
    require(v.get('ConnectionName')==c['name'] and v.get('ProviderType')==c['provider'] and not v.get('HostArn'),'Connection name/provider/host mismatch')
    expected='AVAILABLE' if args.available else 'PENDING';require(v.get('ConnectionStatus')==expected,'Connection not in requested pending/available phase')
    tags=client.list_tags_for_resource(ResourceArn=args.connection).get('Tags',[])
    require(len({t['Key'] for t in tags})==len(tags) and any(t.get('Key')=='Name' and t.get('Value')==c['name'] for t in tags),'Connection management tags changed')
    print(json.dumps({'connectionMetadataVerified':True,'phase':expected,'repositoryAccessProven':False,'pipelineExecutionAuthorized':False,'providerGrantScopeProven':False}))

if __name__=='__main__':main()
`;
