import {bedrockClient,bedrockInferenceRegions,bedrockFipsRegions} from './aws-bedrock-files.ts';
import {renderFile} from '../terraform/hcl.ts';
import { error, type Finding } from '../core/findings.ts';
import type { Blueprint } from '../kit/blueprint.ts';
import { blk, dat, e, jsonencode, output, res, x } from '../terraform/blueprints/migration/common.ts';
import { awsServiceModule, awsServicePartition, awsServiceRegion } from './aws-service-module.ts';
export const AWS_BEDROCK_SERVICE = {
  id: 'aws_service_bedrock_inference', label: 'Integrate a role with regional Bedrock text inference',
  description: 'Check an on-demand foundation model, add exact-model invocation permissions to an existing role and export a credential-free Converse client with optional existing guardrail.',
  emits: ['aws_iam_role_policy'],
  inputs: [
    {...awsServiceRegion,options:awsServiceRegion.options!.filter(option=>bedrockInferenceRegions.includes(option.value))},
    { id: 'name', label: 'Integration policy name', control: 'text' },
    { id: 'role', label: 'Existing application IAM role ARN', control: 'text', hint: 'Role in the deployment account; trust and application credential delivery remain with the existing workload.' },
    { id: 'model', label: 'Regional foundation model ID', control: 'text', hint: 'Exact model ID from the regional Bedrock model list. Must support text, on-demand invocation and Converse; inference profiles/cross-region routing are separate workflows.' },
    { id: 'mode', label: 'Response mode', control: 'select', default: 'SYNC', options: [{ value: 'SYNC', label: 'Converse — complete response' }, { value: 'STREAM', label: 'ConverseStream — streaming response' }] },
    { id: 'project', label: 'Existing inference project ARN', control: 'text', hint: 'Optional commercial preview project in this account/region. Blank uses the regional default project; GovCloud retains regional inference without the commercial project preview.' },
    {id:'endpoint_mode',label:'API endpoint mode',control:'select',default:'STANDARD',options:[{value:'STANDARD',label:'Regional HTTPS'},{value:'FIPS',label:'FIPS control and runtime endpoints'}],hint:'FIPS is available in the reviewed US commercial, Canada Central and GovCloud regions. It does not establish model/data authorization.'},
    { id: 'tokens', label: 'Example maximum output tokens', control: 'number', default: 256, hint: '1–4096 in this client example, within the chosen model limit. This is not an account spending ceiling.' },
    { id: 'guardrail', label: 'Existing regional guardrail ARN', control: 'text', hint: 'Optional guardrail in this account/region; if supplied, the example client sends its configured version on every request.' },
    { id: 'guardrail_version', label: 'Existing guardrail version', control: 'text', hint: 'Required with a guardrail ARN; use a numbered published version or DRAFT for development.' },
  ],
  build(values): ReturnType<typeof awsServiceModule> {
    const findings: Finding[] = [];
    const reject = (path: string, message: string) => findings.push(error('aws.bedrock.' + path, message, { path }));
    const text=(path:string)=>{const value=values[path];if(value!==undefined&&typeof value!=='string')reject(path,'Use a text value, not a saved object, array, number or flag.');return typeof value==='string'?value.trim():'';};
    const region = text('aws_region'), partition = awsServicePartition(region), name = text('name'), role = text('role'), model = text('model'), mode = text('mode'), rawTokens=values.tokens, tokens = typeof rawTokens==='number'||(typeof rawTokens==='string'&&rawTokens.trim())?Number(rawTokens):NaN, guardrail = text('guardrail'), guardrailVersion = guardrail ? text('guardrail_version') : '',project=text('project');
    const endpointMode=text('endpoint_mode');
    if(!bedrockInferenceRegions.includes(region)){reject('aws_region','Choose a reviewed region with both Bedrock control and runtime endpoints.');return {...awsServiceModule(region,[],'',findings),files:{}};}
    if(!['STANDARD','FIPS'].includes(endpointMode)||endpointMode==='FIPS'&&!bedrockFipsRegions.includes(region))reject('endpoint_mode','Choose regional HTTPS, or a region with reviewed control and runtime FIPS endpoints.');
    const roleMatch = new RegExp('^arn:' + partition + ':iam::(\\d{12}):role/([A-Za-z0-9+=,.@_/-]*[A-Za-z0-9+=,.@_-])$').exec(role);
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,99}$/.test(name)) reject('name', 'Use a letter followed by up to 99 letters, digits, underscores or hyphens.');
    if (!roleMatch) reject('role', 'Use an existing application role ARN in the selected partition.');
    const rolePath=roleMatch?.[2]??'',roleName=rolePath.split('/').at(-1)??'',iamPath='/'+rolePath.slice(0,Math.max(0,rolePath.lastIndexOf('/')+1));
    if(roleMatch&&(!/^[A-Za-z0-9+=,.@_-]{1,64}$/.test(roleName)||iamPath.length>512))reject('role','Use a role basename of 1–64 characters and an IAM path no longer than 512 characters.');
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(model)) reject('model', 'Enter the exact regional foundation model ID, not an ARN or inference profile.');
    if (!['SYNC', 'STREAM'].includes(mode)) reject('mode', 'Choose complete or streaming responses.');
    if (!Number.isInteger(tokens) || tokens < 1 || tokens > 4096) reject('tokens', 'Use 1–4096 output tokens within the selected model limit.');
    if (guardrail && !new RegExp('^arn:' + partition + ':bedrock:' + region + ':' + (roleMatch?.[1] ?? '\\d{12}') + ':guardrail/[a-z0-9]+$').test(guardrail)) reject('guardrail', 'Use an existing guardrail ARN in the application role account and selected region.');
    if (guardrail && !/^(?:DRAFT|[1-9]\d{0,7})$/.test(guardrailVersion)) reject('guardrail_version', 'Use an existing published numeric guardrail version or DRAFT for development.');
    if(project&&(partition!=='aws'||!new RegExp('^arn:aws:bedrock:'+region+':'+(roleMatch?.[1]??'\\d{12}')+':project/[A-Za-z0-9_-]{1,64}$').test(project)))reject('project','Use an existing same-account/region commercial inference project ARN; this preview is not qualified for GovCloud or China.');
    if(findings.length)return {...awsServiceModule(region,[],'',findings),files:{}};
    const projectArn=partition==='aws'?(project||'arn:aws:bedrock:'+region+':'+roleMatch![1]+':project/default'):'';
    const result = awsServiceModule(region, [
      dat('aws_caller_identity', 'current', {}),dat('aws_iam_role','selected',{name:roleName}), dat('aws_bedrock_foundation_model', 'selected', { model_id: model }),
      res('aws_iam_role_policy', 'inference', { name, role: roleMatch?.[2]?.split('/').at(-1) ?? '', policy: x(jsonencode({ Version: '2012-10-17', Statement: [
        { Effect: 'Allow', Action: mode==='STREAM'&&projectArn?['bedrock:InvokeModel','bedrock:InvokeModelWithResponseStream']:[mode === 'STREAM' ? 'bedrock:InvokeModelWithResponseStream' : 'bedrock:InvokeModel'], Resource: e('data.aws_bedrock_foundation_model.selected.model_arn') },
        ...(projectArn?[{Effect:'Allow',Action:mode==='STREAM'?['bedrock:InvokeModel','bedrock:InvokeModelWithResponseStream','bedrock:GetProject']:['bedrock:InvokeModel','bedrock:GetProject'],Resource:projectArn}]:[]),
        ...(guardrail ? [{ Effect: 'Allow', Action: ['bedrock:GetGuardrail', 'bedrock:ApplyGuardrail'], Resource: guardrail }] : []),
      ] })) }, [blk('lifecycle', {}, [blk('precondition', { condition: x('data.aws_caller_identity.current.account_id == ' + JSON.stringify(roleMatch?.[1] ?? '') + ' && data.aws_iam_role.selected.arn == '+JSON.stringify(role)+' && data.aws_bedrock_foundation_model.selected.model_arn == '+JSON.stringify('arn:'+partition+':bedrock:'+region+'::foundation-model/'+model)+' && contains(data.aws_bedrock_foundation_model.selected.input_modalities, "TEXT") && contains(data.aws_bedrock_foundation_model.selected.output_modalities, "TEXT") && contains(data.aws_bedrock_foundation_model.selected.inference_types_supported, "ON_DEMAND")' + (mode === 'STREAM' ? ' && data.aws_bedrock_foundation_model.selected.response_streaming_supported' : '')), error_message: 'Use this account\'s application role and a regional on-demand text model supporting the selected response mode.' })])]),
      output('model_arn', 'data.aws_bedrock_foundation_model.selected.model_arn'), output('model_id', 'data.aws_bedrock_foundation_model.selected.model_id'), output('application_role_arn', JSON.stringify(role)),
    ], `# Regional Bedrock text inference integration

## Prepare
Select an available regional foundation model that supports text, on-demand inference and Converse. Model metadata verifies text/on-demand/streaming capabilities during plan; it does not expose a Converse compatibility flag, so verify that separately in the model's supported-API documentation. Complete any required provider terms/model access/marketplace permissions through the account owner; this package does not subscribe to products or accept terms. Inference profiles (including cross-region routing), provisioned/custom/imported models, agents and RAG are outside this scoped integration.

Commercial inference project support is preview. Blank selects the account's regional default project; an optional existing project ARN must match the role account and region. This package adds exact-project invocation and GetProject permissions; the client checks its active metadata and sends projectIdentifier in the request body. It creates or archives no project. GovCloud retains regional inference without this commercial preview; China and sovereign regions are outside this reviewed control/runtime endpoint intersection. Project configuration and model/account settings can affect retention: approve actual handling rather than assuming prompts are never retained. Project identity and tags can support cost attribution; output tokens are not a spending limit. Project-aware clients require the exported newer SDK bounds.

Confirm the application role trust, temporary-credential delivery, network path to the regional Bedrock runtime, applicable endpoint/SCP policies, data-owner handling rules and approved model/service authorization. ${guardrail ? 'Review the existing guardrail/version and its availability before use. The example sends it on every request and grants only its Get/Apply permissions.' : 'No guardrail is configured; add the approved guardrail/workflow where required before processing governed data.'} Guardrails are content controls, not an ATO or security-classification decision. This inline allow policy is additive; other role policies can grant broader invocation or guardrail bypass. Account/IAM owners must enforce any mandatory perimeter/guardrail restrictions independently.

## Implement
Run terraform init, terraform validate and terraform plan -out=service.tfplan. Review the exact model ARN, invocation actions, role path, project, guardrail grants and account; apply only the reviewed plan. This creates a scoped additive role policy, not a model deployment or inference request. Install approved pinned dependencies satisfying requirements.txt. Explicitly run python CLIENT.py --confirm-approved-invoke through the intended application's existing temporary assumed-role credentials; the client verifies the exact role/account before invocation and never embeds/assumes a role or stores access keys. With no --text-file it sends a short demonstration prompt. Supply a local text file only after authorizing its data for this model/region; this example bounds UTF-8 input and configuration to64KiB, not a claim about universal model limits. Duplicate/nonfinite/unknown configuration is rejected before credential access. SDK SigV4 and regional TLS verification are retained, configured endpoint overrides are ignored, and automatic retries are disabled. A failed or partial request can still incur charges: reconcile usage before any approved manual retry. Partial stream text may already have been printed; raw provider error details are suppressed.

## Verify
Use approved nonsensitive test text, run the client, and verify role identity, actual model, response, usage and request metadata in the appropriate monitoring systems. The client uses the regional runtime endpoint with SDK TLS verification. Check denied calls under an unauthorized identity/model and any required network/guardrail restrictions. Model context/output limits and API support may differ; adjust within the service/model documentation. Monitor invocation errors, latency, throttling and input/output token cost. The example maximum output count does not cap input size, concurrency or total spend. Invocation content logging, prompt retention and application logs must be deliberately configured under the data-owner policy; this package does not enable them.

Before any prompt, require applicable civilian/DoD/State classification, residency, privacy, records, model/provider terms, ATO/SSP, agency DT/APL/CDM/DoDIN and approved cryptographic evidence. API endpoint mode explicitly selects regional HTTPS or FIPS for both the Terraform provider and runtime/control SDK clients; FIPS is bounded to the reviewed US East1/East2/West2, Canada Central and GovCloud endpoints. This does not create private VPC endpoints or prove model/data-plane approval. Where a prescribed private path is required, qualify that deployment separately; a commercial preview, FIPS endpoint or GovCloud label is not authorization. Validate actual guardrail/version and required enforcement independently; additive IAM allows do not stop broader existing permissions from bypassing a guardrail.

## Recovery
Restore the prior reviewed role policy/model configuration if integration fails; disabling this allow does not revoke permissions granted elsewhere. Stop application traffic and preserve only approved incident evidence under retention rules. Model changes can alter output behavior; verify application quality/safety and accepted versions before cutover. Generated examples contain no credentials or user data. Local generation/validation makes no inference request, accepts no terms and incurs no model invocation charges.

https://docs.aws.amazon.com/bedrock/latest/userguide/inference-prereq.html
https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html
https://docs.aws.amazon.com/bedrock/latest/userguide/projects.html
https://docs.aws.amazon.com/bedrock/latest/APIReference/API_GetProject.html
https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_Converse.html
https://docs.aws.amazon.com/general/latest/gr/bedrock.html
`, findings);
    result.files['providers.tf']=renderFile([blk('provider',{region,use_fips_endpoint:endpointMode==='FIPS'},[],['aws'])]);
    const config = { region, model, mode, tokens, role, project:projectArn, endpointMode,...(guardrail ? { guardrail, guardrail_version: guardrailVersion } : {}) };
    return { ...result, files: { ...result.files, 'client-config.json': JSON.stringify(config, null, 2) + '\n', 'requirements.txt': 'boto3>=1.44.12,<2\nbotocore>=1.44.12,<2\n', 'CLIENT.py': bedrockClient } };
  },
} satisfies Blueprint;
