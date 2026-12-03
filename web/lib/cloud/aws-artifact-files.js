export const artifactReportGuide=`# Artifact report metadata

This package reads the commercial Artifact report catalog, metadata for one explicit report version, or customer agreements applicable to the calling identity through us-east-1. It deploys no infrastructure and does not run Terraform. It does not download reports, request download tokens, accept terms or change account/organization agreements. CodeArtifact package repositories are a different service.

1. Review ARTIFACT-CONFIG.json, the exact querying account, operation, API region and permitted local retention. The Artifact API region is not a workload destination or an authorization decision. This recipe does not qualify GovCloud, China, classified data, service/report entitlement or an ATO.
2. Use an approved Python environment and reviewed dependencies from requirements.txt. Use the intended temporary operator credentials and existing IAM permissions: sts:GetCallerIdentity plus artifact:ListReports for catalog mode, or artifact:GetReportMetadata on the selected report/version resource. This package grants no permissions. Review account/SCP/endpoint policies and report distribution terms.
3. Explicitly run python READ-REPORTS.py --approve-metadata-retention --output a-new-local-directory. Configuration is validated before session creation. Identity is checked before Artifact reads. Pinned regional TLS/SigV4 endpoints ignore configured endpoint URL overrides; reads have bounded timeouts and one attempt. No inventory is uploaded. API errors print no raw provider detail.
4. Review REPORT-METADATA.json: observed account/region/time, request IDs, operation, exact report/version or deduplicated catalog rows, and catalogComplete. Catalog mode uses100 results per page and at most the selected page count. If catalogComplete is false, this is a partial catalog; do not treat missing entries as unavailable. Re-run with an approved higher bound up to20pages or use a reviewed console/API workflow for a larger catalog. API observations are not an atomic snapshot. Conflicting duplicate versions, repeated tokens or malformed metadata fail before report output.
5. Reconcile report name, vendor, period, version, category, status and acceptance requirements with the approved compliance review. Report metadata is evidence discovery, not the report itself or proof your workload is covered. Use a separately approved console/download workflow to read the applicable terms and retrieve the document. Metadata retention, access review and disposal follow the data owner's policy. No agreement or access change is made by this reader.

https://docs.aws.amazon.com/artifact/latest/APIReference/API_ListReports.html
https://docs.aws.amazon.com/artifact/latest/APIReference/API_GetReportMetadata.html
https://docs.aws.amazon.com/service-authorization/latest/reference/list_artifact.html

## Customer agreement visibility
Select the applicable customer-agreements operation and use existing artifact:ListCustomerAgreements permission. The same owner, retention, page-count and response-size guards apply. AGREEMENT-METADATA.json contains the returned owner/organization references, effective dates, state, type and terms metadata, activeAgreementCount and catalogComplete. The result describes what applies to this calling identity; it is not a complete organization-wide inventory, proof every member account is covered, offline-agreement evidence, historical termination audit or a workload authorization. Empty or incomplete output does not establish that no agreement exists. Retain organizational ownership as returned; an inherited agreement can belong to a management account different from the querying account.

For an agreement decision, open Artifact through the authorized account or organization administration role. Review the exact account/member scope and current agreement terms with the authorized owner. Capture that owner's decision and its evidence separately. Accepting, terminating, reactivating or enabling trusted access requires a separately authorized console/change workflow; this reader performs none of those actions. Reconcile offline agreements and organization membership changes through the responsible owner. Report-download terms are separate from account/organization agreements.
https://docs.aws.amazon.com/artifact/latest/APIReference/API_ListCustomerAgreements.html
https://docs.aws.amazon.com/artifact/latest/ug/managing-agreements.html

## Cost inputs
This metadata reader provisions no compute, disks or cloud application. It supplies no infrastructure price, contractual rate or savings estimate. Include the actual operator environment, network path and retained-evidence storage costs in the separate TCO model where applicable; use current supplier terms rather than inferring cost or entitlement from catalog visibility.
`;

export const artifactReportReader=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path

REGION='us-east-1'
ENDPOINTS={'sts':'https://sts.us-east-1.amazonaws.com','artifact':'https://artifact.us-east-1.amazonaws.com'}
def unique(pairs):
    result={}
    for key,value in pairs:
        if key in result:raise ValueError('Duplicate configuration key')
        result[key]=value
    return result
def load_config(raw):
    if len(raw)>65536:raise ValueError('Configuration exceeds64KiB')
    return validate(json.loads(raw,object_pairs_hook=unique,parse_constant=lambda value:(_ for _ in ()).throw(ValueError('Nonfinite JSON'))))
def integer(value,low,high):return type(value) is int and low<=value<=high
def validate(c):
    if not isinstance(c,dict):raise ValueError('Configuration must be an object')
    operation=c.get('operation');keys={'region','account','operation','approved'}|({'pages'} if operation in ('LIST','AGREEMENTS') else {'report','version'})
    if set(c)!=keys or c.get('region')!=REGION or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']) or c.get('approved') is not True:raise ValueError('Unapproved or unsupported configuration')
    if operation in ('LIST','AGREEMENTS'):
        if not integer(c['pages'],1,20):raise ValueError('Page bound must be1..20')
    elif operation=='METADATA':
        if not isinstance(c['report'],str) or not re.fullmatch(r'report-[A-Za-z0-9]{16}',c['report']) or not integer(c['version'],1,2147483647):raise ValueError('Use an exact report ID and version')
    else:raise ValueError('Unsupported operation')
    return dict(c)
