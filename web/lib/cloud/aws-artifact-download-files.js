export const artifactDownloadGuide=`# Retrieve an exact Artifact report

This is a two-step PDF-only workflow. It uses the commercial Artifact API in us-east-1 and a separately selected approved US S3 document-signing region. It does not accept or modify account or organization agreements. Reports can include confidential, uniquely watermarked information and PDF attachments; use an approved viewer and protected storage. Metadata or possession of an AWS account does not establish document entitlement or workload authorization.

1. Confirm account, report ID, exact version, document-signing region and PDF size limit in ARTIFACT-DOWNLOAD-CONFIG.json. Approve the actual transfer/retention boundary and authorized terms reviewer. Install reviewed requirements with temporary operator credentials. Existing permissions must cover sts:GetCallerIdentity, artifact:GetReportMetadata, artifact:GetTermForReport and, for the second step, artifact:GetReport on the applicable report/version. This package grants none of them. Standard TLS/SigV4 only; no GovCloud/China/FIPS/classified qualification. No customer inventory is uploaded.
2. Run python RETRIEVE-REPORT.py --fetch-terms --approve-document-retention --confirm-account YOUR_ACCOUNT --output new-terms-directory. This reads current exact-version metadata and terms. It follows only a service-returned HTTPS SigV4 presigned S3 URL whose signing region matches the approved document region. Redirects and environment proxies are disabled. The download has a60-second body-transfer budget checked between reads,10-second socket timeouts and the selected size cap. Non-PDF content is rejected. No report is requested in this step.
3. Review TERMS.bin in an approved PDF viewer and record its SHA256 from TERMS-RECEIPT.json. Protect the receipt: it contains a temporary download token. Confirm report/vendor/version, terms and distribution/retention obligations with the authorized reviewer. Never treat the toolkit approval dropdown as legal acceptance. The receipt binds the exact configuration, metadata term reference and file hash and is usable for at most one hour under this recipe's local freshness rule; that is not a statement of AWS token lifetime. An expired token requires a new terms capture and review.
4. Only after authorized review, run python RETRIEVE-REPORT.py --download-report --approve-document-retention --confirm-account YOUR_ACCOUNT --terms-dir new-terms-directory --confirm-terms-sha256 REVIEWED_HASH --output new-report-directory. This is the explicit report-terms confirmation step. Configuration, receipt, local PDF bytes, freshness and entered hash are checked before credentials. Caller and current report metadata/terms reference are then checked before GetReport. The reader passes the preserved termToken only for that exact report/version and downloads the returned PDF using the same approved S3 boundary. It never calls agreement acceptance APIs. If any terms/reference/version changed, capture and review new terms.
5. Review REPORT.pdf and RECEIPT.json (account/report/version, observation time, S3 signing region, byte count and hashes). The PDF can contain attached supporting documents; include them in the authorized review. Download success does not establish report coverage, compliance or ATO. Provider/document failures print no raw URL, token or response body. A failure can leave a partial local directory; no successful receipt is implied, and an existing directory is never overwritten. Preserve prior approved evidence; do not retry by deleting it automatically. Review failure/permissions/token freshness before an explicit new attempt.

Use secure internal document sharing under the report terms and agency/data-owner rules; do not email or publicly publish confidential reports. Retention, access review, disposal, actual operator/network/storage costs and separately authorized agreements remain with the organization. No cloud infrastructure is provisioned and no price or savings is assumed.

https://docs.aws.amazon.com/artifact/latest/APIReference/API_GetTermForReport.html
https://docs.aws.amazon.com/artifact/latest/APIReference/API_GetReport.html
https://docs.aws.amazon.com/artifact/latest/ug/downloading-documents.html
`;

