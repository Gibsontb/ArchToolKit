import {metadataAuthorizationGuide,metadataAuthorizationPython} from './aws-metadata-authorization.js';
export const controlCatalogGuide=`# Control Catalog discovery

${metadataAuthorizationGuide}

This is a read-only metadata workflow in commercial us-east-1 or AWS GovCloud us-gov-east-1/us-gov-west-1. It discovers controls, domains, objectives, common controls and framework/common/related-control mappings, or reads one exact control. It creates no infrastructure, enables no Control Tower/Config/Organizations control, assesses no workload and grants no compliance or authorization status.

1. Select the operation and expected querying account. Optional filters are exact catalog ARNs; Get details requires a control ARN. Mappings can be narrowed by one control, one common control and one mapping type. Objective/common-control queries allow one parent filter. The unfiltered controls operation preserves all returned implementations/providers rather than assuming one enforcement technology.
2. Approve the metadata query and local retention, then use the intended temporary credentials in an approved Python environment with reviewed requirements. Existing permissions need sts:GetCallerIdentity and only the selected controlcatalog action (ListControls, GetControl, ListControlMappings, ListDomains, ListObjectives or ListCommonControls). The package grants none. Run python READ-CATALOG.py --approve-evidence-retention --output a-new-local-directory. Account/partition is verified before catalog requests. The reader pins regional TLS/SigV4 endpoints, ignores configured endpoint URLs, disables automatic retries and bounds timeouts/pages/result size. No application inventory, payloads or classification data is uploaded.
3. Read CONTROL-CATALOG.json. It retains vendor control/mapping IDs, behavior, implementation, parameters, severity, framework details, regions, request IDs and query/config provenance as returned. Exact duplicate rows are counted once; conflicting repeated resource ARNs, malformed records or repeated page tokens stop the read. Different mappings for the same control are preserved. The catalog is a sequence of observations, not an atomic snapshot.
4. Each page requests100records and the selected limit is1..50pages. If more remain, resumeToken is returned and catalogComplete is false. For a separately approved continuation, enter that token in the same operation/filter configuration and use a new output directory. A resumed result is explicitly not a complete catalog from the beginning even when it reaches the final page. Reconcile observation dates, IDs, query filters and completeness when reviewing multiple batches; never add duplicate records by name.
5. For Get details, the returned global control ARN must match the input or list its regional Control Tower alias. If an alias is not confirmed, query the global ARN from List controls. GLOBAL scope can omit DeployableRegions; REGIONAL scope lists candidate deployment regions. These values are not your Control Tower governed regions, proof the control is enabled, account eligibility or workload authorization. Parameter requirements and enforcement behavior must be designed against the actual target environment.
6. Use framework mappings as evidence for a security-owner review. Confirm the applicable agency/RMF/NIST baseline, control version, implementation responsibility, data classification, boundary, internal product approvals and required exceptions with the responsible authority. A framework mapping does not establish FedRAMP, FIPS validation, DoDIN/CDM/DoS product approval, control effectiveness or an ATO. Internal/agency evidence is not fetched or invented here. Enabling controls and changing organization policies require a separate reviewed implementation and authorization.
7. Retain and dispose of results under the metadata-owner policy. A failed read implies no successful report; existing directories are never overwritten. Re-query only after reviewing identity/permissions/quota/error conditions. This reader makes no control changes to undo. Operator/network/evidence-storage charges and actual enforcement-service pricing belong in the separate TCO model; no price or savings is assumed. China and additional API regions remain outside this recipe.
8. GovCloud requires the intended separate aws-us-gov credentials and approved metadata boundary. Caller and requested/returned catalog identities must match that partition; a commercial ARN is not converted automatically. The reader pins the exact published controlcatalog.us-gov-east-1.amazonaws.com or controlcatalog.us-gov-west-1.amazonaws.com endpoint and matching regional STS. AWS lists those ordinary GovCloud service hostnames in its FIPS endpoint table; do not invent a controlcatalog-fips GovCloud hostname. The SDK FIPS flag is false because endpoints are explicitly pinned; endpoint publication is separate from validation of the operator's Python/OpenSSL cryptographic module, agency-approved configuration and workload authorization. No local test proves a live account's service access or control effectiveness.
9. Commercial us-east-1 offers STANDARD or FIPS_ENDPOINTS. The latter pins https://sts-fips.us-east-1.amazonaws.com and https://controlcatalog-fips.us-east-1.amazonaws.com together, without fallback. Omitted/default STANDARD preserves existing configuration. The commercial profile field is hidden and omitted for GovCloud; imported GovCloud configurations containing that commercial-only field are rejected. Explicit URLs keep the SDK FIPS flag false in both profiles. The report identifies the selected server endpoint profile and keeps operatorCryptoValidationProven=false. Verify the approved operator module/mode and government authorization separately.

Government endpoint references:
https://docs.aws.amazon.com/general/latest/gr/controlcatalog.html
https://aws.amazon.com/compliance/fips/
https://docs.aws.amazon.com/service-authorization/latest/reference/list_controlcatalog.html

https://docs.aws.amazon.com/controlcatalog/latest/APIReference/Welcome.html
https://docs.aws.amazon.com/controlcatalog/latest/APIReference/API_GetControl.html
https://docs.aws.amazon.com/controlcatalog/latest/APIReference/API_ListControlMappings.html
https://docs.aws.amazon.com/service-authorization/latest/reference/list_controlcatalog.html
`;

