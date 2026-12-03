/** Exercise generated job submission with local AWS/Terraform functions only. */
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaultValues } from '../src/kit/blueprint.ts';
import { AWS_EMR_SERVERLESS_SERVICE } from '../src/cloud/aws-emr-serverless-service.ts';
import { WORK_TMP } from './work.mjs';
const work = mkdtempSync(join(WORK_TMP, 'emr-launcher-test-'));
const result = AWS_EMR_SERVERLESS_SERVICE.build({ ...defaultValues(AWS_EMR_SERVERLESS_SERVICE), aws_region: 'us-east-1', name: 'mock-spark', role: 'arn:aws:iam::123456789012:role/EmrExecution', script: 's3://application-artifacts/scripts/example.py' });
if (result.findings.length) throw new Error('Invalid EMR launcher fixture.');
writeFileSync(join(work, 'START.ps1'), result.files['START.ps1']);
writeFileSync(join(work,'JOB-TEMPLATE.json'),result.files['JOB-TEMPLATE.json']);
writeFileSync(join(work, 'harness.ps1'), String.raw`$ErrorActionPreference = 'Stop'
$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='sentinel';$env:AWS_MAX_ATTEMPTS='9'
function global:terraform {
  $global:LASTEXITCODE = 0
  if (($args -join ' ') -eq 'output -json start_job_request') {
    $job=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'JOB-TEMPLATE.json') -Raw | ConvertFrom-Json
    $job|Add-Member -NotePropertyName applicationId -NotePropertyValue 'app123'
    if ($global:case -eq 'state-role') { $job.executionRoleArn='wrong' }
    if ($global:case -eq 'state-timeout') { $job.executionTimeoutMinutes=480 }
    if ($global:case -eq 'state-params') { $job.jobDriver.sparkSubmit.sparkSubmitParameters+=' --conf spark.dynamicAllocation.maxExecutors=999' }
    if ($global:case -eq 'state-logs') { $job.configurationOverrides.monitoringConfiguration.cloudWatchLoggingConfiguration.logGroupName='unapproved' }
    if ($global:case -eq 'state-extra') { $job|Add-Member -NotePropertyName mode -NotePropertyValue 'STREAMING' }
    $job|ConvertTo-Json -Depth 12 -Compress
  } elseif (($args -join ' ') -eq 'output -json application_metadata') {
    @{ arn = 'arn:aws:emr-serverless:us-east-1:123456789012:/applications/app123'; account = '123456789012'; region = 'us-east-1'; name = 'mock-spark' } | ConvertTo-Json -Compress
  } else { throw 'Unexpected state query.' }
}
function global:aws {
  if ($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'true' -or $env:AWS_MAX_ATTEMPTS -ne '1') { throw 'Missing CLI endpoint/retry controls.' }
  $global:reads++; $request = @($args); $global:LASTEXITCODE = 0
  if ($request[0] -eq 'sts') { @{ Account = $(if ($global:case -eq 'account') { '000000000000' } else { '123456789012' }); Arn='arn:aws:sts::123456789012:assumed-role/operator/session' } | ConvertTo-Json -Compress; return }
  if ($request -notcontains 'us-east-1') { throw 'Unscoped regional request.' }
  if ($request[0] -eq 's3api') {
    if ($request -notcontains '--expected-bucket-owner' -or $request -notcontains '123456789012' -or $request -notcontains 'application-artifacts') { throw 'Unscoped object metadata request.' }
    if ($request[1] -eq 'get-public-access-block') { @{ PublicAccessBlockConfiguration = @{ BlockPublicAcls = $true; IgnorePublicAcls = $true; BlockPublicPolicy = $true; RestrictPublicBuckets = ($global:case -ne 'public') } } | ConvertTo-Json -Compress; return }
    if ($request[1] -ne 'head-object' -or $request -notcontains 'scripts/example.py') { throw 'Unexpected object request.' }
    if ($global:case -eq 'head-error') { $global:LASTEXITCODE = 1; return '{}' }
    if ($global:case -eq 'kms') { @{ ServerSideEncryption = 'aws:kms'; SSEKMSKeyId = 'unexpected-key' } | ConvertTo-Json -Compress } else { '{"ServerSideEncryption":"AES256"}' }
    return
  }
  if ($request[0] -ne 'emr-serverless') { throw 'Unexpected AWS service.' }
  if ($request[1] -eq 'get-application') {
    if ($request -notcontains 'app123') { throw 'Unexpected application query.' }
    $app=@{applicationId='app123';arn=$(if($global:case -eq 'application'){'wrong-app'}else{'arn:aws:emr-serverless:us-east-1:123456789012:/applications/app123'});name='mock-spark';releaseLabel=$(if($global:case -eq 'release'){'emr-0.0.0'}else{'emr-7.8.0'});type=$(if($global:case -eq 'type'){'HIVE'}else{'SPARK'});state=$(if($global:case -eq 'state'){'CREATING'}else{'CREATED'});architecture=$(if($global:case -eq 'architecture'){'ARM64'}else{'X86_64'});maximumCapacity=@{cpu=$(if($global:case -eq 'capacity'){'128 vCPU'}else{'16 vCPU'});memory='64 GB';disk='80 GB'};autoStartConfiguration=@{enabled=$true};autoStopConfiguration=@{enabled=$true;idleTimeoutMinutes=$(if($global:case -eq 'idle'){60}else{15})}}
    if($global:case -eq 'initial'){$app.initialCapacity=@{SPARK_DRIVER=@{workerCount=1}}}
    if($global:case -eq 'network'){$app.networkConfiguration=@{subnetIds=@('subnet-unapproved');securityGroupIds=@('sg-unapproved')}}
    @{application=$app}|ConvertTo-Json -Depth 8 -Compress;return
  }
  if ($request[1] -ne 'start-job-run') { throw 'Unexpected EMR operation.' }
  $global:starts++
  $index = [Array]::IndexOf($request, '--cli-input-json')
  if ($index -lt 0 -or -not $request[$index + 1].StartsWith('file://')) { throw 'Missing exact request file.' }
  $path = $request[$index + 1].Substring(7)
  $job = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
  if ($job.applicationId -ne 'app123' -or $job.executionRoleArn -ne 'arn:aws:iam::123456789012:role/EmrExecution' -or -not $job.clientToken) { throw 'Incorrect serialized job request.' }
  if ($global:case -eq 'submit-error') { $global:LASTEXITCODE = 1; return '{}' }
  if ($global:case -eq 'missing-id') { return '{}' }
  '{"jobRunId":"job123","applicationId":"app123","arn":"arn:aws:emr-serverless:us-east-1:123456789012:/applications/app123/jobruns/job123"}'
}
foreach ($scenario in @('preview','valid','state-role','state-timeout','state-params','state-logs','state-extra','account','application','release','type','state','architecture','capacity','idle','initial','network','public','kms','head-error','submit-error','missing-id')) {
  $global:case = $scenario; $global:starts = 0; $global:reads = 0; $failure = $null
  try { if ($scenario -eq 'preview') { $null = & (Join-Path $PSScriptRoot 'START.ps1') 6>$null } else { $null = & (Join-Path $PSScriptRoot 'START.ps1') -Start 6>$null } } catch { $failure = $_.Exception.Message }
  if ($scenario -in @('preview','valid')) { if ($failure) { throw ('Valid launcher case failed: ' + $failure) } } elseif (-not $failure) { throw ('Unsafe launcher case accepted: ' + $scenario) }
  $expected = if ($scenario -in @('valid','submit-error','missing-id')) { 1 } else { 0 }
  if ($global:starts -ne $expected) { throw ('Unexpected submission count: ' + $scenario) }
  if ($scenario -eq 'preview' -and $global:reads -ne 0) { throw 'Preview called AWS.' }
  if ($scenario -like 'state-*' -and $global:reads -ne 0) { throw 'Malformed job state caused AWS reads.' }
  if ($env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS -ne 'sentinel' -or $env:AWS_MAX_ATTEMPTS -ne '9') { throw 'Caller CLI settings not restored.' }
}
Write-Output 'Passed 22 local EMR launcher cases; no AWS executable or Spark job was run.'
`);
const executable = process.env.POWERSHELL_PATH || join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
const check = spawnSync(executable, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(work, 'harness.ps1')], { cwd: work, encoding: 'utf8', timeout: 60000, windowsHide: true });
if (check.stdout) process.stdout.write(check.stdout);
if (check.stderr) process.stderr.write(check.stderr);
if (check.error) throw check.error;
if (check.status !== 0) throw new Error('EMR launcher mock checks failed: ' + work);
console.log('Mock artifacts: ' + work);
const baseHarness=readFileSync(join(work,'harness.ps1'),'utf8');
for(const variant of [
  {id:'private-arm-small',cpu:8,architecture:'ARM64',release:'emr-7.14.0',private:'YES'},
  {id:'private-performance',cpu:64,architecture:'X86_64',release:'emr-spark-8.2.0',scaling:'performance-optimized',private:'YES'},
  {id:'custom-key-cost',cpu:32,architecture:'ARM64',release:'emr-spark-8.2.0',scaling:'cost-optimized',private:'NO',script_kms:'arn:aws:kms:us-east-1:123456789012:key/mrk-'+'a'.repeat(32)},
]){
  const directory=join(work,variant.id);mkdirSync(directory);
  const built=AWS_EMR_SERVERLESS_SERVICE.build({...defaultValues(AWS_EMR_SERVERLESS_SERVICE),aws_region:'us-east-1',name:'mock-spark',role:'arn:aws:iam::123456789012:role/EmrExecution',script:'s3://application-artifacts/scripts/example.py',subnets:'subnet-00000001,subnet-00000002',groups:'sg-00000001',...variant});
  if(built.findings.length)throw Error('Invalid variant '+variant.id);
  writeFileSync(join(directory,'START.ps1'),built.files['START.ps1']);writeFileSync(join(directory,'JOB-TEMPLATE.json'),built.files['JOB-TEMPLATE.json']);
  let harness=baseHarness.replace("else{'emr-7.8.0'}","else{'"+variant.release+"'}")
    .replace("architecture=$(if($global:case -eq 'architecture'){'ARM64'}else{'X86_64'})","architecture=$(if($global:case -eq 'architecture'){'"+(variant.architecture==='ARM64'?'X86_64':'ARM64')+"'}else{'"+variant.architecture+"'})")
    .replace("else{'16 vCPU'}","else{'"+variant.cpu+" vCPU'}").replace("memory='64 GB';disk='80 GB'","memory='"+variant.cpu*4+" GB';disk='"+variant.cpu/4*20+" GB'");
  if(variant.private==='YES')harness=harness.replace("if($global:case -eq 'initial')", "$app.networkConfiguration=@{subnetIds=@('subnet-00000002','subnet-00000001');securityGroupIds=@('sg-00000001')}\n    if($global:case -eq 'initial')");
  if(variant.script_kms)harness=harness.replace("'{\"ServerSideEncryption\":\"AES256\"}'","'"+JSON.stringify({ServerSideEncryption:'aws:kms',SSEKMSKeyId:variant.script_kms})+"'");
  writeFileSync(join(directory,'harness.ps1'),harness);
  const checked=spawnSync(executable,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(directory,'harness.ps1')],{cwd:directory,encoding:'utf8',timeout:60000,windowsHide:true});
  if(checked.status!==0)throw Error(variant.id+': '+checked.stdout+checked.stderr);
  console.log(variant.id+': '+checked.stdout.trim());
}
