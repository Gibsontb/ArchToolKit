import type {Blueprint} from '../kit/blueprint.ts';
import {error} from '../core/findings.ts';
import {AWS_BEDROCK_SERVICE} from './aws-bedrock-service.ts';

export const AWS_BEDROCK_CLIENT_SERVICE={
 id:'aws_service_bedrock_existing_role_client',
 label:'Invoke regional Bedrock text using an existing authorized role (SDK)',
 description:'Export the configured Converse/ConverseStream client for an existing role with already-approved permissions. Select the same bounded regional model, project, guardrail and endpoint options; no IAM policy or infrastructure is exported or changed.',
 emits:[],
 inputs:AWS_BEDROCK_SERVICE.inputs.filter(input=>input.id!=='name'),
 build(values):ReturnType<Blueprint['build']>{
  // Reuse the qualified configuration validator; policy generation is in memory only.
  const checked=AWS_BEDROCK_SERVICE.build({...values,name:'ExistingRoleClientValidation'});
  if(checked.findings.some(finding=>finding.severity==='error'))return{files:{},findings:checked.findings};
  const files:Record<string,string>={};
  for(const name of ['CLIENT.py','client-config.json','requirements.txt']){
   const body=checked.files[name];
   if(typeof body!=='string')return{files:{},findings:[error('aws.bedrock.client.package','The qualified client artifact is unavailable; no client package was exported.')]};
   files[name]=body;
  }
  files['CLIENT-SETUP.md']=`# Existing-role Bedrock text client

This package contains CLIENT.py, its credential-free client-config.json and SDK requirements. It configures regional on-demand foundation-model text inference through Converse or ConverseStream. No IAM policy, role, model deployment, project, guardrail or network configuration is created or modified. Existing-role permissions must already be approved and provisioned by their owners.

## Prepare the existing workload

Review the exact role/account, model ID, region, response mode, token limit, endpoint mode, optional project and guardrail/version in client-config.json. Use the workload's existing temporary assumed-role credentials; this client verifies the exact expected role/account, embeds no credentials and does not assume a role. Confirm role trust, credential delivery, identity/SCP/endpoint permissions and the required network path independently.

The role owner must already permit exact-model bedrock:InvokeModel for complete responses or the corresponding streaming invocation permissions. Commercial project-aware streaming also requires the existing project's reviewed invocation/GetProject permissions; an optional guardrail requires its reviewed Get/Apply permissions. The client validates local configuration, reads STS caller identity and checks an active existing commercial project when configured, then submits only the selected inference method. It does not query model or guardrail metadata, create permissions, accept model/provider terms, subscribe to products or establish model access. The owner must confirm actual model/guardrail availability, text/on-demand capability and Converse/streaming compatibility separately; no Terraform metadata checks are included in this package. Blank commercial project uses the account's regional default project; project support remains preview. GovCloud uses regional inference without that commercial project preview.

Before any prompt, the data owner must explicitly approve the actual text and output handling for this model, provider, account, region and boundary, including applicable civilian/DoD/State classification, residency, privacy, records, model/provider terms, ATO/SSP, agency DT/APL/CDM/DoDIN and cryptographic evidence. An endpoint, FIPS selection, guardrail or GovCloud label is not approval. Qualify any mandated private path separately. Approve prompt/response logging, provider/project retention and incident evidence handling rather than assuming data is never retained. Guardrail invocation does not prove mandatory enforcement against broader existing permissions.

## Run only an approved invocation

Use an approved Python environment and reviewed dependencies satisfying requirements.txt. No dependency installation or network operation occurs while exporting. From the package directory, using the intended existing workload credentials, run:

    python CLIENT.py --confirm-approved-invoke

The explicit flag authorizes this local invocation; it does not confer agency, model, data-owner or IAM authorization. With no text file the client sends a short demonstration prompt. For owner-approved local UTF-8 text only:

    python CLIENT.py --confirm-approved-invoke --text-file approved-input.txt

Configuration and input are bounded to 64 KiB by this example, and output tokens to the selected 1–4096 range within the actual model limit. These are not concurrency, account budget or total spending caps. The unchanged client rejects malformed/duplicate/nonfinite/unknown configuration before credential access, retains SDK TLS/SigV4, ignores configured endpoint overrides and disables automatic retries. Failed requests and partial streaming output can still incur charges; reconcile usage before an approved manual retry. Provider error details are suppressed, but response text can be printed: protect the terminal and captured logs under the approved boundary.

## Verify and recover

Use approved nonsensitive canary text and verify expected identity, model, response, usage/request metadata and required guardrail/network restrictions in the approved monitoring systems. Confirm the application consumes complete versus streamed output correctly. Stop invoking if validation or service checks fail; restore the prior reviewed client configuration if needed. This client cannot roll back inference, revoke permissions, rotate credentials or undo data already sent. Preserve only approved incident evidence. Model/application quality, capacity, retention and actual authorization remain owner checks.

Inference profiles/cross-region routing, multimodal input, provisioned/custom/imported models, agents, RAG and additional runtime API operations are outside this client contract. Local generation and validation make no model request and prove no live readiness.

References:
- https://docs.aws.amazon.com/bedrock/latest/userguide/inference-prereq.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/conversation-inference.html
- https://docs.aws.amazon.com/bedrock/latest/userguide/projects.html
- https://docs.aws.amazon.com/general/latest/gr/bedrock.html
`;
  return{files,findings:checked.findings};
 },
}satisfies Blueprint;