export const controlCatalogProgram=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path
${metadataAuthorizationPython}
OPS={'CONTROLS':('list_controls','Controls'),'GET':('get_control',None),'MAPPINGS':('list_control_mappings','ControlMappings'),'DOMAINS':('list_domains','Domains'),'OBJECTIVES':('list_objectives','Objectives'),'COMMON':('list_common_controls','CommonControls')}
def encoded(value):
    def date(item):
        if isinstance(item,datetime.datetime):return item.isoformat()
        raise ValueError('Unexpected metadata value')
    return json.dumps(value,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(',',':'),default=date).encode('utf-8')
def unique(pairs):
    out={}
    for key,value in pairs:
        if key in out:raise ValueError('Duplicate JSON key')
        out[key]=value
    return out
def load(raw):
    if len(raw)>65536:raise ValueError('Configuration exceeds64KiB')
    return validate(json.loads(raw,object_pairs_hook=unique,parse_constant=lambda value:(_ for _ in ()).throw(ValueError('Nonfinite JSON'))))
def partition(region):return 'aws-us-gov' if region in ('us-gov-east-1','us-gov-west-1') else 'aws'
def resource(value,kind,part='aws'):return isinstance(value,str) and len(value)<=2048 and re.fullmatch(r'arn:'+part+r':controlcatalog:::'+kind+r'/[a-z0-9]+',value) is not None
def control(value,part='aws'):
    region=r'us-gov-(?:east|west)-1' if part=='aws-us-gov' else r'(?!us-gov-|cn-|eusc-)[a-z0-9-]+'
    return isinstance(value,str) and len(value)<=2048 and re.fullmatch(r'arn:'+part+r':(?:controlcatalog:::|controltower:'+region+r'::)control/[A-Za-z0-9_-]+',value) is not None
def validate(c):
    if not isinstance(c,dict) or c.get('operation') not in OPS:raise ValueError('Invalid catalog operation')
    op=c['operation'];allowed={'region','account','operation','approved','endpointProfile','authorization'}|({'control'} if op=='GET' else {'pages','startToken'})
    allowed|={'OBJECTIVES':{'domain'},'COMMON':{'objective'},'MAPPINGS':{'control','common','mapping'}}.get(op,set())
    if set(c)-allowed or c.get('region') not in ('us-east-1','us-gov-east-1','us-gov-west-1') or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']) or c.get('approved') is not True:raise ValueError('Invalid owner/region/approval/configuration')
    part=partition(c['region'])
    if 'endpointProfile' in c and (part!='aws' or c['endpointProfile'] not in ('STANDARD','FIPS_ENDPOINTS')):raise ValueError('Invalid commercial endpoint profile')
    if op!='GET' and (type(c.get('pages')) is not int or not 1<=c['pages']<=50):raise ValueError('Use1..50whole pages')
    if 'startToken' in c and (not isinstance(c['startToken'],str) or not 1<=len(c['startToken'])<=1024):raise ValueError('Invalid resume token')
    if op=='GET' and not control(c.get('control'),part):raise ValueError('Exact control ARN required')
    if 'control' in c and not control(c['control'],part):raise ValueError('Invalid control ARN')
    for key,kind in [('domain','domain'),('objective','objective'),('common','common-control')]:
        if key in c and not resource(c[key],kind,part):raise ValueError('Invalid parent/common-control ARN')
    if op=='MAPPINGS' and c.get('mapping') not in ('ALL','FRAMEWORK','COMMON_CONTROL','RELATED_CONTROL'):raise ValueError('Invalid mapping type')
    validate_authorization(c.get('authorization'),'control-catalog',c['account'],c['region'])
    return dict(c)
