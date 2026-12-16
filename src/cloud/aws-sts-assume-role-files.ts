/** Sensitive credential receiver: POSIX and protected local NTFS receivers; no authority or application-permission guarantee. */
export const stsAssumeRoleGuide=`# Acquire one reviewed temporary role session

This is an operational STS credential-acquisition package, separate from the existing identity-only reader. It neither creates a role/trust policy nor proves application permissions. Review the exact source caller, target role trust and identity policies, MFA/external-ID requirements, requested session and account data sharing independently. The returned session inherits the role's allowed permissions; no session restriction policy, tags, federation, refresh daemon or application integration is supplied here. Use the separate IAM workflow for configuration changes, not this controller.

1. Record the actual owner decision and receiving/retention references before generating. UNCLASSIFIED/CUI is a declaration, not independently verified data classification, FIPS/CMVP, APL, architecture approval or ATO. SECRET/IL6, GovCloud/China/FIPS endpoints and unknown classifications are outside this package. Review role session names and references as non-secret metadata visible in audit logs. Do not paste access keys, passwords, MFA codes or external IDs into the GUI/config.
2. Use an approved local NTFS Windows controller or POSIX controller with Python and requirements.txt. The Windows receiver uses ctypes and standard Win32 APIs; it does not invoke PowerShell or require powershell on PATH. The current source identity must already be an approved temporary assumed-role session from the normal SDK credential provider chain. Source credential acquisition/refresh is outside this package. The exact source session name must match; do not copy an unexpected caller back into config to bypass review.
3. For POSIX, prepare an existing owner-controlled mode0700 directory. The receiver checks owner/mode/no symlink and publishes mode0600 via a temporary file and no-overwrite hard link. For Windows, use a new directory on a local fixed NTFS volume: python ACQUIRE-ROLE.py --prepare-output-directory C:/approved/private-sts . This explicit preparation action creates only that new directory and exits before configuration/credential lookup or AWS operations. It never rewrites an existing directory ACL. The directory owner is the current process user and its protected DACL permits only that user full control. Use an absolute fresh filename within it. The Windows receiver verifies owner/DACL/NTFS and rejects reparse points in every parent component; it holds directory handles without delete sharing through acquisition/publication. A new temporary file has a restrictive DACL at creation, is flushed, and is atomically renamed without replacement. All receiver preflight checks occur BEFORE credential-provider lookup. Network paths, alternate streams/device paths, long paths, non-NTFS Windows volumes and inherited/shared receiving ACLs are unsupported. These controls do not protect against the same user, administrators, SYSTEM, backup privileges or a compromised controller. Choose an approved filesystem and do not weaken checks. Restrict backups/indexing/synchronization of this directory. Do not place credentials in the project ZIP, logs, ticket, shared workspace or source control.
4. Run: python ACQUIRE-ROLE.py --config ASSUME-ROLE-CONFIG.json --output /approved/private/session.json
   If configured, external ID and six-digit MFA code are prompted without echo only in an interactive terminal. No secret is passed on command line. Noninteractive execution of a prompt-required configuration fails closed. No call is retried automatically; an uncertain AssumeRole network failure may already have issued a session. Investigate before any deliberate rerun.
5. The controller freezes the existing provider credentials once, pins regional STS/SigV4 and one total attempt, verifies GetCallerIdentity, calls AssumeRole once, validates exact returned target role/session/account and expiration, then verifies GetCallerIdentity with those issued credentials. Role paths are retained in the request; the returned assumed-role ARN uses the role name. Requested duration is900/1800/3600seconds because role chaining cannot exceed one hour; role/account policy may further deny it. No root/IAM-user/source federation mode or fallback region is used.
6. On success the sensitive JSON contains Version, AccessKeyId, SecretAccessKey, SessionToken and Expiration. It is a credential document for an independently reviewed consumer; no consumer is automatically configured and it is not installed as a shared CLI profile. Never print or upload it. Consume before expiration and securely delete under the recorded retention policy. This file does not refresh; re-review/re-run deliberately for a new session. Source/target verification proves the identity at those calls, not all future application permissions or session usefulness. The controller emits only a generic success/failure line; AWS CloudTrail/provider audit records may still contain operation metadata.
7. Before publication, failures leave no completed credential file; a local error after publication can leave the protected file present. Inspect the receiving directory before any deliberate rerun. Issued credentials may exist even if verification/write fails. Stop, investigate provider audit and use the account owner's session-revocation/response procedure if necessary. Deleting the local file alone does not revoke a session. No follow-up application operations or automated revoke calls are implemented.

Use actual identity/network/logging/operations charges in the separate TCO module; no permission, free-use or savings assumption is made.

Primary reference: https://docs.aws.amazon.com/STS/latest/APIReference/API_AssumeRole.html
Regional endpoints: https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_temp_enable-regions.html
Windows file creation: https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew
Handle-based security inspection: https://learn.microsoft.com/en-us/windows/win32/api/aclapi/nf-aclapi-getsecurityinfo
Security descriptor creation: https://learn.microsoft.com/en-us/windows/win32/api/sddl/nf-sddl-convertstringsecuritydescriptortosecuritydescriptorw
Atomic non-replacing move: https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw
`;
export const stsAssumeRoleProgram=String.raw`import argparse,getpass,json,os,re,stat,sys,tempfile
from datetime import datetime,timezone,timedelta
from pathlib import Path
import boto3
from botocore.config import Config

REGIONS=('us-east-1','us-west-2')
def require(ok):
    if not ok:raise ValueError('Role acquisition failed')
def unique(pairs):
    result={}
    for key,value in pairs:
        require(key not in result);result[key]=value
    return result
def text(value,pattern):return type(value) is str and re.fullmatch(pattern,value) is not None
def validate(c):
    require(type(c) is dict and set(c)=={'version','region','sourcePrincipal','targetRole','sessionName','duration','mfaSerial','externalIdRequired','declaration'})
    require(type(c['version']) is int and c['version']==1 and c['region'] in REGIONS)
    require(text(c['sourcePrincipal'],r'arn:aws:sts::[0-9]{12}:assumed-role/[A-Za-z0-9_+=,.@-]{1,64}/[A-Za-z0-9_+=,.@-]{2,64}'))
    require(text(c['targetRole'],r'arn:aws:iam::[0-9]{12}:role/(?:[A-Za-z0-9_+=,.@-]+/)*[A-Za-z0-9_+=,.@-]{1,64}') and len(c['targetRole'])<=2048)
    require(text(c['sessionName'],r'[A-Za-z0-9_+=,.@-]{2,64}') and type(c['duration']) is int and c['duration'] in (900,1800,3600))
    require(type(c['mfaSerial']) is str and (not c['mfaSerial'] or text(c['mfaSerial'],r'[A-Za-z0-9_+=/:,.@-]{9,256}')) and type(c['externalIdRequired']) is bool)
    d=c['declaration'];require(type(d) is dict and set(d)=={'dataClassification','receivingBoundary','retentionReference','reviewRole','reviewDate','decisionReference','reviewed','independentlyVerified','authorizationGranted'})
    require(d['dataClassification'] in ('UNCLASSIFIED','CUI') and d['reviewed'] is True and d['independentlyVerified'] is False and d['authorizationGranted'] is False)
    for key in ('receivingBoundary','retentionReference','reviewRole','decisionReference'):require(type(d[key]) is str and 0<len(d[key].strip())<=512 and not re.search(r'[\x00-\x1f]',d[key]))
    require(text(d['reviewDate'],r'[0-9]{4}-[0-9]{2}-[0-9]{2}'));require(datetime.strptime(d['reviewDate'],'%Y-%m-%d').date().isoformat()==d['reviewDate'])
    return c

def load_config(file):
    with Path(file).open('rb') as stream:raw=stream.read(16385)
    require(len(raw)<=16384)
    return validate(json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=lambda _:(_ for _ in()).throw(ValueError('Invalid constant'))))

def receiving_path(output):
    require(os.name=='posix');target=Path(output);require(target.is_absolute() and text(target.name,r'[A-Za-z0-9_][A-Za-z0-9._-]{0,127}'))
    parent=target.parent;require(parent.resolve()==parent and not parent.is_symlink());meta=parent.stat();require(stat.S_ISDIR(meta.st_mode) and meta.st_uid==os.geteuid() and stat.S_IMODE(meta.st_mode)==0o700)
    require(not os.path.lexists(target));return target

def client_for(c,session,credentials):
    cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=3,read_timeout=10,retries={'total_max_attempts':1,'mode':'standard'})
    return session.client('sts',region_name=c['region'],endpoint_url='https://sts.'+c['region']+'.amazonaws.com',config=cfg,aws_access_key_id=credentials['AccessKeyId'],aws_secret_access_key=credentials['SecretAccessKey'],aws_session_token=credentials['SessionToken'])

def expected_target(c):return 'arn:aws:sts::'+c['targetRole'].split(':')[4]+':assumed-role/'+c['targetRole'].split('/')[-1]+'/'+c['sessionName']
def identity_matches(response,arn):return type(response) is dict and response.get('Arn')==arn and response.get('Account')==arn.split(':')[4]

def acquire(c,source,target_factory,prompt=getpass.getpass,now=None):
    validate(c);require(identity_matches(source.get_caller_identity(),c['sourcePrincipal']))
    params={'RoleArn':c['targetRole'],'RoleSessionName':c['sessionName'],'DurationSeconds':c['duration']}
    if c['externalIdRequired']:
        require(sys.stdin.isatty());external=prompt('Reviewed external ID: ');require(text(external,r'[A-Za-z0-9_+=,.@:/-]{2,1224}'));params['ExternalId']=external
    if c['mfaSerial']:
        require(sys.stdin.isatty());code=prompt('MFA code: ');require(text(code,r'[0-9]{6}'));params['SerialNumber']=c['mfaSerial'];params['TokenCode']=code
    response=source.assume_role(**params);params.clear();require(type(response) is dict and type(response.get('AssumedRoleUser')) is dict and response['AssumedRoleUser'].get('Arn')==expected_target(c))
    creds=response.get('Credentials');require(type(creds) is dict)
    for key in ('AccessKeyId','SecretAccessKey','SessionToken'):require(type(creds.get(key)) is str and 1<=len(creds[key])<=16384 and not re.search(r'[\x00-\x1f]',creds[key]))
    expiry=creds.get('Expiration');instant=now or datetime.now(timezone.utc);require(type(expiry) is datetime and expiry.tzinfo is not None and instant+timedelta(seconds=60)<expiry<=instant+timedelta(seconds=c['duration']+60))
    target=target_factory(creds);require(identity_matches(target.get_caller_identity(),expected_target(c)))
    return {'Version':1,'AccessKeyId':creds['AccessKeyId'],'SecretAccessKey':creds['SecretAccessKey'],'SessionToken':creds['SessionToken'],'Expiration':expiry.astimezone(timezone.utc).isoformat()}

def write_credentials(target,result):
    temporary=None
    try:
        # Recheck directory immediately before publication; owner-only parent is the receiving trust boundary.
        receiving_path(str(target));fd,name=tempfile.mkstemp(prefix='.sts-',dir=target.parent);temporary=Path(name)
        with os.fdopen(fd,'w',encoding='utf-8') as stream:
            os.fchmod(stream.fileno(),0o600);json.dump(result,stream,separators=(',',':'));stream.write('\n');stream.flush();os.fsync(stream.fileno())
        os.link(temporary,target,follow_symlinks=False)
    finally:
        if temporary is not None:temporary.unlink(missing_ok=True)

def acquire_config(c,session_factory=None):
    session=(session_factory or boto3.Session)();provider=session.get_credentials();require(provider is not None);frozen=provider.get_frozen_credentials()
    require(all(type(value) is str and bool(value) for value in (frozen.access_key,frozen.secret_key,frozen.token)))
    source=client_for(c,session,{'AccessKeyId':frozen.access_key,'SecretAccessKey':frozen.secret_key,'SessionToken':frozen.token})
    return acquire(c,source,lambda creds:client_for(c,session,creds))

def windows_receiver():
    import importlib.util
    spec=importlib.util.spec_from_file_location('atk_sts_windows_receiver',Path(__file__).with_name('WINDOWS-RECEIVER.py'));require(spec is not None and spec.loader is not None);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module);return module

def run(config,output,session_factory=None):
    c=load_config(config)
    if os.name=='nt':
        with windows_receiver().open_target(output) as target:
            result=acquire_config(c,session_factory);target.publish((json.dumps(result,separators=(',',':'))+'\n').encode('utf-8'))
    else:
        target=receiving_path(output);result=acquire_config(c,session_factory);write_credentials(target,result)

def main():
    p=argparse.ArgumentParser();p.add_argument('--config');p.add_argument('--output');p.add_argument('--prepare-output-directory');args=p.parse_args()
    try:
        if args.prepare_output_directory:
            require(not args.config and not args.output and os.name=='nt');windows_receiver().prepare_directory(args.prepare_output_directory);print('New protected NTFS receiving directory created; no credentials or AWS operations performed.');return 0
        require(bool(args.config) and bool(args.output));run(args.config,args.output)
    except Exception:
        print('Role acquisition failed. Inspect the protected receiving directory and provider audit before retrying; credentials may already have been issued. Do not log credentials.',file=sys.stderr);return 1
    print('Sensitive temporary credential file saved. No application authorization or refresh is established.');return 0
if __name__=='__main__':raise SystemExit(main())
`;
