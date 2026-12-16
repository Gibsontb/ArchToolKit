export const DEFAULT_FILE_SHARE_GUIDE_FILE='AWS-NEW-FILE-SHARE.md';
export const DEFAULT_FILE_SHARE_GUIDE=`# New private FSx Windows SMB service

Apply backend and Foundation, then each selected environment using its exact landing_zone output. This profile creates the exact declared SSD capacity (integer32–65536GiB; undeclared defaults2048GiB), baseline128MBps throughput, seven-day automatic backups, a retained final backup, audit logging and a dedicated private access security group. Tier2/3 uses SINGLE_AZ_2; tier0/1 uses MULTI_AZ_1 with two actual app subnets in different AZs. The first selected Foundation app subnet is preferred. Terraform checks actual subnet VPC/AZ identity and that the region has at least three available standard AZs before creating Multi-AZ. Additional ec2:DescribeAvailabilityZones and ec2:DescribeSubnets read permissions are prerequisites, not granted by the package. It does not reduce nonproduction filesystem capacity by a VM planning percentage, join a client, invent a directory, create shares automatically or migrate data. ONTAP/NFS, custom throughput and other deployment modes remain outside this profile. Capacity is not a performance/SLO or quota guarantee; benchmark the128MBps baseline against the real workload. Changing deployment type on an existing filesystem may require replacement; this is new-service provisioning, not an in-place migration or data-preserving conversion.

Supply all eight owner inputs with NO defaults: existing AD DNS domain, actual DNS/DC IPs, approved OU, delegated filesystem administrator group, same-account/region join-secret ARN, approved SMB-client CIDRs, approved administration CIDRs and actual AD/DC/forest Global Catalog CIDRs. Directory/cloud-IAM questionnaire choices do not create an AD domain or approve SMB authentication. Run the AWS AD validation tool first; verify writable controllers, forest/domain DNS, AD sites, delegated computer-object rights, routing, NACLs, Windows firewalls and actual return paths. The finite access inputs use private IPv4 ranges. No route or external firewall approval is inferred.

The existing join secret must contain CUSTOMER_MANAGED_ACTIVE_DIRECTORY_USERNAME (no domain prefix) and CUSTOMER_MANAGED_ACTIVE_DIRECTORY_PASSWORD. Follow the AWS FSx documentation for the secret resource policy and KMS grants to fsx.amazonaws.com. Terraform references only its ARN; it does not fetch SecretString, create a password or silently change shared secret/key policies. Protect state, plans and CI inputs. The join service account and filesystem operator/client accounts have separate responsibilities. Do not move/delete/disable FSx computer objects or casually change their OU after creation.

Use filesystem_id, filesystem_dns_name and filesystem_remote_administration_endpoint from the actual applied environment outputs. Confirm the filesystem is AVAILABLE with the expected account/region/tags. From an owner-approved domain-joined Windows administration host with SMB and FSxRemoteAdmin access, review that environment's SETUP-SHARE.ps1. Supply the real output endpoints, an approved simple share/folder name, delegated administrator group and explicit reader/writer groups. The script defaults to a plan; -Apply requires an explicit operator action. Credentials are requested interactively in memory, never generated or committed.

The script refuses existing shares/directories rather than overwriting their ACLs. It creates only a new folder under D:\\share, installs explicit NTFS permissions retaining SYSTEM Full Control, creates the SMB share and enables share encryption/access-based enumeration. It requires server encryption and rejection of unencrypted access to be configured first through the reviewed FSxRemoteAdmin server setup below. SYSTEM must retain NTFS Full Control; access-based enumeration is not an authorization control. Share permissions and NTFS permissions both apply. A partial failure leaves its protected new folder for explicit reconciliation; no automatic purge, retry, deletion or rollback is performed.

Before -Apply, use the actual remote endpoint and delegated credential with Kerberos to inspect Get-FSxSmbServerConfiguration. For this new filesystem, review and explicitly set Set-FSxSmbServerConfiguration -EncryptData $True -RejectUnencryptedAccess $True through FSxRemoteAdmin if needed. This is a filesystem-wide owner change; do not blindly change an existing shared service. Inspect command help/current configuration and all affected clients first.

After setup, inspect Get-FSxSmbShare/Get-FSxSmbShareAccess and the NTFS ACL. From actual approved clients verify SMB3 encrypted connections, expected user read/write permissions and denial for an unapproved identity. Multi-AZ synchronous replication and failover are not backups and do not verify requested RPO/RTO. Native automatic backups run daily; seven-day retention is not backup frequency or an RPO guarantee. The target metadata retains the requested RPO/RTO, which may be tighter than this baseline. Design and schedule the required additional protected backup/recovery mechanism and prove restores; do not claim a four-hour RPO from daily backups. Test monitoring, quotas, maintenance, capacity and the real client/application workload before production acceptance. Generated filesystem/ACL code and offline validation are not proof of successful AD join, secret access, Windows administration, share readiness, performance or recovery. No guest/image/source/retirement automation is emitted; no live deployment or credentials were used during local verification.

References: https://docs.aws.amazon.com/fsx/latest/WindowsGuide/self-managed-AD.html ; https://docs.aws.amazon.com/fsx/latest/APIReference/API_SelfManagedActiveDirectoryConfiguration.html ; https://docs.aws.amazon.com/fsx/latest/WindowsGuide/managing-file-shares.html ; https://docs.aws.amazon.com/fsx/latest/WindowsGuide/encryption-in-transit.html .
`;

