export interface AppconfigSessionReadConfig{
 readonly version:1;readonly region:string;readonly account:string;readonly application:string;readonly environment:string;readonly profile:string;
 readonly deployment:number;readonly configurationVersion:number;readonly versionLabel:string;readonly sha256:string;
 readonly outputParent:string;readonly outputName:string;readonly authorization:string;readonly dataClassification:string;readonly receivingBoundary:string;readonly approved:true;
}
export function appconfigSessionReadFiles(config:AppconfigSessionReadConfig):Record<string,string>{return{
 'APPCONFIG-READ.json':JSON.stringify(config,null,2)+'\n',
 'READ-CONFIGURATION.py':APPCONFIG_SESSION_READ_PROGRAM,
 'requirements.txt':'boto3>=1.44.12,<2\n',
 'SERVICE-SETUP.md':APPCONFIG_SESSION_READ_GUIDE,
};}

export const APPCONFIG_SESSION_READ_GUIDE=`# Read one approved existing AppConfig configuration

This separate SDK reader uses existing hosted AWS.Freeform resources only, in commercial us-east-1 or us-west-2. It creates no AppConfig resource or deployment. Exporting the package makes no AWS calls. The browser works on Windows; this initial exported receiver requires a POSIX controller with Python3.11+ and protected local storage. Native Windows receiving, agents, polling, external profiles, feature flags, cross-account access and GovCloud/FIPS paths are outside this contract.

1. Obtain the exact owning account, application/environment/profile IDs, latest environment deployment number, hosted numeric version, version label and SHA-256 of the approved exact non-secret payload bytes from the owner. The latest environment deployment must be this profile and COMPLETE; an environment with a later different-profile deployment is deliberately rejected. A label and metadata alone cannot prove delivered content: the expected digest is a prerequisite, not a value accepted from the response. An absent label needs a separately approved labeled deployment, which this reader never creates. Do not change deployment/version/hash merely to bypass a mismatch.
2. Select the owner-declared UNCLASSIFIED or CUI payload category and record the actual approved receiving enclave/system identifier plus the data-owner/transfer/retention decision reference. These explicit declarations cover the payload as well as config/receipts/backups and do not establish an ATO, federal product approval, FIPS module validation or civilian/DoD/State handling authorization. Unsupported classifications are rejected before credentials; this package has no classified processing path. The receipt retains the declarations with independentlyVerified=false and authorizationGranted=false. Do not put credentials, secrets or classified payloads in this bounded non-secret flow. Configuration content remains sensitive and can affect an application if later applied; this reader never applies it.
3. Prepare an existing absolute local output parent owned by the invoking POSIX user, with no group/world access (for example a newly created mode0700 directory on the approved encrypted filesystem). Review actual mount, encryption, backup, access and retention controls. Paths with symbolic links are rejected. The configured new receipt directory must not exist; no output is overwritten. Path ownership/mode checks do not prove encryption, trusted hardware, remote-filesystem semantics or protection against another process with the same user identity.
4. In an approved Python environment install the reviewed requirements, then run: python READ-CONFIGURATION.py --config APPCONFIG-READ.json --approved-read. Without this explicit runtime confirmation, valid config and protected receiving parent, no credential session is created. Temporary same-account credentials need sts:GetCallerIdentity and scoped appconfig:GetApplication, GetEnvironment, GetConfigurationProfile, ListDeployments, GetDeployment, StartConfigurationSession and GetLatestConfiguration. Review actual resource permissions, SCP/session restrictions and any applicable key policy independently; this package grants none.
5. Clients pin standard HTTPS regional STS, AppConfig and AppConfig Data endpoints with SigV4/TLS, bounded timeouts and one attempt. Environment/configured endpoint overrides are ignored. SDK debug/payload logging must remain disabled. Exact caller account and ARN, parent IDs, hosted/freeform type, ready environment, newest completed deployment, version and label are verified before opening one session. One initial token is consumed in one GetLatestConfiguration call; the returned next token is discarded. There is no token file, token reuse, automatic retry or poll loop. The API is priced; use actual retrieval/network/support rates and approved data volumes. One call is not a free or complete production configuration service.
6. The response is streamed with a fixed1MiB ceiling, validated against the exact expected label, application/json content type and approved SHA-256, then parent/profile/deployment metadata is read again. Empty, oversized, wrong-version/hash/type, changed metadata or SDK errors produce no committed payload/receipt. Streams/clients close on all branches. These reads detect observable drift and are not an atomic snapshot or protection from a concurrent change/revert. A successful byte receipt does not establish application parsing, freshness after the read, rollout health, service availability or business readiness.
7. Only after checks pass, a new mode0700 receipt directory receives exclusive mode0600 configuration.json and receipt.json. The receipt records approved IDs/version/hash/size and decision reference, without tokens, raw service responses or payload logging. If local writing fails, partial files are removed where possible; inspect the approved location after a filesystem/power failure. A failed exclusive creation never removes a preexisting directory. Securely retain/dispose of the received payload and metadata according to the owner decision. Nothing is submitted to an application; no cloud rollback is needed for this read.
8. AWS recommends AppConfig Agent for application configuration retrieval when possible. Production Agent integration, caching, subsequent one-use tokens/poll intervals, failure recovery and application of configuration need their own workflow. Use the separate existing configuration creation/rollout form for an explicitly authorized deployment change.

Primary references (checked December15,2026):
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_appconfigdata_StartConfigurationSession.html
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_appconfigdata_GetLatestConfiguration.html
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_GetConfigurationProfile.html
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_GetEnvironment.html
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_ListDeployments.html
https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_GetDeployment.html
https://docs.aws.amazon.com/general/latest/gr/appconfig.html
`;

