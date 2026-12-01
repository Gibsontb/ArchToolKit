export const taggingGuide=`# Regional tagged-resource coverage report

## Coverage and data handling
GetResources returns tagged or previously tagged resources in the selected account/region. It does NOT enumerate never-tagged resources or constitute a complete estate inventory. Previously tagged resources can appear with empty tag sets. Reconcile completeness through the service-native inventory or an appropriately qualified Resource Explorer query; do not replace RVTools totals or derive CPU/RAM/storage quantities, monthly spend or cloud savings from these resource counts.

The report defaults to resource identity plus tag keys. The API still returns tag values transiently; keys-only mode discards those values before retaining rows or writing reports. Keys and ARNs can themselves be sensitive metadata. Actual value retention requires the separate explicit owner choice and approval. AWS advises against putting PII/confidential data in tags; finding such data calls for the owner’s handling process, not automated remediation. No tag values are copied into Terraform state because its module checks caller identity only.

## Query and export
1. Select the approved account and one qualified US commercial region. This initial standard HTTPS workflow has no qualified FIPS/GovCloud path. Record the applicable civilian/DoD/State data owner, metadata location, region/boundary/SSP/ATO, internal DT/APL/exceptions and CDM/DoDIN/crypto requirements. Tags are not authorization evidence.
2. Choose optional service[:resourceType] filters. Multiple types are alternatives. Optional required tag keys are case-sensitive AND conditions with any value; this initial form takes comma-separated keys/types. It does not send contradictory ResourceARNList/pagination parameters, perform organization tag compliance analysis, create S3 reports, alter resource groups or change tags. Choose values only if their retention is approved.
3. Use approved Python3/current boto3 and an approved credential chain. Run python TAGGING-REPORT.py --output tagging-report. It checks exact STS account/partition, reads regional GetResources pages (including empty pages), counts each resource ARN once and rejects conflicting duplicates or malformed/foreign metadata. Global ARNs may omit region/account: the report preserves those blanks and records query account/region separately rather than inventing physical location or independent ownership proof.
4. The complete read must succeed before output is created. Use a fresh approved directory; existing output is not overwritten. TAGGING-REPORT.json contains the query, counts and resource records; TAGGED-RESOURCES.csv has account/query-region/time context and JSON-encoded key/value columns; TAGGING-REPORT.md summarizes coverage and each returned resource. Values are omitted in keys-only mode from all artifacts. API denial/throttling/invalid filters is an error, never an empty successful inventory.
5. Compare required-key coverage with application owners and approved cost-allocation practices. Values are not validated against business standards by this workflow. Do not infer that a tag-policy-compliant or ABAC-safe estate was proven. Pagination is not a point-in-time snapshot; re-run in a coordinated window when metadata changes.

## Operations and cost
No AWS resources or support subscriptions are purchased, and no TagResources/UntagResources/IAM/Organizations writes occur. An API-visible tag is not proof that Cost Explorer billing allocation is enabled for that tag. Keep actual billing/tag activation, prices, sizing and migration costs in their separate reviewed workflows/TCO inputs. A Resource Groups collection and the Tagging API coverage report are distinct operations even though the combined catalog offers both.

Review account IDs as text when importing CSV into spreadsheets, preserve the JSON as the lossless record and retain all reports under the approved records schedule. Coordinate any later tag corrections with the owner because tags may drive ABAC, backup, automation or billing. This exporter performs no correction or deletion. An output-write failure can leave a partial local directory; treat the run as failed, inspect it and use a fresh path after approval. Removing local files changes no AWS tag or resource.

https://docs.aws.amazon.com/resourcegroupstagging/latest/APIReference/API_GetResources.html
https://docs.aws.amazon.com/tag-editor/latest/userguide/tagging.html
https://docs.aws.amazon.com/general/latest/gr/arg.html
`;
export const taggingReportProgram=String.raw`import argparse,csv,datetime,html,json,re
from pathlib import Path
import boto3
from botocore.config import Config
def require(condition,message):
    if not condition:raise ValueError(message)
def collect(c,session=None):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-1','us-west-2') and re.fullmatch(r'\d{12}',str(c.get('account',''))) and c.get('approved') is True,'Invalid account/region/approval')
    require(c.get('content') in ('keys','values') and (c['content']!='values' or c.get('valuesApproved') is True),'Tag-value retention not approved')
    require(isinstance(c.get('types'),list) and len(c['types'])<=100 and len(c['types'])==len(set(c['types'])) and all(isinstance(v,str) and len(v)<=256 and re.fullmatch(r'[-a-z0-9]+(?::[-a-zA-Z0-9_]+)?',v) for v in c['types']),'Invalid resource type filters')
    require(isinstance(c.get('keys'),list) and len(c['keys'])<=50 and len(c['keys'])==len(set(c['keys'])) and all(isinstance(v,str) and 1<=len(v)<=128 and '\n' not in v and '\r' not in v for v in c['keys']),'Invalid tag-key filters')
    session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong resource-query account/partition')
    client=session.client('resourcegroupstaggingapi',config=cfg);query={'ResourcesPerPage':100,'IncludeComplianceDetails':False,**({'ResourceTypeFilters':c['types']} if c['types'] else {}),**({'TagFilters':[{'Key':key} for key in c['keys']]} if c['keys'] else {})}
    token=None;seen=set();resources={};duplicates=0
    while True:
        page=client.get_resources(**query,**({'PaginationToken':token} if token else {}))
        for mapping in page.get('ResourceTagMappingList',[]):
            arn=mapping.get('ResourceARN','');parts=arn.split(':',5) if isinstance(arn,str) else []
            require(len(parts)==6 and parts[0]=='arn' and parts[1]=='aws' and re.fullmatch(r'[a-z0-9-]+',parts[2]) and parts[5] and (not parts[3] or parts[3]==c['region']) and (not parts[4] or parts[4]==c['account']),'Malformed/foreign resource ARN')
            tags={}
            for tag in mapping.get('Tags',[]):
                key=tag.get('Key');value=tag.get('Value')
                require(isinstance(key,str) and 1<=len(key)<=128 and key not in tags and isinstance(value,str) and len(value)<=256,'Invalid/duplicate tag metadata');tags[key]=value
            require(set(c['keys'])<=set(tags),'Resource does not satisfy requested tag-key filters')
            require(not c['types'] or any(t.split(':',1)[0]==parts[2] for t in c['types']),'Resource outside requested service filters')
            item={'resourceArn':arn,'arnService':parts[2],'arnRegion':parts[3],'arnAccount':parts[4],'tagCount':len(tags),'tagKeys':sorted(tags),**({'tags':dict(sorted(tags.items()))} if c['content']=='values' else {})}
            if arn in resources:require(resources[arn]==item,'Conflicting resource metadata between pages; repeat the report');duplicates+=1
            resources[arn]=item
        token=page.get('PaginationToken')
        if not token:break
        require(token not in seen,'Repeated tagging pagination token');seen.add(token)
    rows=sorted(resources.values(),key=lambda item:item['resourceArn'])
    return {'account':c['account'],'queryRegion':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'query':query,'content':c['content'],'resourceCount':len(rows),'resourcesWithEmptyTags':sum(not row['tagKeys'] for row in rows),'duplicateRowsIgnored':duplicates,'completeEstateOrUntaggedCoverageProven':False,'hardwareSizingOrPriceProven':False,'resources':rows}
def write_report(report,directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    (directory/'TAGGING-REPORT.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    columns=['account','queryRegion','retrievedAt','resourceArn','arnService','arnRegion','arnAccount','tagCount','tagKeys']+(['tags'] if report['content']=='values' else [])
    with (directory/'TAGGED-RESOURCES.csv').open('x',encoding='utf8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=columns);writer.writeheader()
        for item in report['resources']:
            row={**{key:report[key] for key in ('account','queryRegion','retrievedAt')},**item};row['tagKeys']=json.dumps(item['tagKeys'],ensure_ascii=False)
            if 'tags' in item:row['tags']=json.dumps(item['tags'],ensure_ascii=False,sort_keys=True)
            writer.writerow(row)
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    lines=['# Tagged-resource coverage report','','Account: '+report['account'],'Query region: '+report['queryRegion'],'Retrieved: '+report['retrievedAt'],'Query: '+json.dumps(report['query'],sort_keys=True),'Unique resources: '+str(report['resourceCount']),'Saved content: '+report['content'],'','Tagged/previously tagged resources only. Complete estate, untagged coverage, hardware quantities and prices are not proven. ARN region/account blanks are preserved.','','| Resource ARN | Service | ARN region | Tag count | Tag keys |','| --- | --- | --- | --- | --- |']
    lines.extend('| '+' | '.join(escape(value) for value in (item['resourceArn'],item['arnService'],item['arnRegion'],item['tagCount'],json.dumps(item['tagKeys'],ensure_ascii=False)))+' |' for item in report['resources'])
    if report['content']=='values':lines.extend(['','Approved tag values are in the JSON and JSON-encoded CSV column.'])
    (directory/'TAGGING-REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf8')
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Read-only tagged-resource coverage; no tagging or resource changes');parser.add_argument('--output',default='tagging-report');args=parser.parse_args()
    root=Path(__file__).resolve().parent;c=json.loads((root/'TAGGING-CONFIG.json').read_text());require(not Path(args.output).exists(),'Output directory exists; use a new approved path')
    report=collect(c);write_report(report,args.output);print(json.dumps({'account':report['account'],'queryRegion':report['queryRegion'],'resourceCount':report['resourceCount'],'output':str(Path(args.output).resolve()),'completeEstateOrUntaggedCoverageProven':False},indent=2))
`;