/** Owner-run Windows setup only; never invoked by Terraform, CI or this generator. */
export function fileShareSetupScript():string{return String.raw`#requires -Version 5.1
[CmdletBinding(SupportsShouldProcess=$true,ConfirmImpact='High')]
param(
 [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]+[A-Za-z0-9]$')][string]$FileSystemDnsName,
 [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9.-]+[A-Za-z0-9]$')][string]$RemoteAdministrationEndpoint,
 [Parameter(Mandatory)][ValidatePattern('^[A-Za-z][A-Za-z0-9_-]{0,63}$')][string]$ShareName,
 [Parameter(Mandatory)][ValidatePattern('^[A-Za-z][A-Za-z0-9_-]{0,63}$')][string]$FolderName,
 [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$AdministratorsGroup,
 [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$WritersGroup,
 [Parameter(Mandatory)][ValidateNotNullOrEmpty()][string]$ReadersGroup,
 [switch]$Apply
)
$ErrorActionPreference='Stop'
if ($FolderName -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$') { throw 'Choose an approved ordinary folder name.' }
if (@($AdministratorsGroup,$WritersGroup,$ReadersGroup | Select-Object -Unique).Count -ne 3) { throw 'Use distinct approved administrator, writer and reader groups.' }
$localPath='D:\share\'+$FolderName
$uncRoot='\\'+$FileSystemDnsName+'\D$'
if (-not $Apply) {
 [pscustomobject]@{Mode='PLAN_ONLY';Endpoint=$RemoteAdministrationEndpoint;Share=$ShareName;Path=$localPath;SystemFullControlRequired=$true;ExistingObjectsWillNotBeChanged=$true}
 return
}
if (-not $PSCmdlet.ShouldProcess($FileSystemDnsName,'Create one NEW protected NTFS folder and encrypted SMB share with the reviewed groups')) { return }
# Confirm both endpoints and target scope against the actual applied FSx outputs before entering credentials.
$credential=Get-Credential -Message 'Delegated FSx operator on the approved domain-joined administration host'
$session=$null
$drive='FSxSetup'+[Guid]::NewGuid().ToString('N').Substring(0,8)
try {
 $session=New-PSSession -ComputerName $RemoteAdministrationEndpoint -ConfigurationName FSxRemoteAdmin -Authentication Kerberos -Credential $credential
 $server=Invoke-Command -Session $session -ScriptBlock {Get-FSxSmbServerConfiguration}
 if (-not $server.EncryptData -or -not $server.RejectUnencryptedAccess) { throw 'Review and enforce server encryption/rejection of unencrypted clients first; no folder/share was created.' }
 $existing=Invoke-Command -Session $session -ScriptBlock {Get-FSxSmbShare -Name $Using:ShareName -ErrorAction SilentlyContinue}
 if ($existing) { throw 'Share already exists; reconcile it explicitly. No share/ACL overwrite is performed.' }
 New-PSDrive -Name $drive -PSProvider FileSystem -Root $uncRoot -Credential $credential -Scope Local | Out-Null
 $folder=$drive+':\share\'+$FolderName
 if (Test-Path -LiteralPath $folder) { throw 'Directory already exists; reconcile its NTFS ACL explicitly. No overwrite is performed.' }
 $groups=@($AdministratorsGroup,$WritersGroup,$ReadersGroup)
 $sids=@($groups | ForEach-Object {(New-Object System.Security.Principal.NTAccount($_)).Translate([System.Security.Principal.SecurityIdentifier])})
 $acl=New-Object System.Security.AccessControl.DirectorySecurity
 $acl.SetAccessRuleProtection($true,$false)
 $inherit=[System.Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'
 $propagation=[System.Security.AccessControl.PropagationFlags]::None
 $allow=[System.Security.AccessControl.AccessControlType]::Allow
 $system=New-Object System.Security.Principal.SecurityIdentifier('S-1-5-18')
 $acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule($system,'FullControl',$inherit,$propagation,$allow)))
 $rights=@('FullControl','Modify','ReadAndExecute')
 for($i=0;$i -lt 3;$i++) { $acl.AddAccessRule((New-Object System.Security.AccessControl.FileSystemAccessRule($sids[$i],$rights[$i],$inherit,$propagation,$allow))) }
 New-Item -ItemType Directory -Path $folder | Out-Null
 Set-Acl -LiteralPath $folder -AclObject $acl
 $verified=Get-Acl -LiteralPath $folder
 $systemFull=@($verified.Access | Where-Object {$_.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -eq 'S-1-5-18' -and $_.AccessControlType -eq 'Allow' -and ($_.FileSystemRights -band [System.Security.AccessControl.FileSystemRights]::FullControl) -eq [System.Security.AccessControl.FileSystemRights]::FullControl})
 if (-not $systemFull.Count) { throw 'SYSTEM Full Control verification failed. Protected folder retained for review; no share created.' }
 Invoke-Command -Session $session -ScriptBlock {New-FSxSmbShare -Credential $Using:credential -Name $Using:ShareName -Path $Using:localPath -FullAccess $Using:AdministratorsGroup -ChangeAccess $Using:WritersGroup -ReadAccess $Using:ReadersGroup -FolderEnumerationMode AccessBased -EncryptData $True}
 Invoke-Command -Session $session -ScriptBlock {Get-FSxSmbShare -Name $Using:ShareName;Get-FSxSmbShareAccess -Name $Using:ShareName}
 Write-Output 'New share configured. Actual encrypted client access, denied-user behavior and restore tests remain required; no application readiness is inferred.'
} finally {
 if($session){Remove-PSSession $session}
 Remove-PSDrive -Name $drive -ErrorAction SilentlyContinue
 $credential=$null
}
`;}