export const artifactDownloadProgram=String.raw`import argparse,datetime,hashlib,json,re,runpy,time,urllib.parse,urllib.request
from pathlib import Path
common=runpy.run_path(str(Path(__file__).with_name('READ-REPORTS.py')))
encoded=common['encoded']
def digest(data):return hashlib.sha256(data).hexdigest()
def validate(c):
    keys={'region','account','report','version','documentRegion','maxMiB','approved'}
    if not isinstance(c,dict) or set(c)!=keys or c.get('region')!='us-east-1' or c.get('approved') is not True:raise ValueError('Invalid document configuration')
    if not isinstance(c['account'],str) or not re.fullmatch(r'[0-9]{12}',c['account']) or not isinstance(c['report'],str) or not re.fullmatch(r'report-[A-Za-z0-9]{16}',c['report']):raise ValueError('Invalid account/report')
    if not common['integer'](c['version'],1,2147483647) or not common['integer'](c['maxMiB'],1,100) or c['documentRegion'] not in ('us-east-1','us-east-2','us-west-1','us-west-2'):raise ValueError('Invalid version/size/document region')
    return dict(c)
def read_json(path):
    if path.stat().st_size>65536:raise ValueError('Oversized configuration/receipt')
    return json.loads(path.read_bytes(),object_pairs_hook=common['unique'],parse_constant=lambda value:(_ for _ in ()).throw(ValueError('Nonfinite JSON')))
def approved_url(url,region):
    if not isinstance(url,str) or len(url)>10240 or any(ord(ch)<33 or ord(ch)>126 for ch in url):raise ValueError('Invalid document URL')
    value=urllib.parse.urlsplit(url);host=value.hostname or ''
    if value.scheme!='https' or value.username is not None or value.password is not None or value.port not in (None,443) or value.fragment:raise ValueError('Unsupported document URL')
    match=re.fullmatch(r'(?:[a-z0-9][a-z0-9.-]*\.)?s3(?:[.-](us-(?:east|west)-[12]))?\.amazonaws\.com',host)
    if not match or (match.group(1) is not None and match.group(1)!=region):raise ValueError('Document host outside approved S3 region')
    pairs=urllib.parse.parse_qsl(value.query,keep_blank_values=True,strict_parsing=True);query={}
    for key,item in pairs:
        if key in query:raise ValueError('Duplicate signed URL key')
        query[key]=item
    if query.get('X-Amz-Algorithm')!='AWS4-HMAC-SHA256' or not re.fullmatch(r'[^/\s]+/[0-9]{8}/'+re.escape(region)+r'/s3/aws4_request',query.get('X-Amz-Credential','')) or not re.fullmatch(r'[A-Fa-f0-9]{64}',query.get('X-Amz-Signature','')):raise ValueError('Document signature/region not approved')
    return url
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):raise ValueError('Document redirects are not allowed')
def fetch_pdf(url,region,limit):
    approved_url(url,region);opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect());deadline=time.monotonic()+60;parts=[];size=0
    with opener.open(urllib.request.Request(url,headers={'Accept':'application/pdf'}),timeout=10) as response:
        if response.status!=200:raise ValueError('Unexpected document response')
        length=response.headers.get('Content-Length')
        if length is not None and (not length.isdigit() or int(length)>limit):raise ValueError('Document size exceeds bound')
        while True:
            if time.monotonic()>deadline:raise ValueError('Document transfer exceeded time bound')
            chunk=response.read1(min(65536,limit-size+1))
            if not chunk:break
            parts.append(chunk);size+=len(chunk)
            if size>limit:raise ValueError('Document size exceeds bound')
    data=b''.join(parts)
    if not data.startswith(b'%PDF-'):raise ValueError('This workflow supports PDF documents only')
    return data

def validate_terms(c,directory,confirmed_hash,now=None):
    receipt=read_json(directory/'TERMS-RECEIPT.json');keys={'scope','configSha256','capturedAt','termsSha256','termToken','termArn','account','report','version'}
    if not isinstance(receipt,dict) or set(receipt)!=keys or receipt['scope']!='artifact-terms-v1' or receipt['configSha256']!=digest(encoded(c)) or receipt['account']!=c['account'] or receipt['report']!=c['report'] or not common['integer'](receipt['version'],1,2147483647) or receipt['version']!=c['version']:raise ValueError('Terms receipt does not match configuration')
    if not isinstance(confirmed_hash,str) or not re.fullmatch(r'[a-f0-9]{64}',confirmed_hash) or receipt['termsSha256']!=confirmed_hash:raise ValueError('Enter the reviewed terms SHA256')
    token=receipt['termToken']
    if not isinstance(token,str) or not re.fullmatch(r'[A-Za-z0-9_\-\s]{1,256}',token):raise ValueError('Malformed report token')
    if receipt['termArn'] is not None and (not isinstance(receipt['termArn'],str) or len(receipt['termArn'])>2048):raise ValueError('Malformed terms reference')
    captured=datetime.datetime.fromisoformat(receipt['capturedAt']);now=now or datetime.datetime.now(datetime.timezone.utc)
    if captured.tzinfo is None or not 0<=(now-captured).total_seconds()<=3600:raise ValueError('Terms capture is stale or future-dated')
    file=directory/'TERMS.bin'
    if file.stat().st_size>c['maxMiB']*1048576:raise ValueError('Oversized local terms')
    data=file.read_bytes()
    if not data.startswith(b'%PDF-') or digest(data)!=confirmed_hash:raise ValueError('Reviewed terms bytes changed')
    return receipt

def retrieve(config,action,approved,confirmed_account,output,terms_directory=None,confirmed_hash=None,session_factory=None,fetcher=None):
    c=validate(config)
    if approved is not True or confirmed_account!=c['account'] or action not in ('TERMS','REPORT'):raise ValueError('Explicit boundary/account confirmation required')
    if output.exists():raise ValueError('Use a new output directory')
    receipt=validate_terms(c,terms_directory,confirmed_hash) if action=='REPORT' and terms_directory is not None else None
    if action=='REPORT' and receipt is None:raise ValueError('Reviewed terms directory required')
    import boto3
    from botocore.config import Config
    session=(session_factory or boto3.Session)();meta=common['collect']({'region':c['region'],'account':c['account'],'operation':'METADATA','approved':True,'report':c['report'],'version':c['version']},True,lambda:session)
    detail=meta['reports'][0]
    if detail.get('state')!='PUBLISHED' or detail.get('uploadState')!='COMPLETE':raise ValueError('Report is not published/complete')
    cfg=Config(region_name='us-east-1',signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    api=session.client('artifact',region_name='us-east-1',endpoint_url=common['ENDPOINTS']['artifact'],config=cfg)
    if action=='REPORT' and detail.get('termArn')!=receipt['termArn']:raise ValueError('Terms reference changed; capture and review again')
    params={'reportId':c['report'],'reportVersion':c['version']}
    if action=='TERMS':response=api.get_term_for_report(**params)
    else:response=api.get_report(**params,termToken=receipt['termToken'])
    if not isinstance(response,dict):raise ValueError('Malformed document response')
    if action=='TERMS' and (not isinstance(response.get('termToken'),str) or not re.fullmatch(r'[A-Za-z0-9_\-\s]{1,256}',response['termToken'])):raise ValueError('Malformed report token')
    url=approved_url(response.get('documentPresignedUrl'),c['documentRegion']);data=(fetcher or fetch_pdf)(url,c['documentRegion'],c['maxMiB']*1048576)
    if not isinstance(data,bytes) or not data.startswith(b'%PDF-') or len(data)>c['maxMiB']*1048576:raise ValueError('Unsupported or oversized document')
    now=datetime.datetime.now(datetime.timezone.utc).isoformat()
    if action=='TERMS':record={'scope':'artifact-terms-v1','configSha256':digest(encoded(c)),'capturedAt':now,'termsSha256':digest(data),'termToken':response['termToken'],'termArn':detail.get('termArn'),'account':c['account'],'report':c['report'],'version':c['version']}
    else:record={'scope':'artifact-report-download-v1','configSha256':digest(encoded(c)),'downloadedAt':now,'account':c['account'],'report':c['report'],'version':c['version'],'documentRegion':c['documentRegion'],'reportSha256':digest(data),'bytes':len(data),'reviewedTermsSha256':confirmed_hash,'agreementChanged':False,'metadataRequestIds':meta['requestIds']}
    output.mkdir(mode=0o700)
    with (output/('TERMS.bin' if action=='TERMS' else 'REPORT.pdf')).open('xb') as stream:stream.write(data)
    with (output/('TERMS-RECEIPT.json' if action=='TERMS' else 'RECEIPT.json')).open('xb') as stream:stream.write(encoded(record)+b'\n')
    return record

def main():
    p=argparse.ArgumentParser(description='Separate terms capture and reviewed Artifact PDF download');group=p.add_mutually_exclusive_group(required=True);group.add_argument('--fetch-terms',action='store_true');group.add_argument('--download-report',action='store_true');p.add_argument('--config',default='ARTIFACT-DOWNLOAD-CONFIG.json');p.add_argument('--approve-document-retention',action='store_true');p.add_argument('--confirm-account',required=True);p.add_argument('--terms-dir');p.add_argument('--confirm-terms-sha256');p.add_argument('--output',required=True);args=p.parse_args()
    if args.fetch_terms and (args.terms_dir is not None or args.confirm_terms_sha256 is not None):raise ValueError('Terms capture cannot include report-confirmation arguments')
    config=validate(read_json(Path(args.config)));retrieve(config,'TERMS' if args.fetch_terms else 'REPORT',args.approve_document_retention,args.confirm_account,Path(args.output),Path(args.terms_dir) if args.terms_dir else None,args.confirm_terms_sha256)
    print('Saved report terms and receipt; no report requested.' if args.fetch_terms else 'Saved reviewed report PDF and receipt. No account/organization agreement changed.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Artifact document operation failed. Review identity, permissions, boundary, terms freshness and output; no successful receipt is implied.')
`;
