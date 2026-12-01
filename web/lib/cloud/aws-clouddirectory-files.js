export const cloudDirectoryGuide=`# Cloud Directory source discovery and migration preparation

## Read the source metadata
1. Confirm this exact account is an existing Cloud Directory customer with stored data. New-customer access closed November7,2025; end of support is July24,2027. Eligibility is not permission to export data. Record the owner, approved source account/region, metadata boundary and retention schedule.
2. Select ENABLED/DISABLED and optionally DELETED directory metadata. The API always returns names transiently; identity-only mode discards names before retaining report rows. Retaining names requires separate approval. Names and ARNs may themselves identify sensitive applications. No schema documents or directory objects are read.
3. Use approved Python3/current boto3 with sts:GetCallerIdentity and clouddirectory:ListDirectories through the approved credential chain. Run python DIRECTORIES.py --output directory-report. Terraform checks identity only; terraform apply is not the inventory operation. The script checks account/partition and returned ARN region/account, pages each selected state independently, and counts each ARN once. Conflicting rows or state changes between pages fail rather than being added together. The source can change during pagination; coordinate a stable window and repeat if necessary.
4. Review DIRECTORIES.json, DIRECTORIES.csv and DIRECTORIES.md in a fresh approved directory. They preserve caller account, query region/time, selected states, each ARN/state/creation time and optional approved names. Existing output paths are never overwritten. Missing/denied/invalid data is an error, not an empty successful discovery. Empty results do not prove a complete estate. Deleted metadata is not recoverable object data. Keep JSON lossless; import CSV account IDs as text. A local write failure may leave an incomplete directory; inspect it and rerun to a fresh path.

## Turn discovery into an application migration
5. Assign each source ARN an application owner and dependency record. Identify consumers, SDK/API calls, facets, attributes, typed links, indices, multi-parent hierarchy behavior, policies and query/consistency requirements. This service is a hierarchical application store, not Microsoft AD, LDAP or a VM inventory. The report cannot populate RVTools CPU/RAM/storage or TCO prices.
6. Obtain separate approval for schema and object extraction. Inventory applied/published schema major AND minor versions before exporting schema JSON. Listing major families alone is not a full schema backup. Schema documents, attributes, policies and links may contain sensitive application data. This initial exporter performs none of those reads and is not a data backup.
7. Choose an approved target based on application semantics: Neptune for the reviewed graph model or DynamoDB for a reviewed key/document model. Map IDs, links, facets, uniqueness, policies and query behavior explicitly; neither is a drop-in API replacement. Use their separate toolkit provisioning workflow for networks, encryption, identities and capacity. Create reviewed extraction/transformation/load code only after the source schema and target mapping are known; no universal transformation is assumed here.
8. In an approved test boundary, rehearse the mapped transfer, reconcile object/link counts and integrity against a separately captured source dataset, test application queries and permissions, and measure performance/cost. Record backup/restore and rollback before cutover. Coordinate a write freeze or an explicitly designed change-capture strategy; this metadata listing supplies neither. Cut over clients only after owner validation. Retain the source until acceptance, rollback expiry and records/disposal approval; no disable/delete operation is supplied by this workflow.

Use only the qualified US commercial east1/east2/west2 standard HTTPS lane. The endpoint reference also lists other offerings; availability does not qualify FIPS, GovCloud or a workload ATO. Record applicable civilian/DoD/State classification/handling, data owner, region/boundary/SSP/ATO, internal DT product approval/exception, CDM/DoDIN applicability and approved crypto requirements before transferring metadata. Nothing in a product name proves these approvals. Keep actual source/target/application/dual-run costs in TCO; no prices or migration savings are inferred here. No directories, schemas, objects, IAM roles, networks or subscriptions are created, altered or deleted.

https://docs.aws.amazon.com/clouddirectory/latest/developerguide/
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/API_ListDirectories.html
https://docs.aws.amazon.com/general/latest/gr/clouddirectory.html
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/API_ListPublishedSchemaArns.html
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/API_GetSchemaAsJson.html
`;
export const cloudDirectoryProgram=String.raw`import argparse,csv,datetime,html,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition,message):
    if not condition:raise ValueError(message)

def collect(c,session=None):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-2') and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('existingCustomer') is True and c.get('approved') is True,'Invalid source account/region/eligibility/approval')
    require(c.get('content') in ('identity','names') and (c['content']!='names' or c.get('namesApproved') is True),'Name retention not approved')
    states=c.get('states');require(isinstance(states,list) and states and all(isinstance(s,str) and s in ('ENABLED','DISABLED','DELETED') for s in states) and len(set(states))==len(states),'Invalid state selection')
    session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong source account/partition')
    client=session.client('clouddirectory',config=cfg);directories={};duplicates=0;queries=[]
    for state in states:
        query={'state':state,'MaxResults':100};queries.append(query);token=None;seen=set()
        while True:
            page=client.list_directories(**query,**({'NextToken':token} if token else {}));require(isinstance(page.get('Directories'),list),'Missing directory results')
            for item in page['Directories']:
                arn=item.get('DirectoryArn');actual=item.get('State');created=item.get('CreationDateTime')
                prefix='arn:aws:clouddirectory:'+c['region']+':'+c['account']+':directory/'
                require(isinstance(arn,str) and arn.startswith(prefix) and re.fullmatch(r'[A-Za-z0-9_-]+',arn[len(prefix):]),'Malformed/foreign directory ARN')
                require(actual==state,'Directory outside requested state; rerun in a stable window')
                require(isinstance(created,datetime.datetime) and created.tzinfo is not None,'Missing/invalid creation timestamp')
                row={'directoryArn':arn,'state':actual,'createdAt':created.astimezone(datetime.timezone.utc).isoformat()}
                if c['content']=='names':
                    name=item.get('Name');require(isinstance(name,str) and re.fullmatch(r'[a-zA-Z0-9._-]{1,64}',name),'Invalid approved directory name');row['name']=name
                if arn in directories:require(directories[arn]==row,'Conflicting directory metadata; rerun');duplicates+=1
                directories[arn]=row
            token=page.get('NextToken')
            if token is None or token=='':break
            require(isinstance(token,str) and token not in seen,'Invalid/repeated directory pagination token');seen.add(token)
    rows=[directories[arn] for arn in sorted(directories)]
    return {'account':c['account'],'queryRegion':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'queries':queries,'content':c['content'],'directoryCount':len(rows),'duplicateRowsIgnored':duplicates,'stateCounts':{state:sum(row['state']==state for row in rows) for state in states},'completeEstateOrDataBackupProven':False,'migrationOrPriceProven':False,'directories':rows}

def write_report(report,directory):
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    (directory/'DIRECTORIES.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
    context=['account','queryRegion','retrievedAt'];fields=['directoryArn','state','createdAt']+(['name'] if report['content']=='names' else [])
    with (directory/'DIRECTORIES.csv').open('x',encoding='utf8',newline='') as stream:
        writer=csv.DictWriter(stream,fieldnames=context+fields);writer.writeheader()
        for row in report['directories']:writer.writerow({**{k:report[k] for k in context},**row})
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    lines=['# Existing Cloud Directory source metadata','','Account: '+report['account'],'Query region: '+report['queryRegion'],'Retrieved: '+report['retrievedAt'],'Queries: '+json.dumps(report['queries'],sort_keys=True),'Saved content: '+report['content'],'Unique directories: '+str(report['directoryCount']),'State counts: '+json.dumps(report['stateCounts'],sort_keys=True),'','No complete estate, schema/object backup, migration or price proof. Deleted metadata does not restore objects.','','| '+' | '.join(fields)+' |','| '+' | '.join('---' for _ in fields)+' |']
    lines.extend('| '+' | '.join(escape(row[k]) for k in fields)+' |' for row in report['directories'])
    (directory/'DIRECTORIES.md').write_text('\n'.join(lines)+'\n',encoding='utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Existing-customer source metadata only; no schema/object reads or directory writes');parser.add_argument('--output',default='directory-report');args=parser.parse_args()
    c=json.loads((Path(__file__).resolve().parent/'DIRECTORY-CONFIG.json').read_text());require(not Path(args.output).exists(),'Use a fresh approved output directory')
    report=collect(c);write_report(report,args.output);print(json.dumps({'account':report['account'],'queryRegion':report['queryRegion'],'directoryCount':report['directoryCount'],'output':str(Path(args.output).resolve())}))
`;
