import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {AWS_ACCOUNT_REGION_SERVICE} from '../src/cloud/aws-account-region-service.ts';

// Execute the actual exported script in Windows PowerShell with a local CLI double.
// No external AWS executable or network request is used.
const dir=mkdtempSync(resolve('.work/tmp/account-region-preflight-'));
const generated=AWS_ACCOUNT_REGION_SERVICE.build({aws_region:'af-south-1',account:'123456789012',operation:'ENABLE'});
assert.deepEqual(generated.findings,[]);
const cases=[
 {name:'ready',account:'123456789012',region:'af-south-1',status:'DISABLED',pass:true},
 {name:'already-enabled',account:'123456789012',region:'af-south-1',status:'ENABLED',pass:true},
 {name:'wrong-account',account:'210987654321',region:'af-south-1',status:'DISABLED',pass:false},
 {name:'wrong-region',account:'123456789012',region:'eu-south-1',status:'DISABLED',pass:false},
 {name:'in-flight',account:'123456789012',region:'af-south-1',status:'ENABLING',pass:false},
 {name:'cli-failure',account:'123456789012',region:'af-south-1',status:'DISABLED',pass:false,fail:true},
];
for(const c of cases){
 const file=resolve(dir,c.name+'.ps1');
 writeFileSync(file,`$ErrorActionPreference='Stop'
$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='prior-endpoint';$env:AWS_MAX_ATTEMPTS='7'
$script:reads=0
function aws {
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -cne 'true' -or $env:AWS_MAX_ATTEMPTS -cne '3'){throw 'CLI settings missing'}
 if($args -contains '--account-id'){throw 'Current-account request must omit AccountId'}
 if($args -contains 'enable-region' -or $args -contains 'disable-region'){throw 'Unexpected write'}
 $script:reads++
 $global:LASTEXITCODE=${c.fail?1:0}
 if($args[0] -eq 'sts'){@{Account='${c.account}'}|ConvertTo-Json -Compress}
 elseif($args[0] -eq 'account'){@{RegionName='${c.region}';RegionOptStatus='${c.status}'}|ConvertTo-Json -Compress}
 else{throw 'Unexpected command'}
}
$accepted=$false
try { & {
${generated.files['PREFLIGHT.ps1']}
};$accepted=$true } catch { Write-Host $_.Exception.Message }
if($accepted -ne $${c.pass}){throw 'Unexpected preflight outcome'}
if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -cne 'prior-endpoint' -or $env:AWS_MAX_ATTEMPTS -cne '7'){throw 'CLI settings not restored'}
if($script:reads -lt 1 -or $script:reads -gt 2){throw 'Unexpected read count'}
`);
 const r=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',file],{encoding:'utf8',timeout:15000});
 writeFileSync(resolve(dir,c.name+'.log'),(r.stdout??'')+(r.stderr??''));
 assert.equal(r.status,0,c.name+': '+r.stdout+r.stderr);
}
console.log(`${cases.length} exported PowerShell preflight cases passed: ${dir}`);
