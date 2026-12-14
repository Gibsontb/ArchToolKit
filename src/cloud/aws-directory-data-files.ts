import {metadataAuthorizationGuide,metadataAuthorizationPython} from './aws-metadata-authorization.ts';
export const directoryDataGuide=`# Existing Managed Microsoft AD read-only inventory

${metadataAuthorizationGuide}

This recipe lists users, groups, direct members of one group, or groups for one member in an existing owned AWS Managed Microsoft AD directory. It supports the four reviewed US commercial regions only. It does not create directories, enable data access, change a user/group/password/membership, inspect passwords, enumerate trusted realms or perform identity migration.

1. Confirm the actual directory owner/account, primary region and directory ID. Approve directory data reads and local retention with the identity/data owner; names, account state, SIDs and group relationships can be sensitive. Use temporary credentials with existing sts:GetCallerIdentity, ds:DescribeDirectories, ds:DescribeDirectoryDataAccess and the selected ds-data listing permission on the actual directory. The package grants no permissions. Directory-data authorization is separate from downstream WorkSpaces, WorkMail or application access.
2. Review DIRECTORY-DATA-CONFIG.json and install the reviewed requirements in an approved Python environment. Explicitly run python READ-DIRECTORY.py --approve-directory-data-retention --output a-new-local-directory. Configuration and the operator retention flag are checked before credentials. Caller account/commercial partition is verified before directory reads. The regional DS API must return exactly the selected owned Active MicrosoftAD directory; shared/Connector/SimpleAD/hybrid types are excluded. If RegionsInfo is present, its PrimaryRegion must match. A single-region directory is resolved through the selected regional DS endpoint. DescribeDirectoryDataAccess must return Enabled; the script never enables it automatically.
3. The directory's own Name supplies the Realm. Membership calls also pin MemberRealm to that same directory domain. Inspect returned DirectoryId/Realm/MemberRealm and exact SID/SAM associations; a foreign or mismatched response stops output. MEMBERS requests direct group members only: this is not recursive transitive membership or an effective-entitlement/access assessment. GROUPS_FOR_MEMBER returns the API's group membership view, not a complete identity migration or permission proof. Separate trusted-domain/cross-account/shared-directory workflows require explicit scope and qualification.
4. DIRECTORY-DATA.json retains the selected operation, requested local principal, directory eligibility summary, local realm, exact returned rows, request IDs, query/config hash, observation time and completeness. The reader requests100records per page, caps reads at1..50pages, counts exact duplicate SIDs once and rejects conflicting repeated SID metadata or repeated pagination tokens. If a token remains, complete is false; missing rows are not absent users/groups. The report is a sequence of observations, not an atomic AD snapshot, backup, restore package or complete security audit. Reconcile a larger authorized export through an approved directory administration workflow rather than treating the bounded prefix as complete.
5. Use the output to plan identity/application dependencies and owner-approved reconciliation. Preserve SID/name provenance and membership semantics; do not recreate users or copy memberships solely by display name. Test login/application authorization and rollback through the separately approved target identity workflow. No passwords or secrets are exported by these list APIs and this recipe performs no directory writes to roll back. Review API errors, permissions, status and data access with the directory owner before retrying; existing output directories are never overwritten. A failure implies no complete successful report.
6. Clients use one consistent regional TLS/SigV4 endpoint profile, ignore configured endpoint URL overrides, disable automatic retries and bound timeouts/response sizes. STANDARD preserves existing regional endpoints. FIPS_ENDPOINTS pins the published sts-fips, ds-fips and ds-data-fips hostnames in the same selected US commercial region, with no mixed-profile fallback. The SDK FIPS flag stays false because the exact approved URLs are supplied explicitly. Published server endpoints do not establish that the operator's Python/OpenSSL cryptographic module or operating mode is validated. Verify that environment, IAM/service availability and applicable architecture/product approvals independently. No data is uploaded to another service. Protect retained directory metadata under agency classification, privacy, retention and disposal rules. Existing directory, operator environment, network and retained-evidence costs remain separate TCO inputs; no price or savings is invented.
7. AWS explicitly documents that Directory Service Data API is unavailable in GovCloud. This restriction applies to this reader API; ordinary GovCloud Directory Service and approved Active Directory administration are separate capabilities. GovCloud, China and trusted-realm queries are rejected by this recipe. No endpoint choice establishes an ATO, internal product approval, effective access or completed identity migration.

https://docs.aws.amazon.com/directoryservice/latest/admin-guide/regions.html
https://docs.aws.amazon.com/directoryservice/latest/admin-guide/ms_ad_getting_started_directory_service_data.html
https://docs.aws.amazon.com/directoryservice/latest/devguide/API_DescribeDirectoryDataAccess.html
https://docs.aws.amazon.com/directoryservicedata/latest/DirectoryServiceDataAPIReference/API_ListUsers.html
https://docs.aws.amazon.com/directoryservicedata/latest/DirectoryServiceDataAPIReference/API_ListGroupsForMember.html
https://docs.aws.amazon.com/general/latest/gr/ds_region.html
https://docs.aws.amazon.com/general/latest/gr/sts.html
https://docs.aws.amazon.com/govcloud-us/latest/UserGuide/govcloud-ds.html
`;

