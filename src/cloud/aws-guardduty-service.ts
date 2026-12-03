import { error, type Finding } from '../core/findings.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { awsServiceModule, awsServiceRegion } from './aws-service-module.ts';

const features = [
  ['s3', 'S3_DATA_EVENTS', 'S3 data-event protection'],
  ['eks', 'EKS_AUDIT_LOGS', 'EKS audit-log protection'],
  ['malware', 'EBS_MALWARE_PROTECTION', 'EC2 EBS malware protection'],
  ['rds', 'RDS_LOGIN_EVENTS', 'RDS login-event protection'],
  ['lambda', 'LAMBDA_NETWORK_LOGS', 'Lambda network-log protection'],
  ['runtime', 'RUNTIME_MONITORING', 'Runtime protection — EKS, EC2 and ECS Fargate'],
] as const;
const runtimeRegions=['us-east-1','us-east-2','us-west-1','us-west-2'];
const agents=[['eks_agent','EKS_ADDON_MANAGEMENT','EKS add-on'],['ec2_agent','EC2_AGENT_MANAGEMENT','EC2 security agent'],['ecs_agent','ECS_FARGATE_AGENT_MANAGEMENT','ECS Fargate agent']] as const;
export const AWS_GUARDDUTY_SERVICE = {
  id: 'aws_service_guardduty', label: 'Set up regional GuardDuty protection',
  description: 'Create a regional detector or configure selected protection plans on an existing detector, with a read-only account preflight.',
  emits: ['aws_guardduty_detector', 'aws_guardduty_detector_feature'],
  inputs: [
    awsServiceRegion,
    { id: 'mode', label: 'Detector setup', control: 'select', default: 'new', options: [{ value: 'new', label: 'Create detector in this account and region' }, { value: 'existing', label: 'Configure protection on an existing detector' }] },
    { id: 'detector', label: 'Existing detector ID', control: 'text', showWhen: { input: 'mode', equals: ['existing'] }, hint: 'Use the 32-character hexadecimal regional ID.' },
    { id: 'frequency', label: 'Updated finding publication frequency', control: 'select', default: 'FIFTEEN_MINUTES', showWhen: { input: 'mode', equals: ['new'] }, options: ['FIFTEEN_MINUTES', 'ONE_HOUR', 'SIX_HOURS'].map(value => ({ value, label: value })), hint: 'This workflow leaves an existing detector\'s settings and ownership unchanged.' },
    ...features.map(([id, , label]) => ({ id, label, control: 'select' as const, default: 'unmanaged', options: [{ value: 'unmanaged', label: 'Use existing / AWS defaults' }, { value: 'ENABLED', label: 'Enable protection plan' }, { value: 'DISABLED', label: 'Disable protection plan' }] })),
    ...agents.map(([id,,label])=>({id,label:label+' management',control:'select' as const,default:'review',showWhen:{input:'runtime',equals:['ENABLED']},options:[{value:'review',label:'Choose agent management'},{value:'ENABLED',label:'GuardDuty manages installation and updates'},{value:'DISABLED',label:'GuardDuty automated management disabled'}],hint:'Enabling permits managed installation/updates. Disabled management requires separately managed compatible agents. Runtime setup here is limited to four US commercial regions.'})),
  ],
  build(values): ReturnType<typeof awsServiceModule> {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.guardduty.' + path, message, { path }));
    const text=(key:string)=>{const value=values[key];if(value!==undefined&&typeof value!=='string')reject(key,'Use a text selection, not a saved array, object or flag.');return typeof value==='string'?value.trim():'';};
    const location = text('aws_region'), mode = text('mode'), detector = mode==='existing'?text('detector'):'', frequency = mode==='new'?text('frequency'):'';
    const states=Object.fromEntries(features.map(([id])=>[id,id==='runtime'&&values.runtime===undefined?'unmanaged':text(id)]));
    if (!['new', 'existing'].includes(mode)) reject('mode', 'Choose a new or existing detector.');
    if (mode === 'existing' && !/^[a-fA-F0-9]{32}$/.test(detector)) reject('detector', 'Enter a 32-character hexadecimal existing detector ID.');
    if (mode==='new'&&!['FIFTEEN_MINUTES', 'ONE_HOUR', 'SIX_HOURS'].includes(frequency)) reject('frequency', 'Choose a finding publication frequency.');
    for (const [id] of features) if (!['unmanaged', 'ENABLED', 'DISABLED'].includes(states[id]!)) reject(id, 'Choose the protection-plan behavior.');
    const agentStates=states.runtime==='ENABLED'?agents.map(([id,name])=>{const status=text(id);if(!['ENABLED','DISABLED'].includes(status))reject(id,'Choose automated agent management explicitly.');return{name,status};}):[];
    if(states.runtime==='ENABLED'&&!runtimeRegions.includes(location))reject('runtime','This runtime/agent setup is limited here to the four US commercial regions. Verify other regional protection offerings separately.');
    if(!awsServiceRegion.options!.some(option=>option.value===location))reject('aws_region','Select a supported region.');
    const selected = features.filter(([id]) => ['ENABLED', 'DISABLED'].includes(states[id]!));
    if (mode === 'existing' && !selected.length) reject('mode', 'Select at least one protection-plan change for an existing detector.');
    if(findings.length)return {...awsServiceModule(location,[],'',findings),files:{}};
    const reference = mode === 'new' ? 'aws_guardduty_detector.configured.id' : JSON.stringify(detector);
    const result = awsServiceModule(location, [
      ...(mode === 'new' ? [res('aws_guardduty_detector', 'configured', { enable: true, finding_publishing_frequency: frequency }, [blk('lifecycle', { prevent_destroy: true })])] : []),
      ...selected.map(([id, name]) => res('aws_guardduty_detector_feature', id, { detector_id: x(reference), name, status: states[id] },id==='runtime'&&agentStates.length?agentStates.map(agent=>blk('additional_configuration',agent)):[])),
      output('detector_id', reference),
    ], `# Regional GuardDuty detector and protection plans

## Prepare
Run PREFLIGHT.ps1 with an authorized AWS CLI identity before terraform plan. GuardDuty allows one detector per account and region. The existing-detector path manages only selected protection plans; coordinate with its Terraform owner and delegated security administrator. Organization policies may control member settings. Review regional availability, service-linked role permissions, trial status and recurring plan costs. Unmanaged plans retain existing/AWS defaults, which can include enabled paid plans. Review those defaults before applying.

## Implement
Run terraform init, terraform validate and terraform plan -out=service.tfplan. Check the selected account, region and each explicit enabled/disabled plan. Apply the reviewed saved plan. New detectors enable foundational threat detection. Existing detectors must already be enabled; their frequency and ownership are preserved. The form now includes Runtime Monitoring and explicit EKS/EC2/ECS Fargate agent-management choices. This runtime recipe is bounded to four US commercial regions. Organization-wide enrollment, finding export, AI features and notification routing remain separate workflows.

When runtime protection is enabled, choose all three agent-management states explicitly. Enabling management can install/update agents and create service/network dependencies; verify supported OS, kernels, architectures, EKS/ECS versions, permissions, private connectivity and resource selection tags. Disabling automated management does not establish runtime coverage; qualify separately installed agents and actual health/telemetry. Changing management can affect existing deployments. Runtime events, findings and metadata require the applicable civilian/DoD/State data, region, cryptographic, retention and authorization decisions; selecting a plan does not grant an ATO or approve agent deployment.

For legacy EKS runtime migration, preserve the existing EKS agent-management status. Preflight reads that status and blocks a mismatched or unconfirmed selection. AWS requires enabling Runtime Monitoring BEFORE disabling legacy EKS Runtime Monitoring, to preserve agent settings. This package submits only the new runtime feature in its update; the API does not accept both feature names in the same request. After the new runtime and agents have been verified healthy by the owner, coordinate the old Terraform/organization configuration and explicitly retire the legacy feature. It is not disabled automatically. For an existing detector runtime package, RETIRE-LEGACY-EKS.json supplies the separate reviewed cleanup request: aws guardduty update-detector --detector-id ${detector||'<existing-detector-id>'} --features file://RETIRE-LEGACY-EKS.json --region ${location}. Do not run it before new coverage acceptance; otherwise agent management or protection can be interrupted. Leaving the legacy plan enabled can continue its charges.

## Verify
Use aws guardduty get-detector --detector-id <output detector_id> --region ${location}. Confirm detector status, feature states and updated-finding frequency. Review service coverage and permissions for the selected plans. Coordinate a controlled sample-finding test with security operations and verify the existing downstream notification/response path. Review costs and findings after the billing/analysis processing interval.

## Recovery
Restore an explicit prior feature status through a reviewed plan. Removing a feature resource from Terraform does not disable that protection plan; set DISABLED explicitly when authorized. New detector deletion is blocked by prevent_destroy. Preserve required findings and approvals before changing that protection. Existing-detector deletion is outside this package. No automated remediation or claim of compliance/authorization is included.

https://docs.aws.amazon.com/guardduty/latest/APIReference/API_CreateDetector.html
`, findings);
    return { ...result, files: { ...result.files, 'PREFLIGHT.ps1': `$ErrorActionPreference = 'Stop'
function Read-GuardDutyMetadata([string[]]$Arguments) {
  $priorEndpoints=$env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS; $priorAttempts=$env:AWS_MAX_ATTEMPTS
  try {
    $env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS='true'; $env:AWS_MAX_ATTEMPTS='3'
    $json=aws @Arguments --region '${location}' --output json --no-cli-pager
    if($LASTEXITCODE -ne 0){throw 'Metadata request failed; no protection changes were made.'}
    return [string]::Join([Environment]::NewLine,@($json))
  } finally { $env:AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=$priorEndpoints; $env:AWS_MAX_ATTEMPTS=$priorAttempts }
}
$caller=(Read-GuardDutyMetadata @('sts','get-caller-identity'))|ConvertFrom-Json
if($caller.Account -notmatch '^[0-9]{12}$'){throw 'Unexpected operator account metadata.'}
Write-Host ('Operator account: '+$caller.Account+'; selected region: ${location}')
$detectorResponse = Read-GuardDutyMetadata @('guardduty','list-detectors')
if ($LASTEXITCODE -ne 0) { throw 'Could not list regional detectors. Check identity, permissions and region.' }
$regionalDetectorIds = @(($detectorResponse | ConvertFrom-Json).DetectorIds)
${mode === 'new' ? "if ($regionalDetectorIds.Count -ne 0) { throw 'A regional detector already exists. Use the existing-detector setup and coordinate ownership.' }" : `if ($regionalDetectorIds -notcontains '${detector}') { throw 'The selected detector is not in this account and region.' }
$detectorDetails = Read-GuardDutyMetadata @('guardduty','get-detector','--detector-id','${detector}')
if ($LASTEXITCODE -ne 0) { throw 'Could not read the selected detector.' }
if (($detectorDetails | ConvertFrom-Json).Status -ne 'ENABLED') { throw 'Enable the existing detector through its owner before changing protection plans.' }`}
${mode==='existing'&&states.runtime==='ENABLED'?`$legacy=@(($detectorDetails | ConvertFrom-Json).Features | Where-Object { $_.Name -eq 'EKS_RUNTIME_MONITORING' -and $_.Status -eq 'ENABLED' })
if ($legacy.Count -gt 0) {
  $legacyAgent=@($legacy[0].AdditionalConfiguration | Where-Object { $_.Name -eq 'EKS_ADDON_MANAGEMENT' })
  if($legacyAgent.Count -ne 1 -or $legacyAgent[0].Status -cne '${agentStates.find(agent=>agent.name==='EKS_ADDON_MANAGEMENT')!.status}') { throw 'Preserve the confirmed legacy EKS agent-management status in the new runtime selection before migration.' }
  Write-Host 'Legacy EKS transition: enable new runtime first, verify actual coverage, then use the separate legacy retirement request after owner acceptance.'
}`:''}
Write-Host 'Regional detector check passed. Review organization policy, feature support, ownership and pricing before applying.'
`,...(mode==='existing'&&states.runtime==='ENABLED'?{'RETIRE-LEGACY-EKS.json':JSON.stringify([{Name:'EKS_RUNTIME_MONITORING',Status:'DISABLED'}],null,2)+'\n'}:{}) } };
  },
} satisfies Blueprint;
