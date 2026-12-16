/** Exact owner-declared source bindings and fresh native read checks; never an Azure authorization. */
export const AZURE_VMWARE_BINDING_PS = String.raw`
function Assert-AtkAzureBindingKeys {
  param($Value, [string[]] $Keys)
  if ($Value -isnot [System.Collections.IDictionary] -or $Value.Count -ne $Keys.Count) { throw 'Invalid Azure binding object fields.' }
  foreach ($key in $Value.Keys) { if ($Keys -cnotcontains $key) { throw 'Unknown Azure binding field.' } }
}
function Assert-AtkAzureJsonUnique {
  param([System.Text.Json.JsonElement] $Element)
  if ($Element.ValueKind -eq [System.Text.Json.JsonValueKind]::Object) {
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    foreach ($p in $Element.EnumerateObject()) {
      if (-not $seen.Add($p.Name)) { throw 'Duplicate Azure binding JSON field.' }
      Assert-AtkAzureJsonUnique $p.Value
    }
  } elseif ($Element.ValueKind -eq [System.Text.Json.JsonValueKind]::Array) { foreach ($v in $Element.EnumerateArray()) { Assert-AtkAzureJsonUnique $v } }
}
function Get-AtkAzureBindingText {
  param($Value)
  if ($Value -isnot [string] -or -not $Value.Length -or $Value.Length -gt 2048 -or $Value -cne $Value.Trim() -or $Value -match '[\x00-\x1f\x7f]') { throw 'Invalid Azure binding text.' }
  return $Value
}
function Get-AtkAzureBindingGuid {
  param($Value)
  $text = Get-AtkAzureBindingText $Value
  if ($text -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Azure binding requires an explicit canonical UUID.' }
  return $text.ToLowerInvariant()
}
function Get-AtkAzureBindingHost {
  param($Value)
  $text = Get-AtkAzureBindingText $Value
  if ($text -notmatch '^[a-zA-Z0-9](?:[a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?\.?$' -or $text.Contains('..')) { throw 'Azure binding requires an explicit vCenter host name or address.' }
  return $text.TrimEnd('.').ToLowerInvariant()
}
function Read-AtkAzureVmwareBindings {
  param([string] $Path, [string] $PlanId, $Servers)
  if (-not $Path -or -not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw 'Supply the reviewed Azure VMware bindings JSON file.' }
  if ((Get-Item -LiteralPath $Path).Length -gt 33554432) { throw 'Azure binding file exceeds the bounded local input size.' }
  $raw = [IO.File]::ReadAllText((Resolve-Path -LiteralPath $Path).Path)
  $options = [System.Text.Json.JsonDocumentOptions]::new(); $options.MaxDepth = 32
  $doc = [System.Text.Json.JsonDocument]::Parse($raw, $options)
  try { Assert-AtkAzureJsonUnique $doc.RootElement } finally { $doc.Dispose() }
  $v = ConvertFrom-Json -InputObject $raw -AsHashtable -Depth 32
  Assert-AtkAzureBindingKeys $v @('kind','version','planId','subscriptionId','tenantId','projectName','projectResourceGroup','items')
  if ($v.kind -cne 'archtoolkit.azure-vmware-bindings' -or $v.version -isnot [long] -and $v.version -isnot [int] -or $v.version -ne 1 -or $v.planId -cne $PlanId) { throw 'Azure binding kind, version or current plan differs.' }
  $v.subscriptionId = Get-AtkAzureBindingGuid $v.subscriptionId; $v.tenantId = Get-AtkAzureBindingGuid $v.tenantId
  foreach ($k in @('projectName','projectResourceGroup')) { $null = Get-AtkAzureBindingText $v[$k]; if ($v[$k] -notmatch '^[a-zA-Z0-9._()-]+$') { throw 'Invalid explicit Azure project scope.' } }
  if ($v.items -isnot [array] -or $v.items.Count -lt 1 -or $v.items.Count -gt 20000) { throw 'Azure bindings require a bounded nonempty item list.' }
  $byId = @{}; $sources = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal); $nativeIds = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
  foreach ($b in $v.items) {
    Assert-AtkAzureBindingKeys $b @('itemId','sourceUid','sourceUuidKind','discoveredMachineId','biosGuid','instanceUuid','vCenterFqdn','soleDiskUuid','testNetwork','testSubnet','ownerReviewReference')
    foreach ($k in $b.Keys) { $null = Get-AtkAzureBindingText $b[$k] }
    if (-not $Servers.Contains($b.itemId) -or $byId.ContainsKey($b.itemId) -or -not $sources.Add($b.sourceUid) -or -not $nativeIds.Add($b.discoveredMachineId)) { throw 'Duplicate, unknown or ambiguous Azure bound item.' }
    $s = $Servers[$b.itemId]
    if ($s.sourceType -ne 'VMware' -or $s.sourceOs -cne 'ubuntu-22.04' -or $s.sourceUid -cne $b.sourceUid) { throw 'This binding requires the exact owned VMware Ubuntu22.04 source UID.' }
    if ($b.sourceUuidKind -cnotin @('bios-guid','instance-uuid') -or $b.sourceUid -notmatch '^.+\|uuid:([0-9a-fA-F-]{36})$') { throw 'Declare BIOS-GUID or instance-UUID provenance for a UUID source identity; other identity forms remain held.' }
    $uidUuid = Get-AtkAzureBindingGuid $Matches[1]
    $b.biosGuid = Get-AtkAzureBindingGuid $b.biosGuid; $b.instanceUuid = Get-AtkAzureBindingGuid $b.instanceUuid
    $typed = if ($b.sourceUuidKind -ceq 'bios-guid') { $b.biosGuid } else { $b.instanceUuid }
    if ($uidUuid -cne $typed) { throw 'Source UUID differs from its explicitly declared native identity field.' }
    $b.vCenterFqdn = Get-AtkAzureBindingHost $b.vCenterFqdn
    if ((Get-AtkAzureBindingHost $s.sourceVcenter) -cne $b.vCenterFqdn) { throw 'Source vCenter differs from the reviewed binding.' }
    if ($b.discoveredMachineId -notmatch '^/subscriptions/([0-9a-fA-F-]{36})/resourceGroups/[^/?#]+/providers/Microsoft\.OffAzure/VMwareSites/[^/?#]+/machines/[^/?#]+$' -or $Matches[1].ToLowerInvariant() -cne $v.subscriptionId) { throw 'Discovered machine ARM ID differs from the explicit subscription/type.' }
    if ($b.soleDiskUuid -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') { throw 'Supply the actual sole native disk UUID.' }
    $byId[$b.itemId] = $b
  }
  foreach ($id in $Servers.Keys) { if ($Servers[$id].sourceType -eq 'VMware' -and -not $byId.ContainsKey($id)) { throw 'A VMware item is missing its explicit binding.' } }
  return @{ declaration = $v; itemsById = $byId; planId = $v.planId }
}
function Assert-AtkAzureVmwareContext {
  param($Scope)
  $v = $Scope.Bindings.declaration; $ctx = Get-AzContext -ErrorAction Stop
  if (-not $ctx -or $ctx.Environment.Name -cne 'AzureCloud' -or (Get-AtkAzureBindingGuid $ctx.Subscription.Id) -cne $v.subscriptionId -or (Get-AtkAzureBindingGuid $ctx.Tenant.Id) -cne $v.tenantId) { throw 'Current Azure commercial subscription or tenant differs from the reviewed binding.' }
}
function Get-AtkAzureVmwareScope {
  param($Bindings, $LandingZone)
  if ((Get-AtkAzureBindingGuid $LandingZone.subscription_id) -cne $Bindings.declaration.subscriptionId) { throw 'Foundation subscription differs from the reviewed binding.' }
  $scope = @{ Bindings = $Bindings; LandingZone = $LandingZone; discoveredById = $null; identityCounts = @{}; projectName = $Bindings.declaration.projectName; projectResourceGroup = $Bindings.declaration.projectResourceGroup }
  Assert-AtkAzureVmwareContext $scope
  $v = $Bindings.declaration
  $projects = @(Get-AzMigrateProject -Name $v.projectName -ResourceGroupName $v.projectResourceGroup -SubscriptionId $v.subscriptionId -ErrorAction Stop)
  $expected = '/subscriptions/' + $v.subscriptionId + '/resourceGroups/' + $v.projectResourceGroup + '/providers/Microsoft.Migrate/migrateProjects/' + $v.projectName
  if ($projects.Count -ne 1 -or $projects[0].Id -ine $expected) { throw 'The exact existing Azure Migrate project was not resolved; no project is created.' }
  $scope.Project = $projects[0]; return $scope
}
function Get-AtkBoundAzureVmwareDiscovered {
  param($Binding, $Scope, [switch] $Refresh)
  Assert-AtkAzureVmwareContext $Scope
  if ($Refresh -or $null -eq $Scope.discoveredById) {
    $v = $Scope.Bindings.declaration; $index = @{}; $counts = @{}
    $rows = @(Get-AzMigrateDiscoveredServer -ProjectName $v.projectName -ResourceGroupName $v.projectResourceGroup -SourceMachineType VMware -SubscriptionId $v.subscriptionId -ErrorAction Stop)
    foreach ($row in $rows) {
      $key = [string] $row.Id; if (-not $key) { throw 'Discovery returned a machine without native identity.' }; if ($index.ContainsKey($key)) { throw 'Discovery returned duplicate native machine IDs.' }; $index[$key] = $row
      if ($row.IsDeleted -is [bool] -and -not $row.IsDeleted) {
        $hostKey = ([string]$row.VCenterFqdn).TrimEnd('.').ToLowerInvariant()
        $identityKeys = @(('bios-guid|' + ([string]$row.BiosGuid).ToLowerInvariant() + '|' + $hostKey), ('instance-uuid|' + ([string]$row.InstanceUuid).ToLowerInvariant() + '|' + $hostKey))
        foreach ($identity in $identityKeys) { $counts[$identity] = 1 + [int]$counts[$identity] }
      }
    }
    $Scope.discoveredById = $index; $Scope.identityCounts = $counts
  }
  $d = $Scope.discoveredById[$Binding.discoveredMachineId]
  if (-not $d -or $d.Id -ine $Binding.discoveredMachineId -or $d.IsDeleted -isnot [bool] -or $d.IsDeleted -or (Get-AtkAzureBindingGuid $d.BiosGuid) -cne $Binding.biosGuid -or (Get-AtkAzureBindingGuid $d.InstanceUuid) -cne $Binding.instanceUuid -or (Get-AtkAzureBindingHost $d.VCenterFqdn) -cne $Binding.vCenterFqdn) { throw 'Current discovered native VMware identity differs from the reviewed binding.' }
  $typedUuid = if ($Binding.sourceUuidKind -ceq 'bios-guid') { $Binding.biosGuid } else { $Binding.instanceUuid }
  if ($Scope.identityCounts[$Binding.sourceUuidKind + '|' + $typedUuid + '|' + $Binding.vCenterFqdn] -ne 1) { throw 'The declared source UUID and vCenter identify more than one live discovered machine.' }
  $disks = @($d.Disk)
  if ($disks.Count -ne 1 -or $disks[0].Uuid -ine $Binding.soleDiskUuid) { throw 'Only the exact single native disk UUID is qualified; array order is not OS disk evidence.' }
  return $d
}
function Get-AtkAzureVmwareNetworks {
  param($Server, $Binding, $Scope)
  Assert-AtkAzureVmwareContext $Scope
  $lz = $Scope.LandingZone
  $n = @{ targetNetworkId = $lz.network_ids[$Server.network]; targetSubnetId = $lz.subnet_ids[$Server.subnet]; testNetworkId = $lz.network_ids[$Binding.testNetwork]; testSubnetId = $lz.subnet_ids[$Binding.testSubnet]; targetResourceGroup = $lz.resource_group[$Server.network] }
  foreach ($key in $n.Keys) { $null = Get-AtkAzureBindingText $n[$key] }
  if ($n.targetNetworkId -ieq $n.testNetworkId -or -not $n.targetSubnetId.StartsWith($n.targetNetworkId + '/subnets/', [StringComparison]::OrdinalIgnoreCase) -or -not $n.testSubnetId.StartsWith($n.testNetworkId + '/subnets/', [StringComparison]::OrdinalIgnoreCase)) { throw 'Supply distinct owner-reviewed test VNet/subnet and matching real Foundation subnet ownership; no production fallback.' }
  foreach ($pair in @(@($n.targetNetworkId,$n.targetSubnetId),@($n.testNetworkId,$n.testSubnetId))) {
    $id = $pair[0]
    if ($id -notmatch '^/subscriptions/([0-9a-fA-F-]{36})/resourceGroups/([^/?#]+)/providers/Microsoft\.Network/virtualNetworks/([^/?#]+)$' -or $Matches[1].ToLowerInvariant() -cne $Scope.Bindings.declaration.subscriptionId) { throw 'Foundation network differs from the bound subscription/type.' }
    $group = $Matches[2]; $name = $Matches[3]
    $native = @(Get-AzVirtualNetwork -ResourceGroupName $group -Name $name -ErrorAction Stop)
    if ($native.Count -ne 1 -or $native[0].Id -ine $id -or @($native[0].Subnets | Where-Object { $_.Id -ieq $pair[1] }).Count -ne 1) { throw 'Actual VNet/subnet ownership differs from Foundation outputs.' }
  }
  $n.targetSubnetName = ($n.targetSubnetId -split '/')[-1]; $n.testSubnetName = ($n.testSubnetId -split '/')[-1]
  return $n
}
function Assert-AtkAzureVmwareReplication {
  param($Replication, $Discovered, $Server, $Binding, $Scope)
  $p = $Replication.ProviderSpecificDetail; $n = Get-AtkAzureVmwareNetworks $Server $Binding $Scope
  $rg = '/subscriptions/' + $Scope.Bindings.declaration.subscriptionId + '/resourceGroups/' + $n.targetResourceGroup
  if (-not $Replication.Id -or $p.VmwareMachineId -ine $Discovered.Id -or $p.TargetVMName -ine $Server.vmName -or $p.TargetResourceGroupId -ine $rg -or $p.TargetNetworkId -ine $n.targetNetworkId -or $p.TestNetworkId -ine $n.testNetworkId -or $p.TargetVMSize -ine $Server.size) { throw 'Current replication source or target configuration differs from the exact binding.' }
}
function Get-AtkBoundAzureVmwareReplication {
  param($Discovered, $Server, $Binding, $Scope)
  Assert-AtkAzureVmwareContext $Scope
  $rows = @(Get-AzMigrateServerReplication -DiscoveredMachineId $Discovered.Id -SubscriptionId $Scope.Bindings.declaration.subscriptionId -ErrorAction Stop)
  if ($rows.Count -eq 0) { return $null }; if ($rows.Count -ne 1) { throw 'Ambiguous native replication association.' }
  Assert-AtkAzureVmwareReplication $rows[0] $Discovered $Server $Binding $Scope
  return $rows[0]
}
function Get-AtkAzureVmwareTarget {
  param($Server, $Binding, $Scope, [switch] $Test)
  Assert-AtkAzureVmwareContext $Scope
  $n = Get-AtkAzureVmwareNetworks $Server $Binding $Scope; $name = $Server.vmName; $subnet = $n.targetSubnetId
  if ($Test) { $name += '-test'; $subnet = $n.testSubnetId }
  $rows = @(Get-AzVM -ResourceGroupName $n.targetResourceGroup -Name $name -ErrorAction Stop)
  $expected = '/subscriptions/' + $Scope.Bindings.declaration.subscriptionId + '/resourceGroups/' + $n.targetResourceGroup + '/providers/Microsoft.Compute/virtualMachines/' + $name
  if ($rows.Count -ne 1) { throw 'The exact target VM was not resolved.' }; $vm = $rows[0]
  if ($vm.Id -ine $expected -or $vm.ProvisioningState -cne 'Succeeded' -or $vm.StorageProfile.OsDisk.OsType -cne 'Linux' -or ([string]$vm.Location).Replace(' ','') -ine ([string]$Scope.LandingZone.location).Replace(' ','')) { throw 'Current target VM identity, region, OS or provisioning state is not qualified.' }
  $instance = Get-AtkAzureBindingGuid $vm.VmId; $refs = @($vm.NetworkProfile.NetworkInterfaces)
  if (-not $Server.planId8 -or $vm.Tags.atk_plan -cne $Server.planId8 -or $vm.Tags.atk_item -cne $Binding.itemId) { throw 'Actual target VM ownership tags differ from the current plan/item.' }
  if ($refs.Count -ne 1 -or -not $refs[0].Id) { throw 'The target requires exactly one native NIC.' }
  $nic = Get-AzNetworkInterface -ResourceId $refs[0].Id -ErrorAction Stop
  if ($nic.Id -ine $refs[0].Id) { throw 'Native NIC lookup differs from the target VM reference.' }
  $ips = @($nic.IpConfigurations | Where-Object { $_.PrivateIpAddressVersion -eq 'IPv4' -and $_.Subnet.Id -ieq $subnet })
  if ($ips.Count -ne 1 -or @($nic.IpConfigurations).Count -ne 1) { throw 'The target requires one explicit private IPv4 configuration in the expected subnet.' }
  $ip = [Net.IPAddress]::None
  if (-not [Net.IPAddress]::TryParse([string]$ips[0].PrivateIpAddress, [ref]$ip) -or $ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork -or $ip.Equals([Net.IPAddress]::Any) -or [Net.IPAddress]::IsLoopback($ip)) { throw 'The native target private IPv4 is missing or invalid.' }
  return @{ targetVmId = $vm.Id; targetVmInstanceId = $instance; vmId = $vm.Id; targetIpv4 = $ip.ToString(); targetSubnetId = $subnet; nicId = $nic.Id; model = $vm }
}
`;
