export const resourceExplorerInspection=String.raw`#!/usr/bin/env python3
"""Metadata only. Search is intentionally absent: it can automatically create infrastructure."""
import argparse,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

def require(ok,message):
    if not ok:raise ValueError(message)

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--index');parser.add_argument('--view');parser.add_argument('--default-fingerprint');args=parser.parse_args()
    require(bool(args.index)==bool(args.view),'Post checks require both exact index and view ARNs')
    require(not args.default_fingerprint or args.index,'Default fingerprint is a post-apply comparison only')
    c=json.loads(Path(__file__).with_name('INDEX-CONFIG.json').read_text());uuid=r'[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
    if args.index:
        require(re.fullmatch(re.escape(c['prefix']+'index/')+uuid,args.index),'Unexpected index owner/region/ID')
        require(re.fullmatch(re.escape(c['prefix']+'view/'+c['name']+'/')+uuid,args.view),'Unexpected view owner/region/name/ID')
        require(args.default_fingerprint and re.fullmatch(r'(?:none|[a-f0-9]{64})',args.default_fingerprint),'Supply saved preflight defaultViewFingerprint')
    session=boto3.Session(region_name=c['region']);cfg=Config(use_fips_endpoint=True,retries={'mode':'standard','max_attempts':3})
    require(session.client('sts',config=cfg).get_caller_identity()['Account']==c['account'],'Wrong inventory owner account');client=session.client('resource-explorer-2',config=cfg)
    indexes=[];token=None;seen=set()
    for _ in range(1000):
        page=client.list_indexes(MaxResults=100,**({'NextToken':token} if token else {}));indexes.extend(page.get('Indexes',[]));token=page.get('NextToken')
        if not token:break
        require(token not in seen,'Repeated index pagination token');seen.add(token)
    else:raise ValueError('Index metadata pagination limit exceeded')
    require(len({i['Arn'] for i in indexes})==len(indexes),'Duplicate index inventory')
    for i in indexes:
        require(re.fullmatch(re.escape('arn:'+c['partition']+':resource-explorer-2:'+i['Region']+':'+c['account']+':index/')+uuid,i['Arn']),'Unexpected index owner/region/ID')
        require(i.get('Type')=='LOCAL','Aggregator or unexpected index type; replication requires separate authorization')
    selected=[i for i in indexes if i['Region']==c['region']]
    try:
        default=client.get_default_view().get('ViewArn')
        require(isinstance(default,str) and bool(default),'Missing default-view metadata in successful response')
    except ClientError as exc:
        if exc.response['Error']['Code']!='ResourceNotFoundException':raise
        default=None
    fingerprint=hashlib.sha256(default.encode()).hexdigest() if default else 'none'
    if not args.index:
        require(not selected,'Regional index already exists; reconcile state/ownership')
        try:client.get_index()
        except ClientError as exc:
            if exc.response['Error']['Code']!='ResourceNotFoundException':raise
        else:raise ValueError('Index already exists, including setup outside listed inventory')
        print(json.dumps({'preflightMetadataVerified':True,'regionalIndexAbsent':True,'defaultViewFingerprint':fingerprint,'accountServiceLinkedRoleReviewRequired':True,'inventoryCompletenessProven':False}));return
    require(len(selected)==1 and selected[0]['Arn']==args.index,'Selected index inventory mismatch')
    i=client.get_index()
    require(i.get('Arn')==args.index and i.get('State')=='ACTIVE' and i.get('Type')=='LOCAL','Index not exact ACTIVE LOCAL resource')
    require(not i.get('ReplicatingFrom') and not i.get('ReplicatingTo'),'Unexpected metadata replication')
    require(i.get('Tags',{}).get('Name')==c['name'],'Index management tag mismatch')
    result=client.get_view(ViewArn=args.view);v=result['View']
    require(v.get('ViewArn')==args.view and v.get('Owner')==c['account'] and v.get('Scope')==c['scope'],'Unexpected view identity/owner/scope')
    require(v.get('Filters')=={'FilterString':c['filter']} and v.get('IncludedProperties')==[{'Name':'tags'}],'View filter/properties changed')
    require(result.get('Tags',{}).get('Name')==c['name'],'View management tag mismatch')
    require(default!=args.view and fingerprint==args.default_fingerprint,'Default view changed; reconcile without automatic reassociation')
    print(json.dumps({'indexAndViewMetadataVerified':True,'defaultViewFingerprint':fingerprint,'replicationObserved':False,'inventoryCompletenessProven':False,'identityAccessProven':False,'collectionLimitedToViewFilter':False}))

if __name__=='__main__':main()
`;
