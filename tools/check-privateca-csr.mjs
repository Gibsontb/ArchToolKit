/** Actual PS5 CSR exporter using a fake Terraform command; no state/cloud/key access. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {privateCaCsrExport} from '../src/cloud/aws-privateca-files.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'privateca-csr-'));writeFileSync(join(work,'GET-CSR.ps1'),privateCaCsrExport);
writeFileSync(join(work,'test.ps1'),String.raw`param([string]$Root)
$ErrorActionPreference = 'Stop'
$global:Mode = 'success'
function global:terraform {
  if (($args -join ' ') -ne 'output -raw certificate_signing_request') { throw 'Unexpected state request.' }
  $global:LASTEXITCODE = $(if ($global:Mode -eq 'command-failed') { 1 } else { 0 })
  if ($global:Mode -eq 'private-key') { return "-----BEGIN PRIVATE KEY-----" }
  if ($global:Mode -eq 'invalid') { return 'not a CSR' }
  return (@('-----BEGIN CERTIFICATE REQUEST-----','AQID','-----END CERTIFICATE REQUEST-----') -join [Environment]::NewLine)
}
foreach ($case in @('success','existing','invalid','private-key','command-failed','missing-directory')) {
  $global:Mode = $case
  $target = Join-Path $Root ($case + '.pem')
  if ($case -eq 'existing') { [IO.File]::WriteAllText($target, 'Preserve existing owner file') }
  if ($case -eq 'missing-directory') { $target = Join-Path (Join-Path $Root 'absent') 'csr.pem' }
  $failed = $false
  try { $message = & (Join-Path $Root 'GET-CSR.ps1') -OutputPath $target } catch { $failed = $true }
  if ($failed -ne ($case -ne 'success')) { throw ('Wrong outcome: ' + $case) }
  if ($case -eq 'success') {
    $bytes = [IO.File]::ReadAllBytes($target)
    if ($bytes[0] -ne 45 -or [Text.Encoding]::UTF8.GetString($bytes) -notmatch '^-----BEGIN CERTIFICATE REQUEST-----') { throw 'Wrong encoding/BOM.' }
    if (($message -join '') -match 'AQID|BEGIN CERTIFICATE REQUEST') { throw 'CSR body leaked into output.' }
  } elseif ($case -eq 'existing') {
    if ([IO.File]::ReadAllText($target) -ne 'Preserve existing owner file') { throw 'Existing file overwritten.' }
  } elseif (Test-Path -LiteralPath $target) { throw ('Unexpected output file: ' + $case) }
}
Write-Output 'Six actual Windows PowerShell5 CSR export cases passed; synthetic envelope only, no real CSR/state/private keys.'
`);
const check=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',join(work,'test.ps1'),'-Root',work],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw new Error('Inspect '+work);console.log(work);
