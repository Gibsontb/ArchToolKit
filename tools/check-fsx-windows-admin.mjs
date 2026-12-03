/** Generated PowerShell with local command doubles; never contacts a domain or SMB host. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_FSX_WINDOWS_SERVICE as blueprint}from'../src/cloud/aws-fsx-windows-service.ts';
const work=mkdtempSync(join(WORK_TMP,'fsx-admin-')),built=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'shares',subnet:'subnet-00000001',standby:'subnet-00000002',groups:'sg-00000001',directory:'d-0123456789'});
if(built.findings.length)throw Error('Invalid admin fixture');writeFileSync(join(work,'SMB-CONFIG.ps1'),built.files['SMB-CONFIG.ps1']);
writeFileSync(join(work,'test.ps1'),String.raw`$ErrorActionPreference='Stop'
$id='fs-0123456789abcdef0';$owner='123456789012';$arn='arn:aws:fsx:us-east-1:'+ $owner +':file-system/'+$id;$endpoint='amznfsx01.corp.example.org'
$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='sentinel';$env:AWS_MAX_ATTEMPTS='9'
function global:terraform {
 $global:LASTEXITCODE=0
 if(($args -join ' ') -ne 'output -json smb_administration'){throw 'Unexpected state read'}
 @{id=$id;owner=$owner;arn=$arn;region='us-east-1';name='shares';endpoint=$(if($case -eq 'state-endpoint'){'unapproved.example.org'}else{$endpoint})}|ConvertTo-Json -Compress
}
function global:aws {
 $global:LASTEXITCODE=0
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'true' -or $env:AWS_MAX_ATTEMPTS -ne '3'){throw 'Missing CLI controls'}
 if($args -notcontains 'us-east-1'){throw 'Missing selected region'}
 if($args[0] -eq 'sts'){@{Account=$(if($case -eq 'caller'){'234567890123'}else{$owner});Arn='arn:aws:sts::123456789012:assumed-role/operator/session'}|ConvertTo-Json -Compress;return}
 if($args[0] -ne 'fsx' -or $args[1] -ne 'describe-file-systems' -or $args -notcontains $id){throw 'Unexpected AWS operation'}
 $fs=@{FileSystemId=$id;OwnerId=$owner;ResourceARN=$(if($case -eq 'identity'){'wrong'}else{$arn});FileSystemType='WINDOWS';Lifecycle=$(if($case -eq 'not-ready'){'CREATING'}else{'AVAILABLE'});SubnetIds=@('subnet-00000002','subnet-00000001');WindowsConfiguration=@{DeploymentType='MULTI_AZ_1';ActiveDirectoryId=$(if($case -eq 'directory'){'d-0000000000'}else{'d-0123456789'});RemoteAdministrationEndpoint=$endpoint}}
 if($case -eq 'subnets'){$fs.SubnetIds=@('subnet-00000003')}
 @{FileSystems=@($fs)}|ConvertTo-Json -Depth 8 -Compress
}
function global:Invoke-Command {
 param($ComputerName,$Authentication,$ConfigurationName,$ScriptBlock)
 if($ComputerName -cne $endpoint -or $Authentication -cne 'Kerberos' -or $ConfigurationName -cne 'FSxRemoteAdmin'){throw 'Unapproved remote target/authentication'}
 $global:remote++
 if($ScriptBlock.ToString().Contains('Set-FSx')){$global:writes++}
}
foreach($case in @('inspect','enforce','caller','identity','not-ready','directory','subnets','state-endpoint')){
 $global:remote=0;$global:writes=0;$failure=$null
 try{if($case -eq 'enforce'){& (Join-Path $PSScriptRoot 'SMB-CONFIG.ps1') -EnforceEncryption}else{& (Join-Path $PSScriptRoot 'SMB-CONFIG.ps1')}}catch{$failure=$_.Exception.Message}
 if($case -in @('inspect','enforce')){if($failure){throw ('Valid case failed: '+$failure)};if($remote -ne $(if($case -eq 'enforce'){2}else{1}) -or $writes -ne $(if($case -eq 'enforce'){1}else{0})){throw 'Wrong remote operation count'}}
 elseif(-not $failure -or $remote -ne 0 -or $writes -ne 0){throw ('Unsafe case: '+$case)}
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'sentinel' -or $env:AWS_MAX_ATTEMPTS -ne '9'){throw 'Caller settings changed'}
}
'Eight FSx administration cases passed; no AWS executable, remote host or SMB operation ran.'
`);
const result=spawnSync(process.env.POWERSHELL_PATH||join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(work,'test.ps1')],{encoding:'utf8',windowsHide:true,timeout:30000});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
