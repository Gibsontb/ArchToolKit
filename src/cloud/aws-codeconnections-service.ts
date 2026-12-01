import type {Blueprint} from '../kit/blueprint.ts';
import {error,type Finding} from '../core/findings.ts';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.ts';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.ts';
import {codeConnectionsInspection} from './aws-codeconnections-files.ts';

export const AWS_CODECONNECTIONS_SERVICE={
  id:'aws_service_codeconnections_pending',label:'Stage a GitHub, GitLab or Bitbucket connection for owner authorization',
  description:'New owned PENDING connection with modern CodeConnections ARN. Repository owner completes authorization in the AWS/provider consoles. No app install, OAuth token, repository access, pipeline trigger or IAM grants run automatically.',
  emits:['aws_codeconnections_connection'],
  inputs:[awsServiceRegion,{id:'name',label:'New connection name',control:'text'},
    {id:'account',label:'Expected AWS connection owner account ID',control:'text'},
    {id:'provider',label:'Hosted source provider',control:'select',default:'GitHub',options:[{value:'GitHub',label:'GitHub.com'},{value:'GitLab',label:'GitLab.com'},{value:'Bitbucket',label:'Bitbucket Cloud'}]},
    {id:'approved',label:'AWS and repository owners approved provider, metadata boundary and pending connection staging',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved pending staging; owner authorization still required'}]},
  ],
  build(values):ReturnType<typeof awsServiceModule>{
    const findings:Finding[]=[],text=(key:string)=>String(values[key]??'').trim(),reject=(path:string,message:string)=>findings.push(error('aws.codeconnections.'+path,message,{path}));
    const region=text('aws_region'),name=text('name'),account=text('account'),provider=text('provider');
    if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Initial workflow qualifies three US commercial CodeConnections FIPS regions. Other region/provider combinations need separate qualification.');
    if(!/^[a-z][a-z0-9-]{1,30}[a-z0-9]$/.test(name))reject('name','Use3–32 lowercase letters/digits/internal hyphens.');
    if(!/^\d{12}$/.test(account))reject('account','Use the12-digit AWS owner account.');
    if(!['GitHub','GitLab','Bitbucket'].includes(provider))reject('provider','Select a qualified hosted provider; enterprise/self-managed hosts and Azure DevOps require separate workflows.');
    if(text('approved')!=='true')reject('approved','Record AWS/repository-owner authorization for pending connection metadata and the actual provider boundary.');
    const prefix='arn:aws:codeconnections:'+region+':'+account+':connection/';
    const result=awsServiceModule(region,[blk('provider',{alias:'source',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),
      res('aws_codeconnections_connection','configured',{provider:x('aws.source'),name,provider_type:provider,tags:x(hcl({Name:name}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong connection owner account.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify(prefix)+') && self.owner_account_id == '+JSON.stringify(account)),error_message:'Unexpected connection ARN/owner.'}),
        ]),
      ]),output('connection_arn','aws_codeconnections_connection.configured.arn'),output('connection_status','aws_codeconnections_connection.configured.connection_status'),
    ],guide,findings);
    result.files['SOURCE-CONFIG.json']=JSON.stringify({region,name,account,provider,prefix},null,2)+'\n';result.files['INSPECT.py']=codeConnectionsInspection;return result;
  },
}as const satisfies Blueprint;