def scalar(value):
    if isinstance(value,datetime.datetime):return value.isoformat()
    raise ValueError('Unexpected response value')
def encoded(value):return json.dumps(value,sort_keys=True,ensure_ascii=False,allow_nan=False,default=scalar,separators=(',',':')).encode('utf-8')
def report(row):
    if not isinstance(row,dict) or not isinstance(row.get('id'),str) or not re.fullmatch(r'report-[A-Za-z0-9]{16}',row['id']) or not integer(row.get('version'),1,2147483647):raise ValueError('Report identity/version missing')
    if len(encoded(row))>65536:raise ValueError('Oversized report metadata')
    return row
def agreement(row):
    if not isinstance(row,dict) or not isinstance(row.get('id'),str) or not re.fullmatch(r'customer-agreement-[A-Za-z0-9]{16}',row['id']):raise ValueError('Customer agreement identity missing')
    if row.get('state') is not None and row['state'] not in ('ACTIVE','CUSTOMER_TERMINATED','AWS_TERMINATED'):raise ValueError('Unknown customer agreement state')
    if len(encoded(row))>65536:raise ValueError('Oversized customer agreement metadata')
    return row

def collect(config,approved,session_factory=None):
    c=validate(config)
    if approved is not True:raise ValueError('Explicit metadata-retention approval required')
    import boto3
    from botocore.config import Config
    session=(session_factory or boto3.Session)()
    cfg=Config(region_name=REGION,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    def client(service):return session.client(service,region_name=REGION,endpoint_url=ENDPOINTS[service],config=cfg)
    identity=client('sts').get_caller_identity()
    if identity.get('Account')!=c['account'] or not isinstance(identity.get('Arn'),str) or not re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':[^\s]+',identity['Arn']):raise ValueError('Unexpected querying account/partition')
    api=client('artifact');requests=[];rows=[];complete=True
    def remember(response):
        if not isinstance(response,dict) or len(encoded(response))>8388608:raise ValueError('Malformed or oversized API response')
        request_id=response.get('ResponseMetadata',{}).get('RequestId')
        if isinstance(request_id,str) and len(request_id)<=256:requests.append(request_id)
    if c['operation']=='METADATA':
        response=api.get_report_metadata(reportId=c['report'],reportVersion=c['version']);remember(response);row=report(response.get('reportDetails'))
        if row['id']!=c['report'] or row['version']!=c['version']:raise ValueError('Report response does not match selected version')
        rows=[row]
    else:
        token=None;seen_tokens=set();by_id={}
        for page in range(c['pages']):
            params={'maxResults':100}
            if token:params['nextToken']=token
            response=(api.list_customer_agreements if c['operation']=='AGREEMENTS' else api.list_reports)(**params);remember(response);items=response.get('customerAgreements' if c['operation']=='AGREEMENTS' else 'reports')
            if not isinstance(items,list) or len(items)>100:raise ValueError('Malformed catalog page')
            for item in items:
                row=agreement(item) if c['operation']=='AGREEMENTS' else report(item);key=(row['id'],0 if c['operation']=='AGREEMENTS' else row['version'])
                if key in by_id and encoded(by_id[key])!=encoded(row):raise ValueError('Conflicting catalog metadata')
                by_id[key]=row
            token=response.get('nextToken')
            if token is None or token=='':break
            if not isinstance(token,str) or len(token)>2048 or token in seen_tokens:raise ValueError('Malformed or repeated catalog token')
            seen_tokens.add(token)
        complete=not bool(token);rows=[by_id[key] for key in sorted(by_id)]
    result={'scope':'artifact-report-metadata-v1','observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':c['account'],'region':REGION,'operation':c['operation'],'catalogComplete':complete if c['operation']=='LIST' else None,'reportCount':len(rows),'reports':rows,'requestIds':requests,'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'documentDownloaded':False,'agreementChanged':False}
    if c['operation']=='AGREEMENTS':
        result.update(scope='artifact-customer-agreement-metadata-v1',catalogComplete=complete,agreementCount=len(rows),activeAgreementCount=sum(row.get('state')=='ACTIVE' for row in rows),customerAgreements=rows)
        del result['reportCount'];del result['reports']
    if len(encoded(result))>8388608:raise ValueError('Report output exceeds8MiB')
    return result

def main():
    parser=argparse.ArgumentParser(description='Read Artifact report metadata; no report download or agreement change')
    parser.add_argument('--config',default='ARTIFACT-CONFIG.json');parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    source=Path(args.config)
    if source.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    config=load_config(source.read_bytes());destination=Path(args.output)
    if destination.exists():raise ValueError('Output directory already exists')
    result=collect(config,args.approve_metadata_retention);data=encoded(result)+b'\n'
    destination.mkdir(mode=0o700)
    with (destination/('AGREEMENT-METADATA.json' if config['operation']=='AGREEMENTS' else 'REPORT-METADATA.json')).open('xb') as stream:stream.write(data)
    print('Saved Artifact metadata. Catalog complete: '+str(result['catalogComplete'])+'. No document downloaded or agreement changed.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Artifact metadata read failed. Check configuration, identity, permissions and approved retention; no successful complete report is implied.')
`;