def params(c):
    op=c['operation'];out={'ControlArn':c['control']} if op=='GET' else {'MaxResults':100}
    if op=='OBJECTIVES' and c.get('domain'):out['ObjectiveFilter']={'Domains':[{'Arn':c['domain']}]}
    if op=='COMMON' and c.get('objective'):out['CommonControlFilter']={'Objectives':[{'Arn':c['objective']}]}
    if op=='MAPPINGS':
        f={}
        for source,target in [('control','ControlArns'),('common','CommonControlArns')]:
            if c.get(source):f[target]=[c[source]]
        if c['mapping']!='ALL':f['MappingTypes']=[c['mapping']]
        if f:out['Filter']=f
    return out
def row_key(row,op,part='aws'):
    if not isinstance(row,dict) or len(encoded(row))>65536:raise ValueError('Invalid or oversized catalog record')
    if op=='MAPPINGS':
        if not control(row.get('ControlArn'),part) or row.get('MappingType') not in ('FRAMEWORK','COMMON_CONTROL','RELATED_CONTROL') or not isinstance(row.get('Mapping'),dict):raise ValueError('Invalid mapping record')
        branch={'FRAMEWORK':'Framework','COMMON_CONTROL':'CommonControl','RELATED_CONTROL':'RelatedControl'}[row['MappingType']];mapping=row['Mapping']
        if set(mapping)!={branch} or not isinstance(mapping[branch],dict):raise ValueError('Mapping payload does not match mapping type')
        detail=mapping[branch]
        if branch=='Framework' and not all(isinstance(detail.get(key),str) and detail[key].strip() for key in ('Name','Item')):raise ValueError('Missing framework name/item')
        if branch=='CommonControl' and not resource(detail.get('CommonControlArn'),'common-control',part):raise ValueError('Missing common-control mapping identity')
        if branch=='RelatedControl' and (not isinstance(detail.get('RelationType'),str) or not detail['RelationType'].strip() or 'ControlArn' in detail and not control(detail['ControlArn'],part)):raise ValueError('Missing related-control relationship')
        return hashlib.sha256(encoded(row)).hexdigest()
    kind={'DOMAINS':'domain','OBJECTIVES':'objective','COMMON':'common-control'}.get(op,'control')
    if kind=='control':valid=control(row.get('Arn'),part)
    else:valid=resource(row.get('Arn'),kind,part)
    if not valid:raise ValueError('Missing catalog resource identity')
    return row['Arn']

def check_catalog_partition(value,part):
    if isinstance(value,str) and re.match(r'^arn:[^:]+:(?:controlcatalog|controltower):',value) and not value.startswith('arn:'+part+':'):raise ValueError('Cross-partition catalog metadata')
    if isinstance(value,dict):
        for child in value.values():check_catalog_partition(child,part)
    elif isinstance(value,list):
        for child in value:check_catalog_partition(child,part)
