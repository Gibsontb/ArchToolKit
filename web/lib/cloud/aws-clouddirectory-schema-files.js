export const directorySchemaGuide=`# Current applied-schema snapshot for migration design

1. Use the existing-customer Cloud Directory source inventory to identify the approved directory and application owner. Supply one exact applied schema MAJOR ARN in the same account/region, including directory/ID/schema/NAME/MAJOR. This lane does not enumerate every directory, schema family, development/published schema or historical minor revision. It does not use an unversioned major family as proof of the actual current revision.
2. Obtain explicit approval for the schema document and local destination. Schema names, attribute definitions, facets, typed links and rules are application metadata; embedded strings or references can be sensitive. Approve the applicable civilian/DoD/State owner/classification/handling, source/destination boundary, SSP/ATO, internal DT product approval/exception, CDM/DoDIN applicability and approved crypto path. Do not put secrets or classified schema data into an unapproved report location. No vendor name or commercial endpoint proves authorization.
3. Use approved Python3/current boto3 and credentials with sts:GetCallerIdentity, clouddirectory:GetAppliedSchemaVersion and clouddirectory:GetSchemaAsJson scoped to the exact approved applied schema as applicable. Run python SCHEMA-SNAPSHOT.py --output schema-snapshot. Terraform verifies identity only; it neither captures nor changes the schema. Standard HTTPS east1/east2/west2 only; no FIPS/GovCloud qualification inferred.
4. The exporter checks caller/account/partition and requested ARN scope, resolves the current applied major/minor ARN, reads its JSON, checks the major still resolves to the same revision, rereads the JSON and checks the revision once more. Observed revision or document/name changes fail before output. Strict JSON rejects duplicate keys, nonfinite numbers and nonobject documents. Raw UTF-8 document bytes are preserved as SCHEMA.json; SHA-256, source/resolved ARNs, query operations, account/region/time and schema name are recorded in SNAPSHOT.json and SNAPSHOT.md. Names/references returned in the content are retained only under the explicit content approval, never silently redacted and called a valid schema.
5. Reads are not a transaction. Matching repeated reads detect some races but do not prove an atomic snapshot, immutability or complete history. Schedule a coordinated schema change freeze, preserve the original document/hash and compare it with the application owner's independent source record. No directory objects, object policies, links, index contents or binary payloads are captured. Applied revisions can age out; this export is not a restorable directory backup. Do not follow embedded sourceSchemaArn references as additional exports or execute JSON values.
6. Use the approved schema snapshot to design an explicit Neptune graph or DynamoDB key/document mapping: facets, IDs, typed-link identity/order, validation/required rules, indices, uniqueness, permissions and query/consistency semantics. Implement and review the extraction/transformation/load code and destination model separately after that mapping. This snapshot is not an executable target migration, API compatibility guarantee, capacity estimate or cost/savings calculation. Use the target provisioning workflow and actual billing/sizing inputs in their separate modules.
7. Rehearse with a separately approved object dataset, reconcile records/links and application queries, test permissions, restore and rollback, then use an approved cutover/write-freeze plan. Retain source resources through acceptance and rollback expiry; retirement needs its own records/disposal approval. No create/update/upgrade/delete/disable/detach operation or application cutover is supplied here.

Output uses a fresh directory and never overwrites an existing path. An output-write failure can leave an incomplete local set; inspect it and rerun to a fresh approved path. Retain/dispose snapshots under the approved records schedule; deleting local snapshots does not alter Cloud Directory. Existing service charges and report/execution environment costs remain actual TCO inputs. Cloud Directory is closed to new customers and reaches end of support July24,2027; it is not Microsoft AD or LDAP.

https://docs.aws.amazon.com/clouddirectory/latest/developerguide/schemas_inplaceschemaupgrade.html
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/API_GetAppliedSchemaVersion.html
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/API_GetSchemaAsJson.html
https://docs.aws.amazon.com/clouddirectory/latest/APIReference/arns.html
https://docs.aws.amazon.com/service-authorization/latest/reference/list_clouddirectory.html
`;
export const directorySchemaProgram=String.raw`import argparse,datetime,hashlib,html,json,math,re
from pathlib import Path
import boto3
from botocore.config import Config

def require(condition,message):
    if not condition:raise ValueError(message)

def strict_object(pairs):
    result={}
    for key,value in pairs:
        require(key not in result,'Duplicate JSON key in schema document');result[key]=value
    return result

def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def finite_float(value):
    result=float(value);require(math.isfinite(result),'Nonfinite JSON number');return result

def collect(c,session=None):
    require(c.get('region') in ('us-east-1','us-east-2','us-west-2') and isinstance(c.get('account'),str) and re.fullmatch(r'\d{12}',c['account']) and c.get('existingCustomer') is True and c.get('approved') is True,'Invalid source/eligibility/content approval')
    schema=c.get('schema');match=re.fullmatch(r'arn:aws:clouddirectory:([^:]+):(\d{12}):directory/([A-Za-z0-9_-]+)/schema/([A-Za-z0-9._-]{1,32})/([A-Za-z0-9._-]{1,10})',schema) if isinstance(schema,str) else None
    require(match and match[1]==c['region'] and match[2]==c['account'],'Invalid/foreign applied major schema ARN')
    session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong source account/partition')
    client=session.client('clouddirectory',config=cfg)
    def current():
        resolved=client.get_applied_schema_version(SchemaArn=schema).get('AppliedSchemaArn')
        require(isinstance(resolved,str) and (resolved==schema or (resolved.startswith(schema+'/') and re.fullmatch(r'[A-Za-z0-9._-]{1,10}',resolved[len(schema)+1:]))),'Current revision outside requested major schema')
        return resolved
    resolved=current()
    def read():
        response=client.get_schema_as_json(SchemaArn=resolved);name=response.get('Name');document=response.get('Document')
        require(name==match[4] and isinstance(document,str) and document,'Invalid/mismatched schema name/document')
        parsed=json.loads(document,object_pairs_hook=strict_object,parse_constant=reject_constant,parse_float=finite_float);require(isinstance(parsed,dict),'Schema JSON must be an object')
        return name,document
    name,document=read();require(current()==resolved,'Applied revision changed during read; repeat under a change freeze')
    require(read()==(name,document),'Schema document changed between reads; repeat under a change freeze');require(current()==resolved,'Applied revision changed during verification')
    raw=document.encode('utf8');metadata={'account':c['account'],'region':c['region'],'retrievedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'requestedMajorArn':schema,'resolvedAppliedArn':resolved,'schemaName':name,'sha256':hashlib.sha256(raw).hexdigest(),'utf8Bytes':len(raw),'queryOperations':['GetAppliedSchemaVersion','GetSchemaAsJson'],'atomicSnapshotOrCompleteHistoryProven':False,'directoryObjectBackupOrMigrationProven':False}
    return metadata,document

def write_snapshot(metadata,document,directory):
    raw=document.encode('utf8');require(hashlib.sha256(raw).hexdigest()==metadata['sha256'] and len(raw)==metadata['utf8Bytes'],'Document does not match snapshot hash/length')
    directory=Path(directory);directory.mkdir(parents=True,exist_ok=False)
    with (directory/'SCHEMA.json').open('xb') as stream:stream.write(raw)
    (directory/'SNAPSHOT.json').write_text(json.dumps(metadata,indent=2,ensure_ascii=False),encoding='utf8')
    def escape(value):return html.escape(str(value)).replace('|',r'\|').replace('\n',' ').replace('\r',' ').replace(chr(96),'&#96;')
    lines=['# Applied schema snapshot','','| Field | Value |','| --- | --- |']+['| '+escape(key)+' | '+escape(value)+' |' for key,value in metadata.items()]+['','SCHEMA.json preserves the original document. Repeated reads are not an atomic snapshot. No schema history, directory object backup, destination transformation or completed migration is proven.']
    (directory/'SNAPSHOT.md').write_text('\n'.join(lines)+'\n',encoding='utf8')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Approved current applied-schema content snapshot; no objects or writes');parser.add_argument('--output',default='schema-snapshot');args=parser.parse_args()
    c=json.loads((Path(__file__).resolve().parent/'SCHEMA-CONFIG.json').read_text());require(not Path(args.output).exists(),'Use a fresh approved output directory')
    metadata,document=collect(c);write_snapshot(metadata,document,args.output);print(json.dumps({'account':metadata['account'],'region':metadata['region'],'sha256':metadata['sha256'],'output':str(Path(args.output).resolve())}))
`;
