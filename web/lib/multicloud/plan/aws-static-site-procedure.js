                                                                                                        
export const STATIC_SITE_GUIDE_FILE='AWS-NEW-STATIC-SITE.md';
export const STATIC_SITE_GUIDE=`# New static-site infrastructure and owner content publishing

The S3 origin is private, versioned and encrypted with a dedicated per-environment KMS key. CloudFront OAC signs origin reads; its bucket/key policies name only the actual distribution. CloudFront VIEWERS ARE PUBLIC and content is cached at global edge locations. A private origin is not a private/internal site. The saved internal classification and any security checkbox are not authorization to publish internal, CUI, classified, personal or secret content. Content release remains an explicit independent data-owner prerequisite; this tool neither grants approval nor changes classification.

## Deploy the actual infrastructure

Prepare protected state, review the selected commercial origin account/region and environments, apply Foundation first and each environment using its exact landing_zone output. No subnet or guest host is invented for S3/CloudFront. Review the plan, dedicated-key policy, OAC, versioning, public-access block, deletion protection and actual origin/distribution identity. This finite profile uses the actual generated CloudFront domain. No example.com aliases, Route53 records, ACM certificate, fake custom domain or sample content is supplied. Custom-domain declarations are held rather than discarded; an eventual custom domain requires its separately reviewed ownership/DNS and us-east-1 ACM certificate contract.

HTTPS-only viewer requests and always-signed HTTPS origin reads are configured. The AWS-managed default CloudFront certificate does NOT establish a configurable minimum TLS1.2 viewer policy: AWS requires other ViewerCertificate fields empty in default-hostname mode. Do not claim CIS/STIG/FIPS/ATO or a custom TLS minimum from this export. If that minimum or a private viewer boundary is mandatory, resolve the appropriate supported architecture before production. Price class is not a residency guarantee. WAF, viewer authorization, geofencing, access-log delivery/retention and application monitoring are not silently inferred.

## Publish only exact reviewed owner files

Build and review the real static assets outside this package. No index.html, 404 page, build tool, executable or application artifact is fabricated. The empty site is not a verified working application. The root object is index.html; publish that exact approved file when the site is intended to serve a homepage. Review scripts, dependencies, content types, cache policy and browser behavior independently.

After an authorized apply, save the exact application root's terraform output -json to a protected owner review file. Its one matching archtoolkit.static-site.publish-target record binds the environment, component, actual account/origin region/bucket/KMS key and distribution. Inspect it against state and the actual service. Prepare a separate reviewed manifest with version1, classification PUBLIC, dataOwnerReference, publicReleaseReference and explicit files rows containing localPath, key, sha256 and contentType. Those references describe an independently obtained owner release, not approval performed by this tool. Never relabel the saved internal workload or a CUI dataset merely to satisfy a manifest field.

Use publishing/Review-StaticContent.ps1 with -TerraformOutputs and -Manifest. It reads only the explicit manifest rows, checks their SHA256 and target/account/region/distribution through AWS CLI read calls, then prints exact per-file s3api put-object commands. It DOES NOT execute upload commands. An authorized owner must independently review and execute each printed command against a frozen reviewed build. Source files must remain unchanged after hashing/review; the command-review step is not an immutable signing or race-proof content approval service. Keep targets/manifests/console output in the approved review boundary. No recursive sync, directory walk, delete, guessed destination or bulk publishing is generated. PutObject creates a new version at an explicitly reviewed key; retain prior versions according to the owner schedule. Required publisher IAM/KMS permissions and actual content release are not created or verified by a reference string.

The CLI commands include expected-bucket-owner, exact region, explicit content type and the dedicated SSE-KMS key. Use least-privilege publishing credentials; never put credentials or secret values into assets, manifests or command lines. CloudFront may continue serving cached older content according to policy. After owner publishing, verify actual HTTPS responses, headers, content hashes, direct-origin denial, cache behavior, paths and recovery. An invalidation, deletion, TTL change or rollback is a separate reviewed action; none is issued here. A previous version is not an automatically tested rollback.

## State, recovery and limits

CloudFront distribution, bucket and key deletion protection require explicit ownership/state/data reconciliation before change or retirement. Existing unqualified stacks may use different physical names; do not automatically import, move/remove state, destroy resources or delete versions/backups to adopt this profile. Retain required content, logs and release records. Account/region, KMS/edge/network/client authorization, quotas, current prices and live acceptance remain owner checks. No deployment, content upload, invalidation or resource/API operation is executed while generating the package. GovCloud, DR, custom domains and non-public viewer architectures need separate qualification.

Primary references: https://docs.aws.amazon.com/cloudfront/latest/APIReference/API_ViewerCertificate.html ; https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html .
`;
/** Narrow command-review aid, not an uploader or an authorization framework. */
export function staticPublishReviewProgram(env                   ,component       )       {return String.raw`# Owner-run PowerShell5.1+ and AWSCLI. Read checks only; printed PutObject commands are NOT executed.
[CmdletBinding()] param([Parameter(Mandatory=$true)][string]$TerraformOutputs,[Parameter(Mandatory=$true)][string]$Manifest)
$ErrorActionPreference='Stop'
$expectedEnvironment=${JSON.stringify(env)}
$expectedComponent=${JSON.stringify(component)}
function Require([bool]$Condition,[string]$Message){if(-not $Condition){throw $Message}}
function Quote([string]$Value){return "'"+$Value.Replace("'","''")+"'"}
function AwsJson([string[]]$Arguments){$raw=& aws @Arguments;Require ($LASTEXITCODE -eq 0) 'AWS CLI read preflight failed; no publish commands emitted.';return ($raw|ConvertFrom-Json)}
$out=Get-Content -Raw -LiteralPath $TerraformOutputs|ConvertFrom-Json
$targets=@($out.PSObject.Properties|ForEach-Object{$_.Value.value}|Where-Object{$_.kind -eq 'archtoolkit.static-site.publish-target' -and $_.environment -eq $expectedEnvironment -and $_.component -eq $expectedComponent})
Require ($targets.Count -eq 1) 'Select one actual matching Terraform publishing target; no target is guessed.'
$target=$targets[0]
Require ($target.v -eq 1 -and $target.publicViewerAccess -eq $true -and $target.contentPublicationAuthorized -eq $false) 'Keep the actual public-viewer/unauthorized-content target declaration.'
Require ($target.account -match '^[0-9]{12}$' -and $target.region -match '^[a-z]{2}-[a-z]+-[0-9]+$') 'Review exact commercial account and origin region.'
Require ($target.distributionArn -eq ('arn:aws:cloudfront::'+$target.account+':distribution/'+$target.distributionId)) 'Distribution/account target mismatch.'
Require ($target.bucket -match '^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$' -and $target.kmsKeyArn -like ('arn:aws:kms:'+$target.region+':'+$target.account+':key/*')) 'Bucket/key target mismatch.'
$review=Get-Content -Raw -LiteralPath $Manifest|ConvertFrom-Json
Require ($review.version -eq 1 -and $review.classification -eq 'PUBLIC' -and -not [string]::IsNullOrWhiteSpace($review.dataOwnerReference) -and -not [string]::IsNullOrWhiteSpace($review.publicReleaseReference)) 'Independently obtain the owner PUBLIC content release first. This tool cannot approve internal/CUI/classified content.'
$rows=@($review.files);Require ($rows.Count -gt 0 -and $rows.Count -le 256) 'Manifest must contain1-256 explicit owner-reviewed file rows; no directory scan is performed.'
$seen=@{};$commands=@()
foreach($row in $rows){
 Require ($row.key -is [string] -and $row.key -ne '' -and $row.key -notmatch '[\x00-\x1f\x7f]' -and $row.key -notmatch '^/|(^|/)\.\.(/|$)' -and -not $seen.ContainsKey($row.key)) 'Use unique explicit relative object keys; no traversal/control characters.'
 Require ($row.sha256 -match '^[a-fA-F0-9]{64}$' -and $row.contentType -match '^[A-Za-z0-9!#$&^_.+-]+/[A-Za-z0-9!#$&^_.+-]+(?:;[A-Za-z0-9 =._-]+)?$') 'Each row needs an exact SHA256 and reviewed content type.'
 $file=Get-Item -LiteralPath $row.localPath;Require (-not $file.PSIsContainer -and -not ($file.Attributes -band [IO.FileAttributes]::ReparsePoint)) 'Use an explicit local regular reviewed file, not a directory/reparse point.'
 Require ((Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash -eq $row.sha256) 'Reviewed content hash mismatch; no publish commands emitted.'
 $seen[$row.key]=$true
 $args=@('s3api','put-object','--bucket',[string]$target.bucket,'--key',[string]$row.key,'--body',[string]$file.FullName,'--content-type',[string]$row.contentType,'--server-side-encryption','aws:kms','--ssekms-key-id',[string]$target.kmsKeyArn,'--expected-bucket-owner',[string]$target.account,'--region',[string]$target.region)
 $commands+=('aws '+(($args|ForEach-Object{Quote $_}) -join ' '))
}
Require ($seen.ContainsKey('index.html')) 'The default root object needs an explicit owner-reviewed index.html; no sample is created.'
$caller=AwsJson @('sts','get-caller-identity','--region',[string]$target.region,'--output','json');Require ($caller.Account -eq $target.account) 'Current CLI account differs from reviewed target.'
$location=AwsJson @('s3api','get-bucket-location','--bucket',[string]$target.bucket,'--expected-bucket-owner',[string]$target.account,'--region',[string]$target.region,'--output','json')
$actualRegion=[string]$location.LocationConstraint;if($actualRegion -eq ''){$actualRegion='us-east-1'}elseif($actualRegion -eq 'EU'){$actualRegion='eu-west-1'}
Require ($actualRegion -eq $target.region) 'Actual bucket region differs from reviewed target.'
$distribution=AwsJson @('cloudfront','get-distribution','--id',[string]$target.distributionId,'--region','us-east-1','--output','json')
Require ($distribution.Distribution.ARN -eq $target.distributionArn -and $distribution.Distribution.DomainName -eq $target.distributionDomain) 'Actual distribution differs from reviewed target.'
$origins=@($distribution.Distribution.DistributionConfig.Origins.Items|Where-Object{$_.DomainName -eq $target.bucketRegionalDomainName -and $_.OriginAccessControlId -eq $target.originAccessControlId})
Require ($origins.Count -eq 1) 'Actual origin/OAC differs from reviewed target.'
Write-Warning 'PUBLIC VIEWERS. Owner references are declarations, not independent authorization. Review every command and freeze its reviewed file before an authorized owner executes it. No upload was executed.'
$commands
`};