def collect(config,approved,session_factory=None):
    c=validate(config)
    if approved is not True:raise ValueError('Explicit evidence-retention approval required')
    import boto3
    from botocore.config import Config
    region=c['region'];part=partition(region);profile=c.get('endpointProfile','STANDARD');suffix='-fips' if part=='aws' and profile=='FIPS_ENDPOINTS' else ''
    session=(session_factory or boto3.Session)();cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    def client(name):return session.client(name,region_name=region,endpoint_url='https://'+name+suffix+'.'+region+'.amazonaws.com',config=cfg)
    caller=client('sts').get_caller_identity()
    if caller.get('Account')!=c['account'] or not isinstance(caller.get('Arn'),str) or not re.fullmatch(r'arn:'+part+r':(?:iam|sts)::'+c['account']+r':[^\s]+',caller['Arn']):raise ValueError('Unexpected querying identity/partition')
    api=client('controlcatalog');method,result_key=OPS[c['operation']];base=params(c);token=c.get('startToken');seen_tokens={token} if token else set();rows={};requests=[];bytes_total=0
    for page in range(1 if c['operation']=='GET' else c['pages']):
        request=dict(base)
        if token:request['NextToken']=token
        response=getattr(api,method)(**request)
        if not isinstance(response,dict) or len(encoded(response))>8388608:raise ValueError('Malformed or oversized catalog response')
        request_id=response.get('ResponseMetadata',{}).get('RequestId')
        if isinstance(request_id,str) and len(request_id)<=256:requests.append(request_id)
        items=[{key:value for key,value in response.items() if key!='ResponseMetadata'}] if result_key is None else response.get(result_key)
        if not isinstance(items,list) or len(items)>100:raise ValueError('Malformed catalog page')
        for row in items:
            check_catalog_partition(row,part);key=row_key(row,c['operation'],part);raw=encoded(row)
            if key in rows and encoded(rows[key])!=raw:raise ValueError('Conflicting resource metadata')
            if key not in rows:
                bytes_total+=len(raw)
                if bytes_total>16777216:raise ValueError('Catalog result exceeds16MiB')
                rows[key]=row
        if c['operation']=='GET':
            item=items[0]
            aliases=item.get('Aliases',[])
            if not isinstance(aliases,list) or not all(isinstance(alias,str) for alias in aliases):raise ValueError('Malformed control aliases')
            if part=='aws-us-gov' and not all(control(alias,part) for alias in aliases):raise ValueError('Malformed GovCloud control alias')
            if item.get('Arn')!=c['control'] and c['control'] not in aliases:raise ValueError('Returned control does not confirm selected ARN/alias')
            scope=item.get('RegionConfiguration',{}).get('Scope')
            if scope not in ('GLOBAL','REGIONAL'):raise ValueError('Missing regional scope metadata')
        token=response.get('NextToken')
        if token is None or token=='':break
        if not isinstance(token,str) or len(token)>1024 or token in seen_tokens:raise ValueError('Malformed or repeated page token')
        seen_tokens.add(token)
    result={'scope':'control-catalog-metadata-v1','observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':c['account'],'region':c['region'],'partition':part,'apiEndpoint':'https://controlcatalog'+suffix+'.'+region+'.amazonaws.com','serviceEndpointProfile':'AWS_PUBLISHED_GOVCLOUD_FIPS_SERVICE_ENDPOINT' if part=='aws-us-gov' else 'AWS_PUBLISHED_COMMERCIAL_FIPS_SERVER_ENDPOINTS' if profile=='FIPS_ENDPOINTS' else 'COMMERCIAL_STANDARD','operatorCryptoValidationProven':False,'operation':c['operation'],'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'startedFromBeginning':not bool(c.get('startToken')),'pageTraversalComplete':not bool(token),'catalogComplete':not bool(token) and not bool(c.get('startToken')),'resumeToken':token or None,'recordCount':len(rows),'records':list(rows.values()),'requestIds':requests,'controlsEnabled':False,'workloadAssessed':False,'authorizationGranted':False}
    result['authorizationEvidence']=authorization_evidence(c)
    if len(encoded(result))>16777216:raise ValueError('Catalog output exceeds16MiB')
    return result

def main():
    p=argparse.ArgumentParser(description='Read Control Catalog metadata without enabling controls');p.add_argument('--config',default='CATALOG-CONFIG.json');p.add_argument('--approve-evidence-retention',action='store_true');p.add_argument('--output',required=True);a=p.parse_args();source=Path(a.config)
    if source.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    c=load(source.read_bytes());destination=Path(a.output)
    if destination.exists():raise ValueError('Use a new output directory')
    result=collect(c,a.approve_evidence_retention);data=encoded(result)+b'\n';destination.mkdir(mode=0o700)
    with (destination/'CONTROL-CATALOG.json').open('xb') as stream:stream.write(data)
    print('Saved catalog metadata. Complete from beginning: '+str(result['catalogComplete'])+'. No controls enabled or authorization granted.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Catalog read failed. Review configuration, identity, permissions and retention; no complete successful report is implied.')
`;
