export function mgnBootstrapFiles(config                       )                      {return {'BOOTSTRAP-CONFIG.json':JSON.stringify(config,null,2)+'\n','BOOTSTRAP.py':MGN_BOOTSTRAP_PROGRAM,'requirements.txt':'boto3>=1.44.12,<2\n',...(config.os==='WINDOWS'?{'INSTALL.ps1':MGN_INSTALL_WINDOWS}:{'INSTALL.sh':MGN_INSTALL_LINUX}),'SERVICE-SETUP.md':mgnBootstrapGuide(config)};}
function mgnBootstrapGuide(c                       )       {return `# One-source VMware agent enrollment and replication bootstrap

Account ${c.account}, region ${c.region}, source ${c.hostname}, BIOS/SMBIOS UUID ${c.biosUuid}, immutable user-provided ID ${c.userId}. Owner decision ${c.authorization}. No installation, AWS call or replication occurs in toolkit generation. These are owner-run procedures/code with real effects when explicitly invoked.

1. Confirm the target account's MGN service initialization/service roles and approved private staging environment already exist. No shared defaults, IAM policies, account initialization or network resources are changed here. AWS Transform MGN is the current product name; existing MGN APIs/agent installer remain the workflow. This recipe is on-prem VMware agent-based x86-64 Windows (current nonlegacy) or Linux, US-East1/US-West2 standard endpoints only. It does not qualify cloud-source IDs, clones/shared BIOS IDs, ARM, legacy Windows installers, agentless/snapshot shipping, partitions/FIPS/dualstack or other disks/regions. Verify current OS/release/kernel/filesystem/boot support from official docs. BIOS UUID is vInfo BIOS UUID, never instanceUUID/MoRef; establish unique stable hardware identity across the entire estate. MGN prioritizes cloud instance identity before VMware UUID/MAC and duplicate hardware can update an existing registration. Do not reinstall an existing agent with this package.
2. Owner must approve source backups/restore, application consistency, disk selection/boot device, x86 architecture, OS/kernel prerequisites and source changes. An explicit NONE_CONFIRMED decision is mandatory: no RDM, multiwriter, shared LUN, cluster or quorum disks on this source. This is an owner assertion, not API proof. The supplied estate contains1569TiB of RDMs; do not include unresolved/shared-storage sources in direct agent bootstrap. Shared/RDM/cluster/quorum workloads need a separate source/target consistency, single-copy ownership and recovery design to avoid duplicate LUN replication or breaking cluster semantics. Agent installs services/filter components and can require packages, kernel development headers or reboot; follow the exact supported OS instructions. Verify adequate free disk/RAM (current docs generally 2 GB root, Linux 1 GB temporary space and 300 MB RAM), disk sizes/support, security software and privileges. This bounded manifest limits every disk to16TiB, exactly one boot disk, ordinary regional EBS staging; exotic boot/LVM/multipath/LocalZone/Outposts designs need separate review. No automatic partition or boot-disk inference is done.
3. Record actual classification/data-owner/agency product/architecture/APL/receiving-boundary authorization, residency, keys, logs/metadata, retention/legal hold and costs. An approval selection, UUID match or encryption does not establish civilian/DoD/State ATO/FIPS/classified transfer permission. Replication copies block-level source data; exclude secrets/classified data from this local package. Review private network/VPC/routes/security groups/DNS/proxy/endpoints, TCP443 control/S3 and TCP1500 source-to-replication reachability, throughput/egress, scoped installation credentials and customer KMS grants independently. Metadata checks do not prove effective connectivity or IAM/SCP/key permissions.
4. Use approved Python/boto3 and temporary target-account metadata credentials on an operator workstation. Run python BOOTSTRAP.py preflight. It verifies caller, an existing initialized account configuration template, staging subnet/no direct IGW route, same-VPC owned security groups and enabled symmetric customer key. Dedicated use of the security groups, effective routing/firewall/private connectivity and actual key grants remain owner assertions, not API-proven properties. It scans at most500pages/50000source rows and rejects any matching immutableID OR VMwareBIOS UUID, including archived entries. Pagination/errors/collisions fail closed. This cap covers the supplied16794VM estate if enrolled but is not unlimited; larger registration inventories require a separately reviewed scope. It writes a15minute config-byte-SHA-bound PREFLIGHT-RECEIPT.json. This is local point-in-time evidence, not a source-ID reservation or permission grant. Re-run if expired or the environment changes.
5. Independently download the current official installer and its published SHA512 from the region's AWS-managed S3 paths in the primary Linux/Windows instructions. Verify provenance via an independent approved channel and enter the reviewed digest in config before preflight; a hash copied from the same compromised download channel is not independent trust. Stage the binary as agent-installer (Linux) or AgentInstaller.exe (Windows) next to this package. No script downloads or installs packages automatically. Inspect all code/artifact bytes locally. Transfer only the approved package/receipt/installer to the exact source with approved controls.
6. Run INSTALL.sh --install from an already-root Linux shell or INSTALL.ps1 -Install from an already-elevated Windows PowerShell session. No self-elevation/sudo or environment preservation occurs. The script verifies exact local BIOS UUID, short hostname, exact Linux PRETTY_NAME or Windows OS caption, fresh receipt/configSHA and installerSHA512, then launches the official installer with the fixed target region, immutable user ID and --no-replication. Credentials and disks are entered into the official installer interactively; use narrowly scoped temporary session credentials and select exactly the approved disk manifest, including the boot disk. No credentials appear in generated code/config/CLI. **Interactive credential account and installer behavior remain operator responsibility; local checks do not enforce which credentials an operator enters.** Wrong-account installation can still create a registration there; it must be investigated by that account owner. Never retry/reinstall to resolve ambiguous results without inspecting existing source identity. The no-replication option delays replication but enrollment/source changes still occur. Do not claim a mock proves vendor installer behavior.
7. Back on the operator workstation run python BOOTSTRAP.py inspect-source. It rescans to map exactly one newly enrolled AGENT_BASED source to BOTH user ID and BIOSUUID plus hostname/OS family; no cloud-ID/MAC/hostname-only fallback. Require nonarchived source, no launched instance, stopped replication/lifecycle, and exact reported complete disk names/bytes and boot-device mapping. Missing properties or identity collisions fail; do not silently change expected UUID/ID to make it pass. It emits SOURCE-RECEIPT.json and shows the exact source ARN/configSHA. Review it against the source owner/estate record.
8. Configure only this source: python BOOTSTRAP.py apply-settings --confirm-source SOURCE_ID --confirm-sha CONFIG_SHA. The script requires the fresh source receipt and revalidates caller/source/disks/network/key, then reserves an exclusive APPLY-SETTINGS-REQUEST.json journal before one UpdateReplicationConfiguration request. Fixed per-source settings are private routing, no public IP/defaultSG, exact dedicated groups/subnet, customer EBS encryption/key, IPv4, GP3 large staging disks and no FIPS/LocalZone/Outpost/FSx. It does not alter selected disks, shared account defaults or launch settings. It rereads settings and writes SETTINGS-RECEIPT.json only after exact match. Errors after reservation are ambiguous; no automatic retry, deletion of request journals or rollback is provided. Inspect CloudTrail/service state with the owner before any recovery. Update can affect existing replication settings, so stopped-source checks are mandatory.
9. Start block replication only after independent data-transfer approval: python BOOTSTRAP.py start-replication --confirm-source SOURCE_ID --confirm-sha CONFIG_SHA. Fresh settings receipt, exact stopped source/disks and matching current settings are required again. The script creates an exclusive START-REPLICATION-REQUEST.json then sends exactly one StartReplication call, with no SDK automatic retries. It never launches a test/cutover instance. A network/SDK error is not proof of failure; do not rerun or reinstall. The journal prevents accidental repeat of this package's request, not other actors. Replication incurs staging/storage/network costs and transfers source data. Monitor in the approved console; start success is not replication health, application consistency or readiness.
10. Run python BOOTSTRAP.py handoff for read-only observed state and exact source ARN/EC2 launch-template pointer in PILOT-HANDOFF.json. It validates source identity/disks/settings but does not assert healthy sync or configure launch settings. In the existing “Inspect and test one already-replicating MGN server” builder, supply that ARN and per-source template; independently review template default version, target instance/profile/private subnet/security groups, EBS default key and postlaunch actions. Existing pilot code enforces replication lag/readiness and stopped test launch; separate production cutover/target/finalize/revert packages enforce writer freeze, final sync, application tests and explicit owner decisions. No automatic chaining or bypass occurs. Map BIOSUUID/user ID/source ARN back to the inventory/project wave; do not create a duplicate VM/TCO row.
11. Recovery: before replication, resolve installation/identity/settings failures with backups/owner/vendor support. Do not delete/reinstall agents or registrations automatically; retained journals and source metadata support investigation. After replication begins, pausing/stopping replication is a separately approved operational change; this tool performs no cleanup/uninstall/delete or application rollback. Source data remains authoritative until independently approved cutover. Preserve prior-source restore and post-cutover reverse-data reconciliation/runbooks. Obtain actual MGN replication-period/staging/EBS/network/KMS/support and overlap charges for separate TCO; no assumed savings/free-service guarantee.

Primary references:
https://docs.aws.amazon.com/mgn/latest/ug/linux-agent.html
https://docs.aws.amazon.com/mgn/latest/ug/windows-agent.html
https://docs.aws.amazon.com/mgn/latest/ug/installation-requirements.html
https://docs.aws.amazon.com/mgn/latest/ug/Supported-Operating-Systems.html
https://docs.aws.amazon.com/mgn/latest/ug/credentials.html
https://docs.aws.amazon.com/mgn/latest/APIReference/API_UpdateReplicationConfiguration.html
https://docs.aws.amazon.com/mgn/latest/APIReference/API_StartReplication.html
`;}
export const MGN_INSTALL_LINUX=String.raw`#!/usr/bin/env bash
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo 'Run from an already-root approved source shell.' >&2; exit 1; }
[[ $# == 1 && "$1" == --install ]] || { echo 'Usage: bash INSTALL.sh --install' >&2; exit 1; }
cd -- "$(dirname -- "$0")"
python3 - <<'PY'
import hashlib,json,os,platform,socket,subprocess,time
from pathlib import Path
cpath=Path('BOOTSTRAP-CONFIG.json');raw=cpath.read_bytes();c=json.loads(raw);r=json.loads(Path('PREFLIGHT-RECEIPT.json').read_text())
assert c['os']=='LINUX' and c['diskScope']=='NONE_CONFIRMED' and r['stage']=='preflight' and r['configSha256']==hashlib.sha256(raw).hexdigest() and r['account']==c['account'] and 0<=time.time()-r['createdEpoch']<=900
assert Path('/sys/class/dmi/id/product_uuid').read_text().strip().lower()==c['biosUuid'] and socket.gethostname().split('.')[0].lower()==c['hostname']
assert platform.machine()=='x86_64' and 'vmware' in Path('/sys/class/dmi/id/sys_vendor').read_text().lower()
release={}
for line in Path('/etc/os-release').read_text().splitlines():
    if '=' in line:
        k,v=line.split('=',1);release[k]=v.strip('"')
assert release.get('PRETTY_NAME')==c['osRelease']
installer=Path('agent-installer');assert installer.is_file() and hashlib.sha512(installer.read_bytes()).hexdigest()==c['installerSha512']
installer.chmod(installer.stat().st_mode|0o100)
print('Owner must enter approved temporary credentials and exact disk selection; replication is deferred. No retry on ambiguity.')
subprocess.run([str(installer.resolve()),'--region',c['region'],'--user-provided-id',c['userId'],'--no-replication'],check=True)
PY
`;
export const MGN_INSTALL_WINDOWS=String.raw`param([switch]$Install)
$ErrorActionPreference='Stop'
if(-not $Install){throw 'Usage: .\INSTALL.ps1 -Install'}
$principal=New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if(-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)){throw 'Run from an already-elevated approved source session.'}
Set-Location -LiteralPath $PSScriptRoot
$configPath=Join-Path $PSScriptRoot 'BOOTSTRAP-CONFIG.json';$c=Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
$r=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'PREFLIGHT-RECEIPT.json') -Raw | ConvertFrom-Json
$hash=(Get-FileHash -LiteralPath $configPath -Algorithm SHA256).Hash.ToLowerInvariant()
$age=([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())-[double]$r.createdEpoch
if($c.os -ne 'WINDOWS' -or $c.diskScope -cne 'NONE_CONFIRMED' -or $r.stage -ne 'preflight' -or $r.configSha256 -cne $hash -or $r.account -cne $c.account -or $age -lt 0 -or $age -gt 900){throw 'Invalid shared-storage decision or stale preflight receipt/config.'}
$uuid=(Get-CimInstance Win32_ComputerSystemProduct).UUID.ToLowerInvariant();$caption=(Get-CimInstance Win32_OperatingSystem).Caption.Trim()
if($uuid -cne $c.biosUuid -or $env:COMPUTERNAME.ToLowerInvariant() -cne $c.hostname -or $caption -cne $c.osRelease){throw 'Source BIOS/hostname/OS mismatch.'}
if((Get-CimInstance Win32_ComputerSystem).Manufacturer -notlike '*VMware*' -or (Get-CimInstance Win32_OperatingSystem).OSArchitecture -notlike '*64*' -or $caption -match 'Windows.*(2003|2008)'){throw 'Nonlegacy x86-64 VMware Windows source required.'}
$installer=Join-Path $PSScriptRoot 'AgentInstaller.exe'
if((Get-FileHash -LiteralPath $installer -Algorithm SHA512).Hash.ToLowerInvariant() -cne $c.installerSha512){throw 'Installer hash mismatch.'}
Write-Host 'Enter approved temporary credentials and exact disk selection interactively; replication is deferred. No retry on ambiguity.'
& $installer '--region' $c.region '--user-provided-id' $c.userId '--no-replication'
if($LASTEXITCODE -ne 0){throw 'Installer failed or returned ambiguous status; investigate without automatic retry.'}
`;
export const MGN_BOOTSTRAP_PROGRAM=String.raw`"""Guarded one-source VMware enrollment bootstrap. Default inspect-only commands."""
import argparse,hashlib,json,math,re,sys,time
from pathlib import Path
def require(ok,message):
    if not ok:raise ValueError(message)
def unique(pairs):
    result={}
    for k,v in pairs:require(k not in result,'Duplicate JSON key');result[k]=v
    return result
def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def finite(v,depth=0):
    require(depth<=32,'JSON nesting limit')
    if type(v) is float:require(math.isfinite(v),'Nonfinite number')
    elif type(v) is dict:
        for child in v.values():finite(child,depth+1)
    elif type(v) is list:
        for child in v:finite(child,depth+1)
def read_json(path,limit=65536):
    with path.open('rb') as f:raw=f.read(limit+1)
    require(len(raw)<=limit,'JSON size bound');value=json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=reject_constant);finite(value);return value,hashlib.sha256(raw).hexdigest()
def uuid(value):return re.sub('-','',value).lower() if type(value) is str else ''
def validate(c):
    finite(c);require(type(c) is dict and set(c)=={'version','region','account','os','osRelease','biosUuid','hostname','userId','installerSha512','staging','groups','kms','authorization','disks','diskScope','approved'},'Unexpected config shape')
    require(c['diskScope']=='NONE_CONFIRMED','RDM/shared/multiwriter/cluster/quorum disks must be separately resolved before bootstrap')
    require(type(c['version']) is int and c['version']==1 and c['approved'] is True,'Approval/version required')
    require(c['region'] in ('us-east-1','us-west-2') and type(c['account']) is str and re.fullmatch(r'[0-9]{12}',c['account']),'Account/region invalid')
    for k in ('osRelease','authorization'):require(type(c[k]) is str and 0<len(c[k])<=(200 if k=='osRelease' else 256) and c[k]==c[k].strip() and not any(ord(x)<32 or 127<=ord(x)<=159 for x in c[k]),'Invalid owner/OS reference')
    require(c['os'] in ('WINDOWS','LINUX') and type(c['biosUuid']) is str and re.fullmatch(r'[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}',c['biosUuid']) and uuid(c['biosUuid'])!='0'*32,'Invalid BIOS/OS')
    for key,pattern in [('hostname',r'[a-z0-9][a-z0-9-]{0,62}'),('userId',r'[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}'),('installerSha512',r'[0-9a-f]{128}'),('staging',r'subnet-(?:[0-9a-f]{8}|[0-9a-f]{17})')]:require(type(c[key]) is str and re.fullmatch(pattern,c[key]),'Invalid '+key)
    require(type(c['kms']) is str and re.fullmatch(r'arn:aws:kms:'+c['region']+':'+c['account']+r':key/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}',c['kms']),'Invalid regional customer key')
    groups=c['groups'];require(type(groups) is list and 1<=len(groups)<=5 and all(type(g) is str and re.fullmatch(r'sg-(?:[0-9a-f]{8}|[0-9a-f]{17})',g) for g in groups) and len(set(groups))==len(groups),'Invalid groups')
    disks=c['disks'];require(type(disks) is list and 1<=len(disks)<=32,'Invalid disks')
    for d in disks:require(type(d) is dict and set(d)=={'deviceName','bytes','isBootDisk'} and type(d['deviceName']) is str and re.fullmatch(r'[-a-zA-Z0-9_./:\\]{1,128}',d['deviceName']) and type(d['bytes']) is int and 1048576<=d['bytes']<=17592186044416 and type(d['isBootDisk']) is bool,'Invalid disk entry')
    require(len({d['deviceName'] for d in disks})==len(disks) and sum(d['isBootDisk'] for d in disks)==1,'Duplicate disks/boot ambiguity');return c
def receipt(path,stage,sha,account,source=None):
    value,_=read_json(path,4096);require(value.get('stage')==stage and value.get('configSha256')==sha and value.get('account')==account and type(value.get('createdEpoch')) in (int,float) and 0<=time.time()-value['createdEpoch']<=900,'Missing/stale config-bound receipt')
    if source:require(value.get('sourceServerID')==source,'Receipt/source mismatch')
def write_receipt(folder,name,stage,sha,c,source=None):
    value={'stage':stage,'configSha256':sha,'account':c['account'],'createdEpoch':time.time()}
    if source:value['sourceServerID']=source
    (folder/name).write_text(json.dumps(value,indent=2)+'\n',encoding='utf-8');return value
def operate(c,sha,folder,mode='inspect',confirm_source=None,confirm_sha=None,session=None):
    c=validate(c);require(mode in ('inspect','preflight','inspect-source','apply-settings','start-replication','handoff'),'Unknown mode')
    require(type(sha) is str and re.fullmatch(r'[0-9a-f]{64}',sha),'Invalid config digest')
    import boto3
    from botocore.config import Config
    session=session or boto3.Session(region_name=c['region']);cfg=Config(signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,connect_timeout=5,read_timeout=10,retries={'total_max_attempts':1})
    def client(name):return session.client(name,region_name=c['region'],endpoint_url='https://'+name+'.'+c['region']+'.amazonaws.com',config=cfg)
    require(client('sts').get_caller_identity().get('Account')==c['account'],'Wrong caller account');mgn=client('mgn');ec2=client('ec2');kms=client('kms')
    # Bounded complete account scan: no hostname-only or archived-identity fallback.
    sources=[];seen=set();token=None
    for _ in range(500):
        args={'maxResults':100}
        if token:args['nextToken']=token
        page=mgn.describe_source_servers(**args);items=page.get('items');require(type(items) is list and len(items)<=100,'Malformed source page');sources.extend(items)
        require(len(sources)<=50000,'Source scan bound');token=page.get('nextToken')
        if not token:break
        require(type(token) is str and 0<len(token)<=2048 and token not in seen,'Repeated pagination');seen.add(token)
    else:raise ValueError('Incomplete source scan')
    ids=[s.get('sourceServerID') for s in sources];require(all(type(sid) is str for sid in ids) and len(set(ids))==len(ids),'Duplicate/missing source IDs')
    matches=[s for s in sources if s.get('userProvidedID')==c['userId'] or uuid(s.get('sourceProperties',{}).get('identificationHints',{}).get('vmWareUuid'))==uuid(c['biosUuid'])]
    templates=mgn.describe_replication_configuration_templates(maxResults=1);require(type(templates.get('items')) is list and len(templates['items'])==1 and not templates.get('nextToken'),'Existing initialized account configuration required')
    subnet=ec2.describe_subnets(SubnetIds=[c['staging']]).get('Subnets',[]);require(len(subnet)==1 and subnet[0].get('SubnetId')==c['staging'] and subnet[0].get('OwnerId')==c['account'] and subnet[0].get('State')=='available' and subnet[0].get('MapPublicIpOnLaunch') is False,'Invalid private subnet');vpc=subnet[0]['VpcId']
    routes=ec2.describe_route_tables(Filters=[{'Name':'association.subnet-id','Values':[c['staging']]}]).get('RouteTables',[])
    if not routes:routes=ec2.describe_route_tables(Filters=[{'Name':'vpc-id','Values':[vpc]},{'Name':'association.main','Values':['true']}]).get('RouteTables',[])
    require(len(routes)==1 and routes[0].get('VpcId')==vpc and type(routes[0].get('Routes')) is list and len(routes[0]['Routes'])>0 and not any(str(r.get('GatewayId','')).startswith('igw-') or r.get('EgressOnlyInternetGatewayId') for r in routes[0]['Routes']),'Missing/direct public gateway routing not allowed')
    groups=ec2.describe_security_groups(GroupIds=c['groups']).get('SecurityGroups',[]);require(len(groups)==len(c['groups']) and {g.get('GroupId') for g in groups}==set(c['groups']) and all(g.get('OwnerId')==c['account'] and g.get('VpcId')==vpc for g in groups),'Staging group owner/VPC mismatch')
    key=kms.describe_key(KeyId=c['kms']).get('KeyMetadata',{});require(key.get('Arn')==c['kms'] and key.get('AWSAccountId')==c['account'] and key.get('KeyManager')=='CUSTOMER' and key.get('KeyState')=='Enabled' and key.get('KeyUsage')=='ENCRYPT_DECRYPT' and key.get('KeySpec')=='SYMMETRIC_DEFAULT','Customer key mismatch/unavailable')
    if mode in ('inspect','preflight'):
        require(not matches,'Existing immutable ID or BIOS UUID collision; do not reinstall/overwrite')
        if mode=='preflight':write_receipt(folder,'PREFLIGHT-RECEIPT.json','preflight',sha,c)
        return {'stage':'preflight','configSha256':sha,'account':c['account'],'region':c['region'],'readOnly':True}
    require(len(matches)==1,'Missing or ambiguous enrolled source');source=matches[0];sid=source.get('sourceServerID');arn='arn:aws:mgn:'+c['region']+':'+c['account']+':source-server/'+str(sid)
    require(type(sid) is str and re.fullmatch(r's-[a-zA-Z0-9]{17}',sid) and source.get('arn')==arn and source.get('userProvidedID')==c['userId'] and source.get('replicationType')=='AGENT_BASED' and source.get('isArchived') is False and not source.get('launchedInstance'),'Invalid enrolled source identity/lifecycle')
    props=source.get('sourceProperties',{});hints=props.get('identificationHints',{});require(not hints.get('awsInstanceID') and uuid(hints.get('vmWareUuid'))==uuid(c['biosUuid']) and str(hints.get('hostname','')).lower()==c['hostname'],'BIOS/hostname/cloud identity mismatch')
    osname=props.get('os',{}).get('fullString','').lower();require(('windows' in osname) if c['os']=='WINDOWS' else bool(osname) and 'windows' not in osname,'OS family mismatch')
    disks=props.get('disks');require(type(disks) is list and sorted((d.get('deviceName'),d.get('bytes')) for d in disks)==sorted((d['deviceName'],d['bytes']) for d in c['disks']),'Reported source disk manifest mismatch')
    settings=mgn.get_replication_configuration(sourceServerID=sid);require(settings.get('sourceServerID')==sid,'Replication configuration identity mismatch');reported=settings.get('replicatedDisks');require(type(reported) is list and len(reported)==len(c['disks']) and sorted((d.get('deviceName'),d.get('isBootDisk')) for d in reported)==sorted((d['deviceName'],d['isBootDisk']) for d in c['disks']),'Selected replication disk/boot manifest mismatch')
    desired={'stagingAreaSubnetId':c['staging'],'associateDefaultSecurityGroup':False,'replicationServersSecurityGroupsIDs':sorted(c['groups']),'ebsEncryption':'CUSTOM','ebsEncryptionKeyArn':c['kms'],'dataPlaneRouting':'PRIVATE_IP','createPublicIP':False,'internetProtocol':'IPV4','defaultLargeStagingDiskType':'GP3','useFipsEndpoint':False,'storeSnapshotOnLocalZone':False}
    def matching(value):return all((sorted(value.get(k,[])) if k=='replicationServersSecurityGroupsIDs' else value.get(k))==v for k,v in desired.items()) and not value.get('outpostSnapshotLocation') and value.get('storageConfiguration',{}).get('storageType','EBS')=='EBS'
    stopped=source.get('lifeCycle',{}).get('state')=='STOPPED' and source.get('dataReplicationInfo',{}).get('dataReplicationState')=='STOPPED'
    if mode!='handoff':require(stopped,'Source must still be stopped before settings/start')
    require(not settings.get('outpostSnapshotLocation') and settings.get('storeSnapshotOnLocalZone',False) is False and settings.get('storageConfiguration',{}).get('storageType','EBS')=='EBS','Existing LocalZone/Outpost/FSx replication is outside this bootstrap')
    if mode=='inspect-source':write_receipt(folder,'SOURCE-RECEIPT.json','source',sha,c,sid)
    if mode in ('apply-settings','start-replication'):
        require(confirm_source==sid and confirm_sha==sha,'Explicit source/config confirmation required');receipt(folder/('SOURCE-RECEIPT.json' if mode=='apply-settings' else 'SETTINGS-RECEIPT.json'),'source' if mode=='apply-settings' else 'settings',sha,c['account'],sid)
        current,current_sha=read_json(folder/'BOOTSTRAP-CONFIG.json');require(current_sha==sha and current==c,'Config changed during inspection')
        if mode=='start-replication':require(matching(settings),'Current settings differ from approved private configuration')
        journal=folder/('APPLY-SETTINGS-REQUEST.json' if mode=='apply-settings' else 'START-REPLICATION-REQUEST.json')
        with journal.open('x',encoding='utf-8') as f:json.dump({'action':mode,'sourceServerID':sid,'configSha256':sha,'createdEpoch':time.time(),'result':'reserved-investigate-if-incomplete'},f)
        if mode=='apply-settings':
            mgn.update_replication_configuration(sourceServerID=sid,**desired);readback=mgn.get_replication_configuration(sourceServerID=sid);require(readback.get('sourceServerID')==sid and matching(readback),'Settings readback mismatch');write_receipt(folder,'SETTINGS-RECEIPT.json','settings',sha,c,sid)
        else:
            started=mgn.start_replication(sourceServerID=sid);require(started.get('sourceServerID')==sid and started.get('arn')==arn,'Ambiguous start response identity; investigate reserved request')
    result={'stage':mode,'sourceServerID':sid,'sourceArn':arn,'biosUuid':c['biosUuid'],'userProvidedID':c['userId'],'configSha256':sha,'region':c['region'],'account':c['account'],'observedBeforeActionReplicationState':source.get('dataReplicationInfo',{}).get('dataReplicationState'),'readyForPilot':False,'readOnly':mode not in ('apply-settings','start-replication')}
    if mode=='handoff':
        require(matching(settings),'Approved settings changed');launch=mgn.get_launch_configuration(sourceServerID=sid);require(launch.get('sourceServerID')==sid and type(launch.get('ec2LaunchTemplateID')) is str and re.fullmatch(r'lt-[0-9a-f]{17}',launch['ec2LaunchTemplateID']),'Launch configuration identity/template mismatch');result['ec2LaunchTemplateID']=launch['ec2LaunchTemplateID'];result['nextBuilder']='aws_service_mgn_pilot';(folder/'PILOT-HANDOFF.json').write_text(json.dumps(result,indent=2)+'\n',encoding='utf-8')
    return result
if __name__=='__main__':
    try:
        parser=argparse.ArgumentParser();parser.add_argument('mode',nargs='?',default='inspect');parser.add_argument('--confirm-source');parser.add_argument('--confirm-sha');args=parser.parse_args();folder=Path(__file__).resolve().parent;c,sha=read_json(folder/'BOOTSTRAP-CONFIG.json');print(json.dumps(operate(c,sha,folder,args.mode,args.confirm_source,args.confirm_sha),sort_keys=True))
    except Exception as e:print('Bootstrap stopped: '+type(e).__name__+'; inspect approved state and reserved request journals before retry. No automatic recovery.',file=sys.stderr);sys.exit(1)
`;
