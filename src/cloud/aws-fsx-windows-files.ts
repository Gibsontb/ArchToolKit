/** Bind remote administration to actual owned FSx metadata before using Kerberos. */
export function fsxWindowsAdministration(context:{region:string;partition:string;name:string;deployment:string;subnets:string[];ad:string;directory:string;domain:string}){
 return `param([switch]$EnforceEncryption)
$ErrorActionPreference='Stop'
$expected=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${btoa(JSON.stringify(context))}'))|ConvertFrom-Json
`+String.raw`
$raw=terraform output -json smb_administration
if($LASTEXITCODE -ne 0){throw 'Read the applied package state through the approved backend first.'}
$raw=[string]::Join([Environment]::NewLine,@($raw))
if([Text.Encoding]::UTF8.GetByteCount($raw) -gt 65536){throw 'Unexpected state output size.'}
$meta=$raw|ConvertFrom-Json
if($meta.id -cnotmatch '^fs-(?:[a-f0-9]{8}|[a-f0-9]{17})$' -or $meta.owner -cnotmatch '^[0-9]{12}$'){throw 'Unexpected file system identity.'}
$arn='arn:'+$expected.partition+':fsx:'+$expected.region+':'+$meta.owner+':file-system/'+$meta.id
if($meta.arn -cne $arn -or $meta.region -cne $expected.region -or $meta.name -cne $expected.name){throw 'Unexpected package ownership or region.'}
function Read-Aws([string[]]$Arguments){
 $prior=$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS;$attempts=$env:AWS_MAX_ATTEMPTS
 try{
  $env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true';$env:AWS_MAX_ATTEMPTS='3'
  $json=aws @Arguments --no-cli-pager
  if($LASTEXITCODE -ne 0){throw 'FSx metadata request failed; no remote command was authorized.'}
  return ($json|ConvertFrom-Json)
 }finally{$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=$prior;$env:AWS_MAX_ATTEMPTS=$attempts}
}
$caller=Read-Aws @('sts','get-caller-identity','--region',$expected.region,'--output','json')
if($caller.Account -cne $meta.owner -or $caller.Arn -cnotmatch ('^arn:'+$expected.partition+':(?:iam|sts)::'+$meta.owner+':[^\s]+$')){throw 'Use an approved operator in the file system owner account.'}
$response=Read-Aws @('fsx','describe-file-systems','--file-system-ids',$meta.id,'--region',$expected.region,'--output','json')
if(@($response.FileSystems).Count -ne 1){throw 'Expected one exact file system.'}
$fs=$response.FileSystems[0];$windows=$fs.WindowsConfiguration
if($fs.FileSystemId -cne $meta.id -or $fs.ResourceARN -cne $arn -or $fs.OwnerId -cne $meta.owner -or $fs.FileSystemType -cne 'WINDOWS' -or $fs.Lifecycle -cne 'AVAILABLE' -or $windows.DeploymentType -cne $expected.deployment){throw 'Actual file system ownership, type, availability or deployment differs.'}
$actualSubnets=@($fs.SubnetIds|Sort-Object -CaseSensitive);$expectedSubnets=@($expected.subnets|Sort-Object -CaseSensitive)
if(($actualSubnets -join ',') -cne ($expectedSubnets -join ',')){throw 'Actual file system subnets differ.'}
if($expected.ad -eq 'MANAGED' -and $windows.ActiveDirectoryId -cne $expected.directory){throw 'Actual managed directory differs.'}
if($expected.ad -eq 'SELF' -and $windows.SelfManagedActiveDirectoryConfiguration.DomainName -cne $expected.domain){throw 'Actual self-managed domain differs.'}
$endpoint=$windows.RemoteAdministrationEndpoint
if($endpoint -isnot [string] -or $endpoint.Length -gt 253 -or $endpoint -cnotmatch '^[A-Za-z0-9][A-Za-z0-9-]*(?:\.[A-Za-z0-9][A-Za-z0-9-]*)+$' -or $endpoint -cne $meta.endpoint){throw 'Actual FSx administration endpoint differs from state.'}
if ($EnforceEncryption) {
 Invoke-Command -ComputerName $endpoint -Authentication Kerberos -ConfigurationName FSxRemoteAdmin -ScriptBlock {Set-FSxSmbServerConfiguration -EncryptData $True -RejectUnencryptedAccess $True -Confirm:$False}
}
Invoke-Command -ComputerName $endpoint -Authentication Kerberos -ConfigurationName FSxRemoteAdmin -ScriptBlock {Get-FSxSmbServerConfiguration}
`;
}
