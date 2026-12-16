param([string]$FixtureDirectory)
$ErrorActionPreference='Stop'
. (Join-Path $FixtureDirectory 'binding.ps1')
function Hold([scriptblock]$Action){$caught=$false;try{&$Action|Out-Null}catch{$caught=$true};if(-not $caught){throw 'Expected a held binding.'}}
$sub='11111111-2222-3333-4444-555555555555';$tenant='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';$bios='12345678-1234-1234-1234-123456789abc';$instance='22345678-1234-1234-1234-123456789abc';$disk='6000c299-7390-714b-91c1-8af030cfadf9';$vmInstance='32345678-1234-1234-1234-123456789abc'
$prefix='/subscriptions/'+$sub+'/resourceGroups/rg';$machine=$prefix+'/providers/Microsoft.OffAzure/VMwareSites/site/machines/exact';$prod=$prefix+'/providers/Microsoft.Network/virtualNetworks/prod';$testVnet=$prefix+'/providers/Microsoft.Network/virtualNetworks/test';$vmId=$prefix+'/providers/Microsoft.Compute/virtualMachines/target-test';$nicId=$prefix+'/providers/Microsoft.Network/networkInterfaces/test-nic'
$server=@{sourceType='VMware';sourceUid='vc.example.test|uuid:'+$bios;sourceOs='ubuntu-22.04';sourceVcenter='vc.example.test';network='prod';subnet='prod-app';vmName='target';size='Standard_D2s_v5';planId8='12345678'};$servers=@{item=$server}
$item=@{itemId='item';sourceUid=$server.sourceUid;sourceUuidKind='bios-guid';discoveredMachineId=$machine;biosGuid=$bios;instanceUuid=$instance;vCenterFqdn='vc.example.test';soleDiskUuid=$disk;testNetwork='test';testSubnet='test-app';ownerReviewReference='synthetic distinct test network and routing review'}
$declaration=@{kind='archtoolkit.azure-vmware-bindings';version=1;planId='plan';subscriptionId=$sub;tenantId=$tenant;projectName='project';projectResourceGroup='rg';items=@($item)};$file=Join-Path $FixtureDirectory 'owner.json';$declaration|ConvertTo-Json -Depth 12|Set-Content $file
$lz=@{subscription_id=$sub;location='eastus';network_ids=@{prod=$prod;test=$testVnet};subnet_ids=@{'prod-app'=$prod+'/subnets/app';'test-app'=$testVnet+'/subnets/app'};resource_group=@{prod='rg'}}
$script:context=@{Environment=@{Name='AzureCloud'};Subscription=@{Id=$sub};Tenant=@{Id=$tenant}}
$script:discoveryCalls=0;$script:discovered=[pscustomobject]@{Id=$machine;BiosGuid=$bios;InstanceUuid=$instance;VCenterFqdn='VC.EXAMPLE.TEST';IsDeleted=$false;Disk=@([pscustomobject]@{Uuid=$disk})}
$script:replication=[pscustomobject]@{Id=$prefix+'/providers/Microsoft.RecoveryServices/vaults/v/replicationFabrics/f/replicationProtectionContainers/c/replicationMigrationItems/r';ProviderSpecificDetail=@{VmwareMachineId=$machine;TargetVMName='target';TargetResourceGroupId=$prefix;TargetNetworkId=$prod;TestNetworkId=$testVnet;TargetVMSize='Standard_D2s_v5'}}
$script:vm=[pscustomobject]@{Id=$vmId;VmId=$vmInstance;Tags=@{atk_plan='12345678';atk_item='item'};Location='eastus';ProvisioningState='Succeeded';StorageProfile=@{OsDisk=@{OsType='Linux'}};NetworkProfile=@{NetworkInterfaces=@(@{Id=$nicId})}}
$script:nic=[pscustomobject]@{Id=$nicId;IpConfigurations=@(@{PrivateIpAddress='10.2.1.7';PrivateIpAddressVersion='IPv4';Subnet=@{Id=$testVnet+'/subnets/app'}})}
function Get-AzContext {return $script:context}
function Get-AzMigrateProject {param($Name,$ResourceGroupName,$SubscriptionId);return @{Id=$prefix+'/providers/Microsoft.Migrate/migrateProjects/project'}}
function Get-AzMigrateDiscoveredServer {param($ProjectName,$ResourceGroupName,$SourceMachineType,$SubscriptionId);$script:discoveryCalls++;return $script:discovered}
function Get-AzMigrateServerReplication {param($DiscoveredMachineId,$SubscriptionId);return $script:replication}
function Get-AzVirtualNetwork {param($ResourceGroupName,$Name);$id=if($Name -eq 'prod'){$prod}else{$testVnet};return @{Id=$id;Subnets=@(@{Id=$id+'/subnets/app'})}}
function Get-AzVM {param($ResourceGroupName,$Name);return $script:vm}
function Get-AzNetworkInterface {param($ResourceId);return $script:nic}
$bindings=Read-AtkAzureVmwareBindings -Path $file -PlanId plan -Servers $servers;$b=$bindings.itemsById.item;$scope=Get-AtkAzureVmwareScope $bindings $lz
$d=Get-AtkBoundAzureVmwareDiscovered $b $scope;$null=Get-AtkBoundAzureVmwareDiscovered $b $scope;if($script:discoveryCalls -ne 1){throw 'Discovery cache did not bound reads.'};$null=Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh;if($script:discoveryCalls -ne 2){throw 'Refresh did not reread current discovery.'}
$r=Get-AtkBoundAzureVmwareReplication $d $server $b $scope;$t=Get-AtkAzureVmwareTarget $server $b $scope -Test;if($t.targetVmId -ne $vmId -or $t.targetVmInstanceId -ne $vmInstance -or $t.targetIpv4 -ne '10.2.1.7'){throw 'Wrong native target binding.'}
$server.sourceUid='vc.example.test|uuid:'+$instance;$item.sourceUid=$server.sourceUid;$item.sourceUuidKind='instance-uuid';$declaration|ConvertTo-Json -Depth 12|Set-Content $file;$instanceBindings=Read-AtkAzureVmwareBindings $file plan $servers;$null=Get-AtkBoundAzureVmwareDiscovered $instanceBindings.itemsById.item $scope
$item.sourceUuidKind='bios-guid';$declaration|ConvertTo-Json -Depth 12|Set-Content $file;Hold{Read-AtkAzureVmwareBindings $file plan $servers};$server.sourceUid='vc.example.test|uuid:'+$bios;$item.sourceUid=$server.sourceUid;$declaration|ConvertTo-Json -Depth 12|Set-Content $file
$original=$script:discovered;$clone=[pscustomobject]@{Id=$machine+'-clone';BiosGuid=$bios;InstanceUuid='52345678-1234-1234-1234-123456789abc';VCenterFqdn='vc.example.test';IsDeleted=$false;Disk=@(@{Uuid=$disk})};$script:discovered=@($original,$clone);Hold{Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh};$script:discovered=$original;$null=Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh
$script:vm.VmId='42345678-1234-1234-1234-123456789abc';$fresh=Get-AtkAzureVmwareTarget $server $b $scope -Test;if($fresh.targetVmInstanceId -eq $t.targetVmInstanceId){throw 'Recreated target returned stale incarnation.'};$script:vm.VmId=$vmInstance
$script:context.Tenant.Id=$sub;Hold{Get-AtkAzureVmwareTarget $server $b $scope -Test};$script:context.Tenant.Id=$tenant
$script:discovered.BiosGuid=$instance;Hold{Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh};$script:discovered.BiosGuid=$bios
$script:discovered.IsDeleted=$true;Hold{Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh};$script:discovered.IsDeleted=$false
$script:discovered.Disk=@(@{Uuid=$disk},@{Uuid=$disk});Hold{Get-AtkBoundAzureVmwareDiscovered $b $scope -Refresh};$script:discovered.Disk=@(@{Uuid=$disk})
$script:replication.ProviderSpecificDetail.VmwareMachineId=$machine+'wrong';Hold{Get-AtkBoundAzureVmwareReplication $d $server $b $scope};$script:replication.ProviderSpecificDetail.VmwareMachineId=$machine
$b.testNetwork='prod';$b.testSubnet='prod-app';Hold{Get-AtkAzureVmwareNetworks $server $b $scope};$b.testNetwork='test';$b.testSubnet='test-app'
$script:vm.StorageProfile.OsDisk.OsType='Windows';Hold{Get-AtkAzureVmwareTarget $server $b $scope -Test};$script:vm.StorageProfile.OsDisk.OsType='Linux'
$script:vm.Tags.atk_item='other';Hold{Get-AtkAzureVmwareTarget $server $b $scope -Test};$script:vm.Tags.atk_item='item'
$script:nic.IpConfigurations[0].Subnet.Id=$prod+'/subnets/app';Hold{Get-AtkAzureVmwareTarget $server $b $scope -Test};$script:nic.IpConfigurations[0].Subnet.Id=$testVnet+'/subnets/app'
$server.sourceUid='vc.example.test|moid:vm-1';Hold{Read-AtkAzureVmwareBindings $file plan $servers};$server.sourceUid=$item.sourceUid
$raw=Get-Content -Raw $file;$dq=[char]34;$raw.Replace($dq+'version'+$dq+': 1',$dq+'version'+$dq+':1,'+$dq+'version'+$dq+':1')|Set-Content $file;Hold{Read-AtkAzureVmwareBindings $file plan $servers};$raw.Replace($dq+'version'+$dq+': 1',$dq+'version'+$dq+':1,'+$dq+'unknown'+$dq+':1')|Set-Content $file;Hold{Read-AtkAzureVmwareBindings $file plan $servers}
'PASS synthetic native PowerShell binding checks; Azure calls=0'

