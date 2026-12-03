import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_ECS_SERVICE} from '../src/cloud/aws-ecs-service.ts';
import {AWS_ECS_APP_SERVICE} from '../src/cloud/aws-ecs-app-service.ts';
const cluster='arn:aws:ecs:us-east-1:123456789012:cluster/production';
const base={aws_region:'us-east-1',name:'application',cluster,task:'arn:aws:ecs:us-east-1:123456789012:task-definition/api:12',execution_role:'arn:aws:iam::123456789012:role/EcsExecution',image:'123456789012.dkr.ecr.us-east-1.amazonaws.com/application@sha256:'+'a'.repeat(64),subnets:'subnet-0123456789abcdef0',groups:'sg-0123456789abcdef0'};
const dir=mkdtempSync(resolve('.work/tmp/fargate-capacity-preflight-'));
const cases=[
 {id:'new_mixed_ready',pass:true,reads:2},
 {id:'existing_spot_ready',existing:true,pass:true,reads:3},
 {id:'wrong_caller',account:'210987654321',pass:false,reads:1},
 {id:'missing_provider',missing:true,pass:false,reads:2},
 {id:'inactive_provider',status:'INACTIVE',pass:false,reads:2},
 {id:'duplicate_provider',duplicate:true,pass:false,reads:2},
 {id:'missing_cluster_association',existing:true,associated:false,pass:false,reads:3},
 {id:'wrong_cluster',existing:true,wrongCluster:true,pass:false,reads:3},
 {id:'cli_failure',cliFailure:true,pass:false,reads:1},
];
for(const c of cases){
 const form=c.existing?AWS_ECS_SERVICE:AWS_ECS_APP_SERVICE,result=form.build({...defaultValues(form),...base,capacity_mode:c.existing?'spot':'mixed',capacity_base:1,capacity_on_demand_weight:1,capacity_spot_weight:1});assert.deepEqual(result.findings,[]);
 const file=resolve(dir,c.id+'.ps1');
 writeFileSync(file,`$ErrorActionPreference='Stop'
$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='prior';$env:AWS_MAX_ATTEMPTS='7';$script:reads=0
function aws {
 if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -cne 'true' -or $env:AWS_MAX_ATTEMPTS -cne '3'){throw 'Metadata settings missing'}
 $script:reads++;$global:LASTEXITCODE=${c.cliFailure?1:0}
 if($args[0] -ceq 'sts' -and $args[1] -ceq 'get-caller-identity'){@{Account='${c.account??'123456789012'}'}|ConvertTo-Json -Compress}
 elseif($args[0] -ceq 'ecs' -and $args[1] -ceq 'describe-capacity-providers'){
  $providerRows=@();if($args -ccontains 'FARGATE'){$providerRows+=@{name='FARGATE';status='ACTIVE'}}
  if(${c.missing?'$false':'$true'}){$providerRows+=@{name='FARGATE_SPOT';status='${c.status??'ACTIVE'}'}}
  if(${c.duplicate?'$true':'$false'}){$providerRows+=@{name='FARGATE_SPOT';status='ACTIVE'}}
  @{capacityProviders=$providerRows;failures=@()}|ConvertTo-Json -Depth 6 -Compress
 }
 elseif($args[0] -ceq 'ecs' -and $args[1] -ceq 'describe-clusters'){
  @{clusters=@(@{clusterArn='${c.wrongCluster?cluster+'-other':cluster}';status='ACTIVE';capacityProviders=@(${c.associated===false?"'FARGATE'":"'FARGATE','FARGATE_SPOT'"})});failures=@()}|ConvertTo-Json -Depth 6 -Compress
 }
 else{throw 'Unexpected command; only reviewed read operations are allowed'}
}
$accepted=$false
try{&{
${result.files['CAPACITY-CHECK.ps1']}
};$accepted=$true}catch{Write-Host $_.Exception.Message}
if($accepted -ne $${c.pass}){throw 'Unexpected preflight result'}
if($script:reads -ne ${c.reads}){throw ('Unexpected metadata read count: '+$script:reads)}
if($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -cne 'prior' -or $env:AWS_MAX_ATTEMPTS -cne '7'){throw 'CLI settings not restored'}
`);
 const run=spawnSync('C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',file],{encoding:'utf8',timeout:15000,windowsHide:true});writeFileSync(resolve(dir,c.id+'.log'),(run.stdout??'')+(run.stderr??''));assert.equal(run.status,0,c.id+': '+run.stdout+run.stderr);
}
console.log(cases.length+' exported PowerShell capacity checks passed with a local CLI double: '+dir);