const guide=`# Hosted source connection staging and owner handoff

Creates one NEW CodeConnections connection for GitHub.com, GitLab.com or Bitbucket Cloud in an initially qualified commercial region. API-created connections start PENDING. The pinned provider5.100 accepts PENDING or AVAILABLE as successful resource creation; apply success does NOT mean source access is ready. No provider app installation, OAuth flow/token, source-code read/clone, IAM grant, repository change, pipeline/webhook trigger, sync configuration, resource sharing or enterprise host is exported or executed automatically.

## Authorize the boundary
Record actual civilian/DoD/State classification and code/metadata handling, approved source-hosting service/tenant/organization/account/region, ATO/SSP and interconnection boundary, architecture/APL and relevant CDM/DoDIN/cryptographic requirements. A FIPS AWS control endpoint does not authorize the third-party code provider or prove its API/data path is FIPS validated. Repository code, build files, commit metadata, branches, webhooks and logs have their own handling/records/residency rules. Do not connect a public hosted provider when the actual enclave requires an independently approved private provider. No source secrets or OAuth tokens belong in Terraform inputs/state or this package.

Verify the repository/provider owner can authorize the intended organization/workspace/group, provider-app installation and exact repository selection under current provider requirements. GitHub organization ownership and GitLab Owner permissions may be required. Provider choices are not interchangeable; self-managed GitLab/GitHub Enterprise require separately designed host/TLS/VPC/DNS/webhook connectivity and are not implemented here. Other regions/GovCloud/provider combinations require qualification rather than assuming an endpoint means hosted-provider access is supported.

## Stage and verify pending state
Run python INSPECT.py before apply. It verifies exact AWS caller, paginated modern/legacy connection inventory, duplicate ARN/owner metadata and absence of an OWNED same-name connection. Shared foreign connections may be listed; the script validates their identity but never uses or modifies them. The initial workflow creates a new owned connection and does not adopt an existing shared one. Name checks are a coordination guard, not a uniqueness/concurrency guarantee.

Run terraform init/validate/plan; review one new connection, provider, region, account and protected lifecycle, then owner-apply. Run python INSPECT.py --connection <exact-output-ARN> for PENDING metadata. It checks exact owned modern ARN/name/provider/noenterpriseHost/PENDING and management tags. It never calls UseConnection or retrieves an installation token. An ERROR state or wrong provider/owner blocks acceptance.

## Complete provider authorization
The AWS/repository owner opens the AWS Developer Tools console, Settings / Connections, selects the EXACT staged connection and chooses Update pending connection. Complete the provider's install/authorize flow with the correct approved identity, review app permissions and restrict repository selection to the intended approved repositories. Avoid granting an entire organization by default. Do not share browser sessions, tokens or screenshots containing secrets. This package does not automate consent, install an app or change provider organization settings.

After owner completion, run python INSPECT.py --connection <exact-output-ARN> --available. AVAILABLE confirms connection metadata, NOT that a particular repository/branch is accessible or that a pipeline is safe to run. Independently verify provider installation repository scope, SSO/group restrictions, branch permissions, resource sharing and the exact consumer IAM identity. Connection credentials are service-managed; no personal access token is requested by this workflow.

## Connect to the build workflow
Use the existing CodePipeline service setup with Pipeline source = Git connection and supply this approved AVAILABLE ARN, exact owner/repository and branch. IAM UseConnection action prefixes must match the ARN: new resources use codeconnections, legacy resources may use codestar-connections. The existing pipeline builder handles both and scopes FullRepositoryId; verify effective service-role permissions and CodeBuild full-clone permissions separately. Never replace an ARN prefix by editing a string: legacy connections are not automatically renamed by the service rebrand.

Review all buildspec/scripts, artifact/key permissions, network/secret access and source-trigger settings before creating a consuming pipeline: AWS may execute a newly created pipeline even when ongoing change detection is manual. Use an owner-approved benign pilot commit, verify exact consumed commit/hash, expected repository/branch and artifact integrity, and test denied unrelated repositories and untrusted pull-request paths. Do not run arbitrary source code just to prove connection setup. Repository-specific read/write/trigger authorization and end-to-end build acceptance remain separate evidence.

For migration/cutover, inventory consumers and provider installations, retain old connection/source references for rollback, qualify the new provider/tenant separately and switch consumers only after pilot sign-off. Connections do not migrate repository history, issues, packages, permissions or CI secrets. No delete/revoke is automated. Later approved cleanup must reconcile all pipeline/CodeBuild/sync/shared consumers AND the provider-side app installation; deleting one AWS connection is not proof every third-party grant was revoked. Terraform prevent_destroy is a local guard, not immutable trust or an organization access policy. Review downstream pipeline/build/artifact/transfer/provider plan costs separately.

https://docs.aws.amazon.com/dtconsole/latest/userguide/rename.html
https://docs.aws.amazon.com/dtconsole/latest/userguide/connections-create-github.html
https://docs.aws.amazon.com/dtconsole/latest/userguide/connections-create-gitlab.html
https://docs.aws.amazon.com/dtconsole/latest/userguide/connections-create-bitbucket.html
https://docs.aws.amazon.com/general/latest/gr/codeconnections.html
`;
