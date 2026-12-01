/** Actual exported PS5 engine-capacity preflight with fake read-only aws function. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{AWS_AURORA_SERVICE as b}from'../src/cloud/aws-aurora-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'aurora-capacity-test-')),fixtures=[];
for(const mode of ['provisioned','active','paused']){const result=b.build({...defaultValues(b),aws_region:'us-east-1',name:'application-db',version:'16.6',subnets:'subnet-0123456789abcdef0,subnet-0123456789abcdef1',groups:'sg-0123456789abcdef0',capacity:mode==='provisioned'?'provisioned':'serverless',min_acu:mode==='paused'?0:0.5,max_acu:mode==='paused'?256:128});if(result.findings.length)throw Error(JSON.stringify(result.findings));const file=join(work,mode+'.ps1');writeFileSync(file,result.files['CHECK-CAPACITY.ps1']);fixtures.push({mode,file});}writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.ps1'),String.raw`$ErrorActionPreference = 'Stop'
function global:aws {
 $global:Calls++
 if ($args[0] -ne 'rds' -or $args[1] -ne 'describe-db-engine-versions' -or $args -notcontains 'aurora-postgresql' -or $args -notcontains '16.6' -or $args -notcontains 'us-east-1') { throw 'Unexpected AWS operation' }
 $global:LASTEXITCODE = 0
 if ($global:Case -eq 'api') { $global:LASTEXITCODE = 1; return '{}' }
 $version = @{ Engine = 'aurora-postgresql'; EngineVersion = '16.6'; Status = 'available'; ServerlessV2FeaturesSupport = @{ MinCapacity = 0; MaxCapacity = 256 } }
 switch ($global:Case) {
 'wrong-engine' { $version.Engine = 'aurora-mysql' }
 'wrong-version' { $version.EngineVersion = 'other' }
 'status' { $version.Status = 'deprecated' }
 'range-missing' { $version.Remove('ServerlessV2FeaturesSupport') }
 'range-min' { $version.ServerlessV2FeaturesSupport.MinCapacity = 1 }
 'range-max' { $version.ServerlessV2FeaturesSupport.MaxCapacity = 1 }
 'range-nan' { $version.ServerlessV2FeaturesSupport.MinCapacity = 'NaN' }
 'range-reversed' { $version.ServerlessV2FeaturesSupport.MinCapacity = 2; $version.ServerlessV2FeaturesSupport.MaxCapacity = 1 }
 }
 $versions = if ($global:Case -eq 'missing') { @() } elseif ($global:Case -eq 'duplicate') { @($version,$version) } else { @($version) }
 @{ DBEngineVersions = $versions } | ConvertTo-Json -Depth 8 -Compress
}
$count = 0
foreach ($fixture in (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'fixtures.json') -Raw | ConvertFrom-Json)) {
 foreach ($case in @('valid','api','missing','wrong-engine','wrong-version','status','duplicate','range-missing','range-min','range-max','range-nan','range-reversed')) {
  $global:Case = $case; $global:Calls = 0; $failure = $null
  try { & $fixture.file 6>$null | Out-Null } catch { $failure = $_.Exception.Message }
  $good = $case -eq 'valid' -or ($fixture.mode -eq 'provisioned' -and $case -like 'range-*')
  if ([bool]$failure -eq $good -or $global:Calls -ne 1) { throw ('Unexpected capacity preflight ' + $fixture.mode + '/' + $case + ': ' + $failure) }
  $count++
 }
}
Write-Host ($count.ToString()+' actual PS5 preflight cases pass; fake metadata only, no AWS/database operations.')
`);const check=spawnSync(process.env.POWERSHELL_PATH||'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(work,'test.ps1')],{encoding:'utf8',windowsHide:true,timeout:30000});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