export const directoryDataProgram=String.raw`import argparse,datetime,hashlib,json,re
from pathlib import Path
${metadataAuthorizationPython}
REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
OPS={'USERS':('list_users','Users'),'GROUPS':('list_groups','Groups'),'MEMBERS':('list_group_members','Members'),'GROUPS_FOR_MEMBER':('list_groups_for_member','Groups')}
def encoded(value):
    def date(item):
        if isinstance(item,datetime.datetime):return item.isoformat()
        raise ValueError('Unexpected response value')
    return json.dumps(value,sort_keys=True,ensure_ascii=False,allow_nan=False,separators=(',',':'),default=date).encode('utf-8')
def unique(pairs):
    out={}
    for key,value in pairs:
        if key in out:raise ValueError('Duplicate JSON key')
        out[key]=value
    return out
def sam(value,limit):return isinstance(value,str) and 1<=len(value)<=limit and value==value.strip() and re.search(r'[\x00-\x1f\x7f:;|=+"*?<>/\\,\[\]@]',value) is None
def validate(c):
    if not isinstance(c,dict) or not isinstance(c.get('operation'),str) or c['operation'] not in OPS:raise ValueError('Invalid directory operation')
    membership=c['operation'] in ('MEMBERS','GROUPS_FOR_MEMBER');keys={'region','account','directory','operation','pages','approved','authorization'}|({'principal'} if membership else set())|({'endpointProfile'} if 'endpointProfile' in c else set())
    if set(c)!=keys or c.get('region') not in REGIONS or not isinstance(c.get('account'),str) or not re.fullmatch(r'[0-9]{12}',c['account']) or not isinstance(c.get('directory'),str) or not re.fullmatch(r'd-[0-9a-f]{10}',c['directory']) or c.get('approved') is not True:raise ValueError('Invalid account/directory/region/approval')
    if type(c['pages']) is not int or not 1<=c['pages']<=50:raise ValueError('Use1..50whole pages')
    if c.get('endpointProfile','STANDARD') not in ('STANDARD','FIPS_ENDPOINTS'):raise ValueError('Unknown service endpoint profile')
    if membership and not sam(c['principal'],64 if c['operation']=='MEMBERS' else 63):raise ValueError('Use the exact local SAM account name')
    validate_authorization(c.get('authorization'),'directory-data',c['account'],c['region'])
    return dict(c)
def load(raw):
    if len(raw)>65536:raise ValueError('Configuration exceeds64KiB')
    return validate(json.loads(raw,object_pairs_hook=unique,parse_constant=lambda value:(_ for _ in ()).throw(ValueError('Nonfinite JSON'))))
def domain(value):return isinstance(value,str) and len(value)<=255 and re.fullmatch(r'(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.?',value) is not None
def same_realm(value,expected):return isinstance(value,str) and value.rstrip('.').lower()==expected.rstrip('.').lower()
def collect(config,approved,session_factory=None):
    c=validate(config)
    if approved is not True:raise ValueError('Explicit directory data retention approval required')
    import boto3
    from botocore.config import Config
    session=(session_factory or boto3.Session)();region=c['region'];cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    profile=c.get('endpointProfile','STANDARD');suffix='-fips' if profile=='FIPS_ENDPOINTS' else ''
    endpoints={name:'https://'+name+suffix+'.'+region+'.amazonaws.com' for name in ('sts','ds','ds-data')}
    def client(name):return session.client(name,region_name=region,endpoint_url=endpoints[name],config=cfg)
    caller=client('sts').get_caller_identity()
    if caller.get('Account')!=c['account'] or not isinstance(caller.get('Arn'),str) or not re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':[^\s]+',caller['Arn']):raise ValueError('Unexpected querying account/partition')
    ds=client('ds');description=ds.describe_directories(DirectoryIds=[c['directory']]);items=description.get('DirectoryDescriptions')
    if not isinstance(items,list) or len(items)!=1 or description.get('NextToken'):raise ValueError('Directory metadata is absent or ambiguous')
    directory=items[0]
    if directory.get('DirectoryId')!=c['directory'] or directory.get('Type')!='MicrosoftAD' or directory.get('Stage')!='Active' or directory.get('OwnerDirectoryDescription') or 'HybridSettings' in directory:raise ValueError('Expected an owned Active non-hybrid AWS Managed Microsoft AD directory')
    regions=directory.get('RegionsInfo')
    if regions is not None and (not isinstance(regions,dict) or regions.get('PrimaryRegion')!=region):raise ValueError('Directory Service Data requires the primary region')
    realm=directory.get('Name')
    if not domain(realm):raise ValueError('Directory domain metadata missing')
    status=ds.describe_directory_data_access(DirectoryId=c['directory'])
    if status.get('DataAccessStatus')!='Enabled':raise ValueError('Directory data access is not Enabled')
    api=client('ds-data');method,result_key=OPS[c['operation']];base={'DirectoryId':c['directory'],'MaxResults':100,'Realm':realm}
    if c['operation'] in ('MEMBERS','GROUPS_FOR_MEMBER'):base.update(SAMAccountName=c['principal'],MemberRealm=realm)
    rows={};token=None;seen=set();requests=[];size=0
    for page in range(c['pages']):
        params=dict(base)
        if token:params['NextToken']=token
        response=getattr(api,method)(**params)
        if not isinstance(response,dict) or len(encoded(response))>8388608 or response.get('DirectoryId')!=c['directory'] or not same_realm(response.get('Realm'),realm):raise ValueError('Directory data response does not confirm the selected directory/realm')
        if c['operation'] in ('MEMBERS','GROUPS_FOR_MEMBER') and not same_realm(response.get('MemberRealm'),realm):raise ValueError('Foreign or unconfirmed member realm')
        records=response.get(result_key)
        if not isinstance(records,list) or len(records)>100:raise ValueError('Malformed directory data page')
        for row in records:
            if not isinstance(row,dict) or not isinstance(row.get('SID'),str) or len(row['SID'])>184 or not re.fullmatch(r'S-1-(?:[0-9]+-)+[0-9]+',row['SID']) or not sam(row.get('SAMAccountName'),64):raise ValueError('Directory principal identity missing')
            if c['operation']=='USERS' and type(row.get('Enabled')) is not bool:raise ValueError('Missing user state')
            if c['operation'] in ('GROUPS','GROUPS_FOR_MEMBER') and (row.get('GroupScope') not in ('DomainLocal','Global','Universal','BuiltinLocal') or row.get('GroupType') not in ('Distribution','Security')):raise ValueError('Missing group type/scope')
            if c['operation']=='MEMBERS' and row.get('MemberType') not in ('USER','GROUP','COMPUTER'):raise ValueError('Missing member type')
            raw=encoded(row)
            if len(raw)>65536:raise ValueError('Oversized principal metadata')
            key=row['SID']
            if key in rows and encoded(rows[key])!=raw:raise ValueError('Conflicting metadata for the same SID')
            if key not in rows:
                size+=len(raw)
                if size>16777216:raise ValueError('Directory data output exceeds16MiB')
                rows[key]=row
        request_id=response.get('ResponseMetadata',{}).get('RequestId')
        if isinstance(request_id,str) and len(request_id)<=256:requests.append(request_id)
        token=response.get('NextToken')
        if token is None or token=='':break
        if not isinstance(token,str) or len(token)>6144 or token in seen:raise ValueError('Malformed or repeated directory page token')
        seen.add(token)
    result={'scope':'managed-ad-directory-data-read-v1','observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'account':c['account'],'region':region,'endpointProfile':profile,'serviceEndpoints':endpoints,'operatorCryptoValidationProven':False,'directory':c['directory'],'realm':realm,'operation':c['operation'],'requestedPrincipal':c.get('principal'),'directoryEligibility':{'type':directory['Type'],'stage':directory['Stage'],'edition':directory.get('Edition'),'primaryRegion':regions['PrimaryRegion'] if regions is not None else region,'multiRegionMetadataPresent':regions is not None,'dataAccessStatus':'Enabled'},'configSha256':hashlib.sha256(encoded(c)).hexdigest(),'complete':not bool(token),'recordCount':len(rows),'records':list(rows.values()),'requestIds':requests,'directoryChanged':False,'identityMigrated':False}
    result['authorizationEvidence']=authorization_evidence(c)
    if len(encoded(result))>16777216:raise ValueError('Directory data output exceeds16MiB')
    return result

def main():
    p=argparse.ArgumentParser(description='Read existing Managed Microsoft AD directory data without writes');p.add_argument('--config',default='DIRECTORY-DATA-CONFIG.json');p.add_argument('--approve-directory-data-retention',action='store_true');p.add_argument('--output',required=True);a=p.parse_args();source=Path(a.config)
    if source.stat().st_size>65536:raise ValueError('Configuration exceeds64KiB')
    c=load(source.read_bytes());destination=Path(a.output)
    if destination.exists():raise ValueError('Use a new output directory')
    result=collect(c,a.approve_directory_data_retention);data=encoded(result)+b'\n';destination.mkdir(mode=0o700)
    with (destination/'DIRECTORY-DATA.json').open('xb') as stream:stream.write(data)
    print('Saved directory inventory. Complete: '+str(result['complete'])+'. No directory or principal changed.')
if __name__=='__main__':
    try:main()
    except Exception:raise SystemExit('Directory data read failed. Review configuration, identity, eligibility, data access and retention; no complete successful report is implied.')
`;
