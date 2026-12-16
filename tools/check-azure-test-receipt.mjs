/** Native PowerShell helper checks with explicitly MODELED storage/validation/target reads. No Azure/Ansible execution. */
import{mkdir,mkdtemp,writeFile,readFile}from'node:fs/promises';import{spawnSync}from'node:child_process';import path from'node:path';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{AZURE_TEST_RECEIPT_PS}from'../src/multicloud/plan/execute/paths/azure-test-receipt.ts';
const dir=await mkdtemp(path.resolve('.work/tmp/azure-test-receipt-')),helper=path.join(dir,'helper.ps1'),script=path.join(dir,'checks.ps1');await writeFile(helper,AZURE_TEST_RECEIPT_PS);
await writeFile(script,String.raw`
param([string] $Helper, [string] $Report)
$ErrorActionPreference = 'Stop'
. $Helper
$script:Store = @{}
function Get-AtkId { param($Path,$Key) return $script:Store[$Path + '/' + $Key] }
function Set-AtkId { param($Path,$Key,$Value) $script:Store[$Path + '/' + $Key] = $Value }
function Assert-Local { param([bool] $Value,[string] $Message) if (-not $Value) { throw $Message } }
function New-Binding { return @{ planId='SYNTHETIC-plan';itemId='w:synthetic';sourceUid='SYNTHETIC-vcenter|uuid:source';discoveredMachineId='/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/SYNTHETIC/providers/Microsoft.OffAzure/VMwareSites/site/machines/source';replicationItemId='/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/SYNTHETIC/providers/Microsoft.RecoveryServices/vaults/v/replicationFabrics/f/replicationProtectionContainers/c/replicationMigrationItems/r';targetVmId='/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/SYNTHETIC/providers/Microsoft.Compute/virtualMachines/test';targetVmInstanceId='22222222-2222-2222-2222-222222222222';targetIpv4='10.62.1.4';targetSubnetId='/subscriptions/11111111-1111-1111-1111-111111111111/resourceGroups/SYNTHETIC/providers/Microsoft.Network/virtualNetworks/test/subnets/app';configuration=@{ size='Standard_D2s_v5'; region='eastus'; testNetwork='SYNTHETIC-test'; disks=@(@{sourceDiskId='SYNTHETIC-boot';os=$true;targetSku='Premium_LRS'}) } } }
$cases = [Collections.Generic.List[string]]::new()
$b = New-Binding
$other = New-Binding
$other.configuration = [ordered]@{disks=$other.configuration.disks;testNetwork='SYNTHETIC-test';region='eastus';size='Standard_D2s_v5'}
Assert-Local ((Get-AtkAzureTestBindingHash $b) -ceq (Get-AtkAzureTestBindingHash $other)) 'Canonical configuration key order changed digest'
$cases.Add('canonical dictionary ordering')
$reserved=New-Binding;$reserved.configuration=@{Keys=@('fixed');Count=1;fixed='same';size='Standard_D2s_v5'}
$reservedOther=New-Binding;$reservedOther.configuration=@{Keys=@('fixed');Count=1;fixed='same';size='Standard_D4s_v5'}
Assert-Local ((Get-AtkAzureTestBindingHash $reserved) -cne (Get-AtkAzureTestBindingHash $reservedOther)) 'Dictionary member shadowing dropped config fields'
$cases.Add('reserved dictionary names cannot hide changed configuration')
$script:Store['azure-migrate/test:w:synthetic'] = 'passed'
Assert-Local (-not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b)) 'Legacy flag accepted'
$cases.Add('legacy-only pass rejected')
$script:Validated = 0
$ok = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {param($Id,$Ip) $script:Validated++; return $true} -ReadCurrentBinding {New-Binding}
Assert-Local ($ok -and (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding (New-Binding))) 'Current modeled validation did not bind'
$cases.Add('current modeled target binds passed receipt')
$failed = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {param($Id,$Ip) $script:Validated++; return $false} -ReadCurrentBinding {New-Binding}
Assert-Local (-not $failed -and $script:Validated -eq 2 -and -not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b)) 'Existing-target revalidation reused old pass'
$cases.Add('existing target revalidation failure invalidates')
$null = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {$true} -ReadCurrentBinding {New-Binding}
try { $null = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {throw 'SYNTHETIC validation failure'} -ReadCurrentBinding {New-Binding}; throw 'Missing callback failure' } catch { if ($_.Exception.Message -ne 'SYNTHETIC validation failure') { throw } }
Assert-Local ($script:Store['azure-migrate/test:w:synthetic'] -ceq 'failed' -and -not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b)) 'Failure retained a pass'
$cases.Add('validation exception leaves failed receipt')
$null = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {$true} -ReadCurrentBinding {New-Binding}
foreach ($key in 'sourceUid','targetVmInstanceId','targetIpv4','targetSubnetId') {
 $changed = New-Binding
 if ($key -eq 'targetIpv4') {$changed[$key]='10.62.1.5'} elseif($key -eq 'targetVmInstanceId') {$changed[$key]='33333333-3333-3333-3333-333333333333'} else {$changed[$key]+='-changed'}
 Assert-Local (-not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $changed)) ('Changed binding accepted: '+$key)
}
$changed = New-Binding; $changed.configuration.size='Standard_D4s_v5'
Assert-Local (-not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $changed)) 'Changed planned configuration accepted'
$cases.Add('source incarnation IP subnet and planned config changes rejected')
$changedDuringRead = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {$true} -ReadCurrentBinding {$x=New-Binding;$x.targetVmInstanceId='33333333-3333-3333-3333-333333333333';return $x}
Assert-Local (-not $changedDuringRead -and -not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b)) 'Target replacement during validation accepted'
$cases.Add('fresh post-validation incarnation mismatch rejected')
$notBool = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {'passed'} -ReadCurrentBinding {New-Binding}
Assert-Local (-not $notBool) 'Nonboolean validation output accepted'
$cases.Add('string passed cannot grant receipt')
$null = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {$true} -ReadCurrentBinding {New-Binding}
Assert-Local (-not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic')) 'Missing current target accepted'
$cases.Add('absent current target cannot claim cleanup pass')
$before = ($script:Store | ConvertTo-Json -Compress)
$dry = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {throw 'Dry run called validation'} -ReadCurrentBinding {throw 'Dry run read modeled target'} -DryRun
Assert-Local (-not $dry -and -not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b -DryRun) -and ($script:Store | ConvertTo-Json -Compress) -ceq $before) 'DryRun changed or granted receipt'
$cases.Add('dry run neither validates writes nor grants pass')
foreach ($patch in @(@{targetVmInstanceId=''},@{targetIpv4='8.8.8.8'},@{unknown='SYNTHETIC'})) {
 $invalid=New-Binding;foreach($k in $patch.Keys){$invalid[$k]=$patch[$k]};$rejected=$false;try{$null=Get-AtkAzureTestBindingHash $invalid}catch{$rejected=$true};Assert-Local $rejected 'Invalid binding accepted'
}
$cases.Add('missing incarnation publicIP and unknown fields rejected')
$null = Invoke-AtkAzureBoundTestValidation -Id 'w:synthetic' -Binding $b -Validate {$true} -ReadCurrentBinding {New-Binding}
Clear-AtkAzureTestReceipt -Id 'w:synthetic'
Assert-Local ($script:Store['azure-migrate/test:w:synthetic'] -ceq 'failed' -and -not (Test-AtkAzureCurrentTestPassed -Id 'w:synthetic' -Binding $b)) 'Pre-job invalidation retained pass'
$cases.Add('pre-job clear invalidates legacy and typed receipt')
@{status='PASS';cases=$cases.ToArray();nativePowerShell=$PSVersionTable.PSVersion.ToString();modeledStorage=$true;modeledValidation=$true;modeledTargetRead=$true;azureCalls=0;ansibleRuns=0} | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $Report -Encoding utf8
`);
const output=path.join(dir,'native-report.json'),run=spawnSync('pwsh',['-NoProfile','-NoLogo','-NonInteractive','-File',script,'-Helper',helper,'-Report',output],{encoding:'utf8',timeout:60000,maxBuffer:1024*1024,windowsHide:true});await writeFile(path.join(dir,'native.log'),(run.stdout??'')+(run.stderr??''));assert.equal(run.status,0,run.stderr||run.stdout);const native=JSON.parse((await readFile(output,'utf8')).replace(/^\uFEFF/,'')),proof={...native,helperSha256:createHash('sha256').update(AZURE_TEST_RECEIPT_PS).digest('hex'),helperSource:'src/multicloud/plan/execute/paths/azure-test-receipt.ts',helperExact:true,scope:'Actual emitted PowerShell functions; local cache, validation and target API results explicitly modeled. No Azure/Ansible/VM runtime qualification.'};await writeFile(path.join(dir,'report.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify({status:'PASS',cases:native.cases.length,report:path.join(dir,'report.json')}));
