/** Actual emitted verbs under explicit command doubles. No Azure, SSH or Ansible execution. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {assembleMigrationProject,PROJECT_PARTS} from '../src/ui/multicloud/project.ts';
import {planModel} from '../src/ui/multicloud/plan-model.ts';
import {wavePlanFor} from '../src/ui/multicloud/wave-model.ts';
const input=process.argv[2]??'.work/tmp/azure-main-audit-s3XXP5/actual-public-azure-plan.json';
const plan=JSON.parse(await fs.readFile(input,'utf8')),m=planModel(plan);
const project=assembleMigrationProject({plan,decision:m.decision,design:m.design,waves:wavePlanFor(plan,m.decision)},{parts:PROJECT_PARTS.map(x=>x.id)});
const entry=Object.entries(project.files).find(([name])=>name.endsWith('/paths/azure-migrate/azmigrate.ps1'));assert.ok(entry);
const dir=await fs.mkdtemp(path.resolve('.work/tmp/azure-migrate-lifecycle-')),script=path.join(dir,'azmigrate.ps1'),checks=path.join(dir,'checks.ps1');await fs.writeFile(script,entry[1]);
await fs.writeFile(checks,String.raw`
param($Script,$Report)
$ErrorActionPreference='Stop'
$errors=$null;$tokens=$null;$ast=[Management.Automation.Language.Parser]::ParseFile($Script,[ref]$tokens,[ref]$errors)
if($errors.Count){throw ($errors|Out-String)}
foreach($f in $ast.FindAll({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst]},$false)){Invoke-Expression $f.Extent.Text}
$assignment=@($ast.FindAll({param($n) $n -is [Management.Automation.Language.AssignmentStatementAst] -and $n.Left.Extent.Text -ceq '$Verbs'},$false))
if($assignment.Count -ne 1){throw 'Missing actual emitted verb assignment'}
Invoke-Expression $assignment[0].Extent.Text
$script:Store=@{};$script:Atk=@{DryRun=$false};$script:Validated=0;$script:Outcome=$null;$script:JobFailure=$false;$script:ReplaceTarget=$false
$sub='11111111-1111-1111-1111-111111111111';$prefix='/subscriptions/'+$sub+'/resourceGroups/SYNTHETIC'
$script:Server=@{qualifiedScope=$true;sourceUid='SYNTHETIC|uuid:33333333-3333-3333-3333-333333333333';sourceVcenter='synthetic.test';sourceType='VMware';name='same-name';vmName='stable';network='prod';subnet='prod/app/a';testNetwork='test';size='Standard_D2s_v5'}
$Servers=@{'w:synthetic'=$script:Server}
$script:Replication=@{Id=$prefix+'/providers/Microsoft.RecoveryServices/vaults/v/replicationFabrics/f/replicationProtectionContainers/c/replicationMigrationItems/r';TestMigrateState='TestMigrationSucceeded';MigrationState='Replicating'}
$script:Target=@{targetVmId=$prefix+'/providers/Microsoft.Compute/virtualMachines/stable-test';targetVmInstanceId='22222222-2222-2222-2222-222222222222';targetIpv4='10.63.1.4';targetSubnetId=$prefix+'/providers/Microsoft.Network/virtualNetworks/test/subnets/app'}
function Get-AtkId{param($Path,$Key) return $script:Store[$Key]}
function Assert-AtkAzureValidationController{}
function Set-AtkId{param($Path,$Key,$Value) $script:Store[$Key]=$Value}
function Connect-AtkAzure{}
function Get-AtkLandingZone{return @{network_ids=@{test='SYNTHETIC-test'}}}
function Get-AtkTargetGroup{param($Network) return 'SYNTHETIC'}
function Get-AtkAzureBindingContext{param($Id) return @{planId='SYNTHETIC-plan';binding=@{itemId=$Id;ownerReviewReference='SYNTHETIC-review'};scope=@{}}}
function Get-AtkBoundAzureVmwareDiscovered{param($Binding,$Scope,[switch]$Refresh) return @{Id=$prefix+'/providers/Microsoft.OffAzure/VMwareSites/site/machines/m'}}
function Get-AtkBoundAzureVmwareReplication{param($Discovered,$Server,$Binding,$Scope) return $script:Replication}
function Get-AtkAzureVmwareNetworks{param($Server,$Binding,$Scope) return @{testNetworkId='SYNTHETIC-test';targetNetworkId='SYNTHETIC-prod'}}
function Get-AtkAzureVmwareTarget{param($Server,$Binding,$Scope,[switch]$Test) return $script:Target.Clone()}
function Invoke-AtkValidate{param($Id,$Address) $script:Validated++;if($script:ReplaceTarget){$script:Target.targetVmInstanceId='44444444-4444-4444-4444-444444444444'};return $true}
function Set-AtkOutcome{param($Status,$Message,$State,$Data) $script:Outcome=@{status=$Status;data=$Data}}
function Stop-Atk{param($Code,$Message) throw $Message}
function Invoke-AtkStep{param($Message,$Action) if($script:Atk.DryRun){return $null}; & $Action}
function Assert-AtkAzureTargetNameAbsent{param($Id,[switch]$Test)}
function Start-AzMigrateTestMigration{param($TargetObjectID,$TestNetworkID) return @{Id='SYNTHETIC-job'}}
function Wait-AtkJob{param($Job,$What) if($script:JobFailure){throw 'SYNTHETIC job failed'}}
function Start-AzMigrateTestMigrationCleanup{param($TargetObjectID) return @{Id='SYNTHETIC-cleanup'}}
function Assert-Local{param($Condition,$Message) if(-not $Condition){throw $Message}}
$cases=[Collections.Generic.List[string]]::new()
& $Verbs.test 'w:synthetic'
Assert-Local ($script:Validated -eq 1 -and $script:Store['test:w:synthetic'] -ceq 'passed') 'Existing successful test did not revalidate'
$cases.Add('existing test executes fresh bound validation')
$script:ReplaceTarget=$true
& $Verbs.test 'w:synthetic'
Assert-Local ($script:Outcome.status -ceq 'failed' -and $script:Store['test:w:synthetic'] -ceq 'failed') 'Replaced incarnation retained pass'
$cases.Add('replacement during validation rejects receipt')
$script:ReplaceTarget=$false;$script:JobFailure=$true;$script:Replication.TestMigrateState='None';$script:Store['test:w:synthetic']='passed'
try{& $Verbs.test 'w:synthetic';throw 'Expected job failure'}catch{if($_.Exception.Message -cne 'SYNTHETIC job failed'){throw}}
Assert-Local ($script:Store['test:w:synthetic'] -ceq 'failed') 'Job failure retained stale pass'
$cases.Add('test clears legacy receipt before failed job')
$script:JobFailure=$false;$script:Atk.DryRun=$true;$before=$script:Validated
& $Verbs.test 'w:synthetic'
Assert-Local ($script:Validated -eq $before -and $script:Store['test:w:synthetic'] -ceq 'failed') 'DryRun performed validation or granted pass'
$cases.Add('DryRun cannot validate or grant pass')
$script:Atk.DryRun=$false;$script:Store['test:w:synthetic']='passed'
& $Verbs.'test-cleanup' 'w:synthetic'
Assert-Local ($script:Outcome.data.passed -eq $false) 'No active target reused stale cleanup pass'
$cases.Add('cleanup absence cannot reuse legacy pass')
$script:Server.qualifiedScope=$false
try{& $Verbs.prepare 'w:synthetic';throw 'Expected unsupported scope hold'}catch{if($_.Exception.Message -notlike '*qualifies only*'){throw}}
$cases.Add('unsupported scope held before controller connection')
@{status='PASS';cases=@($cases);commandsModeled=$true;azureCalls=0;sshCalls=0;ansibleExecuted=$false;nativePowerShellSyntax=$true}|ConvertTo-Json -Depth 8|Set-Content -LiteralPath $Report -Encoding utf8NoBOM
`);
const output=path.join(dir,'report.json'),r=spawnSync('pwsh',['-NoProfile','-NonInteractive','-File',checks,script,output],{encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stdout+r.stderr);const report=JSON.parse(await fs.readFile(output));report.actualGeneratedScriptSha256=createHash('sha256').update(entry[1]).digest('hex');report.inputPlan=input;await fs.writeFile(output,JSON.stringify(report,null,2));console.log({dir,...report});
