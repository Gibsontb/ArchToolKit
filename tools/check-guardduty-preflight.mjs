/** Generated PowerShell with local CLI doubles; never changes GuardDuty or agents. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_GUARDDUTY_SERVICE as blueprint}from'../src/cloud/aws-guardduty-service.ts';
const work=mkdtempSync(join(WORK_TMP,'guardduty-preflight-'));
for(const mode of ['new','existing']){
 const directory=join(work,mode);mkdirSync(directory);const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',mode,detector:'a'.repeat(32),runtime:'ENABLED',eks_agent:'DISABLED',ec2_agent:'DISABLED',ecs_agent:'DISABLED'});if(r.findings.length)throw Error('Invalid fixture');writeFileSync(join(directory,'PREFLIGHT.ps1'),r.files['PREFLIGHT.ps1']);writeFileSync(join(directory,'mode.txt'),mode);
 writeFileSync(join(directory,'test.ps1'),String.raw`$ErrorActionPreference='Stop'
$mode=(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'mode.txt') -Raw).Trim()
$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='sentinel';$env:AWS_MAX_ATTEMPTS='9'
function global:aws {
 $global:LASTEXITCODE=0
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'true' -or $env:AWS_MAX_ATTEMPTS -ne '3' -or $args -notcontains 'us-east-1'){throw 'Missing scoped CLI controls'}
 if($case -eq 'api-error'){$global:LASTEXITCODE=1;return '{}'}
 if($args[0] -eq 'sts' -and $args[1] -eq 'get-caller-identity'){@{Account='123456789012'}|ConvertTo-Json -Compress;return}
 if($args[0] -ne 'guardduty'){throw 'Unexpected service'}
 if($args[1] -eq 'list-detectors'){
  $ids=if(($mode -eq 'new' -and $case -eq 'preexisting') -or ($mode -eq 'existing' -and $case -ne 'missing')){@('a'*32)}else{@()}
  @{DetectorIds=@($ids)}|ConvertTo-Json -Compress;return
 }
 if($args[1] -eq 'get-detector'){
  if($args -notcontains ('a'*32)){throw 'Wrong selected detector'}
  @{Status=$(if($case -eq 'disabled'){'DISABLED'}else{'ENABLED'});Features=@(@{Name='EKS_RUNTIME_MONITORING';Status=$(if($case -in @('legacy','legacy-agent-mismatch')){'ENABLED'}else{'DISABLED'});AdditionalConfiguration=@(@{Name='EKS_ADDON_MANAGEMENT';Status=$(if($case -eq 'legacy-agent-mismatch'){'ENABLED'}else{'DISABLED'})})})}|ConvertTo-Json -Depth 7 -Compress;return
 }
 throw 'A non-read GuardDuty operation was requested'
}
$cases=if($mode -eq 'new'){@('valid','preexisting','api-error')}else{@('valid','missing','disabled','legacy','legacy-agent-mismatch','api-error')}
foreach($case in $cases){
 $failure=$null
 try{& (Join-Path $PSScriptRoot 'PREFLIGHT.ps1') 6>$null}catch{$failure=$_.Exception.Message}
 if(($case -in @('valid','legacy') -and $failure) -or ($case -notin @('valid','legacy') -and -not $failure)){throw ($case+': '+$failure)}
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'sentinel' -or $env:AWS_MAX_ATTEMPTS -ne '9'){throw 'Caller settings not restored'}
}
`);
 const checked=spawnSync(process.env.POWERSHELL_PATH||join(process.env.SystemRoot||'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(directory,'test.ps1')],{encoding:'utf8',windowsHide:true,timeout:30000});if(checked.error)throw checked.error;if(checked.status!==0)throw Error(mode+': '+checked.stdout+checked.stderr);
}
console.log('Nine generated preflight cases passed: legacy transition, agent mismatch and restored CLI settings included. No AWS executable, detector or agent change. '+work);