export const APPCONFIG_SESSION_READ_PROGRAM=String.raw`"""Bounded existing hosted/freeform AppConfig receipt. No polling or application changes."""
import argparse, hashlib, json, logging, os, re, stat, sys
from datetime import datetime, timezone

MAX_BYTES=1048576
KEYS={'version','region','account','application','environment','profile','deployment','configurationVersion','versionLabel','sha256','outputParent','outputName','authorization','dataClassification','receivingBoundary','approved'}
def require(ok,message):
    if not ok: raise ValueError(message)
def unique(pairs):
    result={}
    for key,value in pairs:
        require(key not in result,'Duplicate configuration key'); result[key]=value
    return result
def validate(c):
    require(type(c) is dict and set(c)==KEYS,'Unexpected configuration shape')
    require(type(c['version']) is int and c['version']==1 and c['approved'] is True,'Explicit payload approval required')
    require(c['region'] in ('us-east-1','us-west-2'),'Unsupported receiving region')
    require(type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']),'Invalid owner account')
    for key in ('application','environment','profile'):
        require(type(c[key]) is str and re.fullmatch(r'[a-z0-9]{4,7}',c[key]),'Invalid existing resource ID')
    for key in ('deployment','configurationVersion'):
        require(type(c[key]) is int and 1<=c[key]<=999999999,'Invalid deployment/version number')
    label=c['versionLabel'];require(type(label) is str and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,63}',label) and not label.isdigit(),'Invalid expected version label')
    require(type(c['sha256']) is str and re.fullmatch(r'[0-9a-f]{64}',c['sha256']),'Invalid approved payload hash')
    parent=c['outputParent'];require(type(parent) is str and re.fullmatch(r'/(?:[A-Za-z0-9._-]+/)*[A-Za-z0-9._-]+',parent) and not any(p in ('.','..') for p in parent.split('/')),'Invalid output parent')
    require(type(c['outputName']) is str and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}',c['outputName']),'Invalid new receipt directory name')
    ref=c['authorization'];require(type(ref) is str and 0<len(ref)<=256 and ref==ref.strip() and not any(ord(x)<32 or 127<=ord(x)<=159 for x in ref),'Invalid owner/receiving decision reference')
    require(c['dataClassification'] in ('UNCLASSIFIED','CUI'),'Unsupported declared payload classification')
    boundary=c['receivingBoundary'];require(type(boundary) is str and 0<len(boundary)<=256 and boundary==boundary.strip() and not any(ord(x)<32 or 127<=ord(x)<=159 for x in boundary),'Invalid receiving boundary identifier')
    return c
def read_config(path):
    with open(path,'rb') as f: data=f.read(8193)
    require(len(data)<=8192,'Configuration size limit')
    def invalid(value):raise ValueError('Nonfinite configuration value')
    return validate(json.loads(data.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid))

def open_parent(c):
    require(os.name=='posix' and hasattr(os,'O_NOFOLLOW') and hasattr(os,'getuid'),'This receiver requires a POSIX controller')
    fd=os.open('/',os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW)
    try:
        for segment in c['outputParent'].split('/')[1:]:
            nextfd=os.open(segment,os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=fd)
            os.close(fd);fd=nextfd
        info=os.fstat(fd)
        require(info.st_uid==os.getuid() and stat.S_IMODE(info.st_mode)&0o077==0,'Output parent must be user-owned with no group/world access')
        try:os.stat(c['outputName'],dir_fd=fd,follow_symlinks=False)
        except FileNotFoundError:pass
        else:raise ValueError('Receipt directory already exists')
        return fd
    except BaseException:
        os.close(fd);raise

def metadata(c,control):
    app=control.get_application(ApplicationId=c['application'])
    require(app.get('Id')==c['application'],'Application identity mismatch')
    env=control.get_environment(ApplicationId=c['application'],EnvironmentId=c['environment'])
    require(env.get('ApplicationId')==c['application'] and env.get('Id')==c['environment'] and env.get('State')=='READY_FOR_DEPLOYMENT','Environment identity/state mismatch')
    profile=control.get_configuration_profile(ApplicationId=c['application'],ConfigurationProfileId=c['profile'])
    require(profile.get('ApplicationId')==c['application'] and profile.get('Id')==c['profile'] and profile.get('LocationUri')=='hosted' and profile.get('Type')=='AWS.Freeform','Profile must be the exact existing hosted/freeform profile')
    latest=control.list_deployments(ApplicationId=c['application'],EnvironmentId=c['environment'],MaxResults=1)
    rows=latest.get('Items')
    require(type(rows) is list and len(rows)==1 and rows[0].get('DeploymentNumber')==c['deployment'],'Expected deployment is not the newest environment deployment')
    deployment=control.get_deployment(ApplicationId=c['application'],EnvironmentId=c['environment'],DeploymentNumber=c['deployment'])
    expected={'ApplicationId':c['application'],'EnvironmentId':c['environment'],'ConfigurationProfileId':c['profile'],'DeploymentNumber':c['deployment'],'ConfigurationLocationUri':'hosted','ConfigurationVersion':str(c['configurationVersion']),'VersionLabel':c['versionLabel'],'State':'COMPLETE'}
    require(all(deployment.get(k)==v for k,v in expected.items()),'Deployment identity/version/state mismatch')
    # Stable approval-relevant metadata only; do not retain descriptions, names or service event logs.
    return {'application':app['Id'],'environment':env['Id'],'profile':profile['Id'],'location':profile['LocationUri'],'type':profile['Type'],'key':profile.get('KmsKeyArn'),'validators':profile.get('Validators',[]),'deployment':expected,'completedAt':str(deployment.get('CompletedAt',''))}

def retrieve(c,sts,control,data):
    who=sts.get_caller_identity()
    require(who.get('Account')==c['account'] and type(who.get('Arn')) is str and re.fullmatch(r'arn:aws:(?:iam|sts)::'+c['account']+r':(?:role|user|assumed-role|federated-user)/[^\s]+',who['Arn']),'Caller owner/ARN mismatch')
    before=metadata(c,control)
    session=data.start_configuration_session(ApplicationIdentifier=c['application'],EnvironmentIdentifier=c['environment'],ConfigurationProfileIdentifier=c['profile'],RequiredMinimumPollIntervalInSeconds=60)
    token=session.pop('InitialConfigurationToken',None)
    require(type(token) is str and re.fullmatch(r'\S{1,8192}',token),'Invalid initial session token')
    try:response=data.get_latest_configuration(ConfigurationToken=token)
    finally:token=None;session.clear()
    body=response.pop('Configuration',None)
    # Never inspect/log/persist/reuse the returned next token.
    response.pop('NextPollConfigurationToken',None)
    require(body is not None and hasattr(body,'read') and hasattr(body,'close'),'Missing configuration response stream')
    try:
        require(response.get('VersionLabel')==c['versionLabel'],'Received version label mismatch')
        require(response.get('ContentType','').split(';',1)[0].strip().lower()=='application/json','Expected approved JSON content type')
        payload=body.read(MAX_BYTES+1)
        require(type(payload) is bytes and 0<len(payload)<=MAX_BYTES,'Empty or oversized configuration response')
    finally:body.close()
    require(hashlib.sha256(payload).hexdigest()==c['sha256'],'Received payload does not match approved hash')
    require(metadata(c,control)==before,'Configuration metadata changed during retrieval')
    return payload

def write_receipt(c,parent,payload):
    created=False;fd=None
    try:
        os.mkdir(c['outputName'],mode=0o700,dir_fd=parent);created=True
        fd=os.open(c['outputName'],os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW,dir_fd=parent)
        info=os.fstat(fd);require(info.st_uid==os.getuid() and stat.S_IMODE(info.st_mode)&0o077==0,'Unsafe receipt directory permissions')
        receipt={k:c[k] for k in ('account','region','application','environment','profile','deployment','configurationVersion','versionLabel','sha256','authorization','dataClassification','receivingBoundary')}
        receipt.update({'kind':'archtoolkit.appconfig-one-shot-receipt','version':1,'bytes':len(payload),'receivedAt':datetime.now(timezone.utc).isoformat(),'independentlyVerified':False,'authorizationGranted':False,'applicationApplied':False})
        for name,content in (('configuration.json',payload),('receipt.json',(json.dumps(receipt,indent=2)+'\n').encode('utf-8'))):
            filefd=os.open(name,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,0o600,dir_fd=fd)
            with os.fdopen(filefd,'wb') as f:f.write(content);f.flush();os.fsync(f.fileno())
        os.fsync(fd)
    except BaseException:
        if created:
            if fd is not None:
                for name in ('configuration.json','receipt.json'):
                    try:os.unlink(name,dir_fd=fd)
                    except OSError:pass
            try:os.rmdir(c['outputName'],dir_fd=parent)
            except OSError:pass
        raise
    finally:
        if fd is not None:os.close(fd)

def run(c,approved,session_factory=None):
    validate(c);require(approved is True,'Explicit --approved-read confirmation required')
    # Local receiving validation precedes credentials and even boto3 import/session creation.
    parent=open_parent(c);clients=[];previous_logging=logging.root.manager.disable
    logging.disable(logging.CRITICAL)
    try:
        if session_factory is None:
            import boto3
            session_factory=boto3.Session
        from botocore.config import Config
        session=session_factory(region_name=c['region'])
        settings=Config(region_name=c['region'],signature_version='v4',connect_timeout=10,read_timeout=30,retries={'total_max_attempts':1},ignore_configured_endpoint_urls=True,use_fips_endpoint=False,use_dualstack_endpoint=False)
        for name in ('sts','appconfig','appconfigdata'):
            endpoint='https://'+name+'.'+c['region']+'.amazonaws.com'
            client=session.client(name,region_name=c['region'],endpoint_url=endpoint,verify=True,config=settings);clients.append(client)
        payload=retrieve(c,*clients)
        write_receipt(c,parent,payload)
    finally:
        for client in clients:
            try:client.close()
            except Exception:pass
        os.close(parent)
        logging.disable(previous_logging)

def main():
    p=argparse.ArgumentParser(description='Read one approved existing hosted configuration; no polling')
    p.add_argument('--config',default='APPCONFIG-READ.json');p.add_argument('--approved-read',action='store_true')
    a=p.parse_args()
    try:run(read_config(a.config),a.approved_read)
    except Exception:
        # Service/stream errors can contain tokens or configuration details. Never print exception text.
        print('AppConfig read failed; no successful receipt. Review approved IDs/version/hash, receiving controls and permissions without enabling payload/debug logs.',file=sys.stderr);return 1
    print('Approved configuration receipt written to the configured new protected directory.');return 0
if __name__=='__main__':sys.exit(main())
`;
