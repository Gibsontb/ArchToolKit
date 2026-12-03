/** One explicit job request, bound to the generated template and application. */
export function emrLauncher(context                                                                                                                                                                                                                                                               ){
return `param([switch]$Start)
$ErrorActionPreference = 'Stop'
$context = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${btoa(JSON.stringify(context))}')) | ConvertFrom-Json
`+String.raw`
function Assert-Expected($Actual, $Expected, [string]$Path) {
  if ($Expected -is [pscustomobject]) {
    if ($Actual -isnot [pscustomobject] -or @($Actual.PSObject.Properties).Count -ne @($Expected.PSObject.Properties).Count) { throw ('Unexpected object shape: ' + $Path) }
    foreach ($property in $Expected.PSObject.Properties) {
      $found = $Actual.PSObject.Properties[$property.Name]
      if ($null -eq $found -or $found.Name -cne $property.Name) { throw ('Missing approved field: ' + $Path) }
      Assert-Expected $found.Value $property.Value ($Path + '.' + $property.Name)
    }
  } elseif ($Expected -is [array]) {
    if ($Actual -isnot [array] -or $Actual.Count -ne $Expected.Count) { throw ('Unexpected list: ' + $Path) }
    for ($i=0; $i -lt $Expected.Count; $i++) { Assert-Expected $Actual[$i] $Expected[$i] ($Path + '[' + $i + ']') }
  } elseif ($Expected -is [string]) {
    if ($Actual -isnot [string] -or $Actual -cne $Expected) { throw ('Unexpected approved value: ' + $Path) }
  } elseif ($Expected -is [bool]) {
    if ($Actual -isnot [bool] -or $Actual -ne $Expected) { throw ('Unexpected flag: ' + $Path) }
  } elseif ($Expected -is [int] -or $Expected -is [long]) {
    if (($Actual -isnot [int] -and $Actual -isnot [long]) -or $Actual -ne $Expected) { throw ('Unexpected count: ' + $Path) }
  } else { throw ('Unsupported expected value: ' + $Path) }
}
function Read-State([string]$OutputName) {
  $raw = terraform output -json $OutputName
  if ($LASTEXITCODE -ne 0) { throw 'Read this applied package state through the approved backend.' }
  $raw = [string]::Join([Environment]::NewLine, @($raw))
  if ([Text.Encoding]::UTF8.GetByteCount($raw) -gt 65536) { throw 'State output exceeds64KiB.' }
  return ($raw | ConvertFrom-Json)
}
function Read-AwsJson([string[]]$Arguments) {
  $priorEndpoints=$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS; $priorAttempts=$env:AWS_MAX_ATTEMPTS
  try {
    $env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true'; $env:AWS_MAX_ATTEMPTS='1'
    $raw=aws @Arguments --no-cli-pager
    if ($LASTEXITCODE -ne 0) { throw 'AWS request failed; preserve and reconcile the approved request before retrying.' }
    return ($raw | ConvertFrom-Json)
  } finally { $env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=$priorEndpoints; $env:AWS_MAX_ATTEMPTS=$priorAttempts }
}
$job=Read-State 'start_job_request'
if ($job -isnot [pscustomobject] -or $job.applicationId -isnot [string] -or $job.applicationId -cnotmatch '^[0-9a-z]{1,64}$') { throw 'Invalid exact application ID.' }
$expected=$context.job
$expected | Add-Member -NotePropertyName applicationId -NotePropertyValue $job.applicationId
Assert-Expected $job $expected 'job'
if (-not $Start) { $job | ConvertTo-Json -Depth 20; Write-Host 'Preview only. No job submitted or AWS CLI invoked; Terraform may read its protected remote backend.'; return }
$meta=Read-State 'application_metadata'
$applicationArn='arn:'+$context.partition+':emr-serverless:'+$context.region+':'+$context.account+':/applications/'+$job.applicationId
$expectedMeta=[pscustomobject]@{arn=$applicationArn;account=$context.account;region=$context.region;name=$context.name}
Assert-Expected $meta $expectedMeta 'metadata'
$identity=Read-AwsJson @('sts','get-caller-identity','--region',$context.region,'--output','json')
if ($identity.Account -cne $context.account -or $identity.Arn -cnotmatch ('^arn:'+ $context.partition +':(?:iam|sts)::'+$context.account+':[^\s]+$')) { throw 'Unexpected operator account or caller identity.' }
$description=Read-AwsJson @('emr-serverless','get-application','--application-id',$job.applicationId,'--region',$context.region,'--output','json')
$app=$description.application
if ($app.arn -cne $applicationArn -or $app.applicationId -cne $job.applicationId -or $app.name -cne $context.name -or $app.releaseLabel -cne $context.release -or $app.type -cne 'SPARK' -or $app.architecture -cne $context.architecture -or $app.state -notin @('CREATED','STOPPED','STARTED')) { throw 'Unexpected application identity, release, architecture or state.' }
if ($app.maximumCapacity.cpu -notmatch ('^'+$context.cpu+'\s*vCPU$') -or $app.maximumCapacity.memory -notmatch ('^'+($context.cpu*4)+'\s*GB$') -or $app.maximumCapacity.disk -notmatch ('^'+($context.cpu/4*20)+'\s*GB$')) { throw 'Application maximum capacity changed.' }
if ($app.autoStartConfiguration.enabled -ne $true -or $app.autoStopConfiguration.enabled -ne $true -or $app.autoStopConfiguration.idleTimeoutMinutes -ne $context.idle) { throw 'Application automatic start/idle-stop configuration changed.' }
if ($null -ne $app.initialCapacity -and @($app.initialCapacity.PSObject.Properties).Count -gt 0) { throw 'Unreviewed pre-initialized capacity.' }
if ($context.network -eq 'YES') {
  $actualNetwork=[pscustomobject]@{subnets=@($app.networkConfiguration.subnetIds|Sort-Object -CaseSensitive);groups=@($app.networkConfiguration.securityGroupIds|Sort-Object -CaseSensitive)}
  $expectedNetwork=[pscustomobject]@{subnets=@($context.subnets|Sort-Object -CaseSensitive);groups=@($context.groups|Sort-Object -CaseSensitive)}
  Assert-Expected $actualNetwork $expectedNetwork 'network'
} elseif ($app.networkConfiguration.subnetIds -or $app.networkConfiguration.securityGroupIds) { throw 'Unexpected VPC network configuration.' }
$public=Read-AwsJson @('s3api','get-public-access-block','--bucket',$context.bucket,'--expected-bucket-owner',$context.account,'--region',$context.region,'--output','json')
foreach ($flag in @('BlockPublicAcls','IgnorePublicAcls','BlockPublicPolicy','RestrictPublicBuckets')) { if ($public.PublicAccessBlockConfiguration.$flag -ne $true) { throw 'All four script-bucket public-access blocks are required.' } }
$object=Read-AwsJson @('s3api','head-object','--bucket',$context.bucket,'--key',$context.key,'--expected-bucket-owner',$context.account,'--region',$context.region,'--output','json')
if ($object.ServerSideEncryption -cnotin @('AES256','aws:kms','aws:kms:dsse')) { throw 'Unqualified script-object encryption.' }
if ($context.kms -and $object.ServerSideEncryption -cnotlike 'aws:kms*') { throw 'The selected script key requires a matching KMS-encrypted object.' }
if ($object.ServerSideEncryption -clike 'aws:kms*' -and $object.SSEKMSKeyId -cne $context.kms) { throw 'Script object key differs from the approved regional key.' }
$job | Add-Member -NotePropertyName clientToken -NotePropertyValue ([guid]::NewGuid().ToString())
$requestPath=Join-Path $PSScriptRoot ('start-request-'+$job.clientToken+'.json')
[IO.File]::WriteAllText($requestPath,($job|ConvertTo-Json -Depth 20),(New-Object Text.UTF8Encoding($false)))
Write-Host ('Preserved idempotent request: '+$requestPath)
$response=Read-AwsJson @('emr-serverless','start-job-run','--cli-input-json',('file://'+$requestPath),'--region',$context.region,'--output','json')
if ($response.applicationId -cne $job.applicationId -or $response.jobRunId -isnot [string] -or $response.jobRunId -cnotmatch '^[0-9a-z]{1,64}$' -or $response.arn -cne ($applicationArn+'/jobruns/'+$response.jobRunId)) { throw 'Missing or unexpected job acceptance identity; preserve and reconcile the request before retrying.' }
$response|ConvertTo-Json -Depth 10
Write-Host 'Job request accepted. Record JobRunId and inspect get-job-run; completion is not yet verified.'
`;
}
