/** Local Azure test-validation evidence. Caller verifies native Azure identities; this fragment performs no cloud calls. */
import{code}from'../lib-sh.js';
export const AZURE_TEST_RECEIPT_PS=code`
# A receipt is local validation evidence, not an authorization or an Azure service assertion.
# Root caller supplies current validated native source/replication/VM incarnation/network values.
function ConvertTo-AtkAzureReceiptCanonical {
  param($Value, [int] $Depth = 0)
  if ($Depth -gt 32) { throw 'Azure test configuration exceeds supported nesting.' }
  if ($null -eq $Value) { return 'null' }
  if ($Value -is [System.Collections.IDictionary]) {
    if (@($Value.get_Keys() | Where-Object { $_ -isnot [string] }).Count) { throw 'Azure test configuration requires string dictionary keys.' }
    [string[]] $keys = @($Value.get_Keys())
    [Array]::Sort($keys, [StringComparer]::Ordinal)
    $entries = foreach ($key in $keys) {
      if ($key -match '[\x00-\x1f\x7f]') { throw 'Invalid Azure test configuration key.' }
      (ConvertTo-Json -InputObject $key -Compress) + ':' + (ConvertTo-AtkAzureReceiptCanonical -Value $Value[$key] -Depth ($Depth + 1))
    }
    return '{' + ($entries -join ',') + '}'
  }
  if ($Value -is [string]) { return (ConvertTo-Json -InputObject $Value -Compress) }
  if ($Value -is [bool]) { if ($Value) { return 'true' }; return 'false' }
  if ($Value -is [System.Collections.IEnumerable]) {
    $entries = foreach ($entry in $Value) { ConvertTo-AtkAzureReceiptCanonical -Value $entry -Depth ($Depth + 1) }
    return '[' + ($entries -join ',') + ']'
  }
  if ($Value -is [byte] -or $Value -is [int16] -or $Value -is [int32] -or $Value -is [int64] -or $Value -is [decimal] -or $Value -is [double] -or $Value -is [single]) {
    if (($Value -is [double] -or $Value -is [single]) -and ([double]::IsNaN($Value) -or [double]::IsInfinity($Value))) { throw 'Invalid Azure test numeric configuration.' }
    return [string] (ConvertTo-Json -InputObject $Value -Compress)
  }
  throw 'Azure test configuration must contain explicit JSON scalar, array or dictionary values.'
}

function Get-AtkAzureTestBindingHash {
  param([Parameter(Mandatory)] [System.Collections.IDictionary] $Binding)
  $keys = @('planId','itemId','sourceUid','discoveredMachineId','replicationItemId','targetVmId','targetVmInstanceId','targetIpv4','targetSubnetId','configuration')
  if ($Binding.get_Count() -ne $keys.Count -or @($Binding.get_Keys() | Where-Object { $_ -cnotin $keys }).Count) { throw 'Incomplete or unknown Azure test binding fields.' }
  foreach ($key in $keys | Where-Object { $_ -ne 'configuration' }) {
    $value = $Binding[$key]
    if ($value -isnot [string] -or -not $value -or $value -cne $value.Trim() -or $value.Length -gt 4096 -or $value -match '[\x00-\x1f\x7f]') { throw 'Invalid Azure test identity binding.' }
  }
  if ($Binding.configuration -isnot [System.Collections.IDictionary] -or $Binding.configuration.get_Count() -eq 0) { throw 'Current planned Azure test configuration is required.' }
  $guid = [guid]::Empty
  if (-not [guid]::TryParse($Binding.targetVmInstanceId, [ref] $guid) -or $guid -eq [guid]::Empty) { throw 'Actual native Azure VM incarnation GUID is required.' }
  if ($Binding.targetVmId -notmatch '^/subscriptions/[0-9a-fA-F-]{36}/resourceGroups/[^/]+/providers/Microsoft[.]Compute/virtualMachines/[^/]+$' -or $Binding.targetSubnetId -notmatch '^/subscriptions/[0-9a-fA-F-]{36}/resourceGroups/[^/]+/providers/Microsoft[.]Network/virtualNetworks/[^/]+/subnets/[^/]+$') { throw 'Actual Azure VM and subnet resource identities are required.' }
  foreach ($key in 'discoveredMachineId','replicationItemId') { if ($Binding[$key] -notmatch '^/subscriptions/[0-9a-fA-F-]{36}/resourceGroups/[^/]+/providers/[^/]+/.+') { throw 'Actual discovered-machine and replication resource identities are required.' } }
  $ip = $null
  if (-not [System.Net.IPAddress]::TryParse($Binding.targetIpv4, [ref] $ip) -or $ip.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { throw 'Actual target private IPv4 is required.' }
  $b = $ip.GetAddressBytes()
  if (-not ($b[0] -eq 10 -or ($b[0] -eq 172 -and $b[1] -ge 16 -and $b[1] -le 31) -or ($b[0] -eq 192 -and $b[1] -eq 168))) { throw 'The finite Azure test validation profile requires an actual private IPv4 endpoint.' }
  $json = ConvertTo-AtkAzureReceiptCanonical -Value $Binding
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  if ($bytes.Length -gt 1048576) { throw 'Azure per-item test binding exceeds the supported bound.' }
  return [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
}

# Call FIRST, before new-test launch, job waiting, lookup or validation. Any subsequent failure stays failed.
function Clear-AtkAzureTestReceipt {
  param([Parameter(Mandatory)] [string] $Id, [switch] $DryRun)
  if ($DryRun) { return }
  $null = Set-AtkId -Path azure-migrate -Key "test:$Id" -Value 'failed'
  $null = Set-AtkId -Path azure-migrate -Key "test-receipt:$Id" -Value '{"v":1,"passed":false}'
}

# Validate must return exactly one bool true (not a nonempty string or command-output array).
# ReadCurrentBinding must perform the caller's fresh verified native target read after validation.
function Invoke-AtkAzureBoundTestValidation {
  param([Parameter(Mandatory)] [string] $Id,
        [Parameter(Mandatory)] [System.Collections.IDictionary] $Binding,
        [Parameter(Mandatory)] [scriptblock] $Validate,
        [Parameter(Mandatory)] [scriptblock] $ReadCurrentBinding,
        [switch] $DryRun)
  Clear-AtkAzureTestReceipt -Id $Id -DryRun:$DryRun
  if ($DryRun) { return $false }
  if ($Binding.itemId -cne $Id) { throw 'Azure test binding item differs from the requested item.' }
  $digest = Get-AtkAzureTestBindingHash -Binding $Binding
  $passed = & $Validate $Id $Binding.targetIpv4
  if ($passed -isnot [bool] -or -not $passed) { return $false }
  $current = & $ReadCurrentBinding
  if ($current -isnot [System.Collections.IDictionary] -or (Get-AtkAzureTestBindingHash -Binding $current) -cne $digest) { return $false }
  $receipt = @{ v = 1; itemId = $Id; bindingSha256 = $digest; passed = $true; completedAtUtc = [DateTime]::UtcNow.ToString('o') }
  $null = Set-AtkId -Path azure-migrate -Key "test-receipt:$Id" -Value ($receipt | ConvertTo-Json -Depth 4 -Compress)
  $null = Set-AtkId -Path azure-migrate -Key "test:$Id" -Value 'passed'
  return $true
}

# Cleanup may claim passed only for a current, independently read target/config binding.
# No active/bindable test target means no current pass; a legacy flag alone is insufficient.
function Test-AtkAzureCurrentTestPassed {
  param([Parameter(Mandatory)] [string] $Id, [System.Collections.IDictionary] $Binding, [switch] $DryRun)
  if ($DryRun -or $null -eq $Binding -or $Binding.itemId -cne $Id) { return $false }
  try {
    $raw = Get-AtkId -Path azure-migrate -Key "test-receipt:$Id"
    if (-not $raw) { return $false }
    $receipt = $raw | ConvertFrom-Json -AsHashtable -ErrorAction Stop
    if ($receipt.v -ne 1 -or $receipt.passed -isnot [bool] -or -not $receipt.passed -or $receipt.itemId -cne $Id -or $receipt.bindingSha256 -notmatch '^[a-f0-9]{64}$' -or -not $receipt.completedAtUtc) { return $false }
    return $receipt.bindingSha256 -ceq (Get-AtkAzureTestBindingHash -Binding $Binding)
  } catch { return $false }
}
`;
