                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServiceRegion} from './aws-service-module.js';
import {codeArtifactInspection} from './aws-codeartifact-files.js';

export const AWS_CODEARTIFACT_SERVICE={
  id:'aws_service_codeartifact_repository',label:'Stage a customer-key domain and empty package repository',
  description:'New domain and empty repository using an existing approved customer key. No public upstreams, cross-account policy, tokens or package transfers. Standard TLS control endpoints; no FIPS or network-private hosting claim.',
  emits:['aws_codeartifact_domain','aws_codeartifact_repository'],
  inputs:[awsServiceRegion,{id:'domain',label:'New artifact domain name',control:'text'},
    {id:'repository',label:'New package repository name',control:'text'},
    {id:'account',label:'Expected domain / key owner account ID',control:'text'},
    {id:'key',label:'Existing approved customer KMS key ARN',control:'text'},
    {id:'format',label:'Pilot package-manager format',control:'select',default:'npm',options:['npm','pypi','maven','nuget'].map(value=>({value,label:value}))},
    {id:'approved',label:'Owner approved this offering, standard TLS endpoints, key grants and package boundary',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved empty repository staging'}]},
  ],
  build(values)                                    {
    const findings          =[],text=(key       )=>String(values[key]??'').trim(),reject=(path       ,message       )=>findings.push(error('aws.codeartifact.'+path,message,{path}));
    const region=text('aws_region'),domain=text('domain'),repository=text('repository'),account=text('account'),key=text('key'),format=text('format');
    if(!['us-east-1','us-east-2','us-west-2'].includes(region))reject('aws_region','Initial qualification covers three listed US commercial CodeArtifact regions. No GovCloud/FIPS endpoint is assumed.');
    if(!/^[a-z][a-z0-9-]{0,48}[a-z0-9]$/.test(domain))reject('domain','Use2–50 lowercase letters/digits/internal hyphens.');
    if(!/^[A-Za-z0-9][A-Za-z0-9._-]{1,99}$/.test(repository))reject('repository','Use2–100 letters/digits/dots/underscores/hyphens, starting with a letter/digit.');
    if(!/^\d{12}$/.test(account))reject('account','Use the12-digit domain/key owner account.');
    if(!new RegExp('^arn:aws:kms:'+region+':'+account+':key/(?:[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|mrk-[a-f0-9]{32})$').test(key))reject('key','Use an existing same-owner/region symmetric customer key ARN.');
    if(!['npm','pypi','maven','nuget'].includes(format))reject('format','Select a qualified pilot format. The repository itself remains multi-format.');
    if(text('approved')!=='true')reject('approved','Record service/transport/classification/key-grant approval before staging. Standard TLS is not a claim of FIPS access.');
    const domainArn='arn:aws:codeartifact:'+region+':'+account+':domain/'+domain,repoArn='arn:aws:codeartifact:'+region+':'+account+':repository/'+domain+'/'+repository;
    const result=awsServiceModule(region,[blk('provider',{alias:'artifacts',region,allowed_account_ids:[account],use_fips_endpoint:false},[],['aws']),dat('aws_caller_identity','current',{}),dat('aws_kms_key','existing',{key_id:key}),
      res('aws_codeartifact_domain','configured',{provider:x('aws.artifacts'),domain,encryption_key:key,tags:x(hcl({Name:domain}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)+' && data.aws_kms_key.existing.arn == '+JSON.stringify(key)+' && data.aws_kms_key.existing.key_manager == "CUSTOMER" && data.aws_kms_key.existing.key_state == "Enabled" && data.aws_kms_key.existing.key_spec == "SYMMETRIC_DEFAULT" && data.aws_kms_key.existing.key_usage == "ENCRYPT_DECRYPT"'),error_message:'Wrong owner or unusable customer encryption key.'}),
          blk('postcondition',{condition:x('self.arn == '+JSON.stringify(domainArn)+' && self.owner == '+JSON.stringify(account)),error_message:'Unexpected domain identity.'}),
        ]),
      ]),
      res('aws_codeartifact_repository','configured',{provider:x('aws.artifacts'),domain:x('aws_codeartifact_domain.configured.domain'),domain_owner:account,repository,description:repository,tags:x(hcl({Name:repository}))},[
        blk('lifecycle',{prevent_destroy:true},[blk('postcondition',{condition:x('self.arn == '+JSON.stringify(repoArn)+' && self.administrator_account == '+JSON.stringify(account)),error_message:'Unexpected repository identity.'})]),
      ]),output('domain_arn','aws_codeartifact_domain.configured.arn'),output('repository_arn','aws_codeartifact_repository.configured.arn'),
    ],guide,findings);
    result.files['ARTIFACT-CONFIG.json']=JSON.stringify({region,account,domain,repository,key,format,domainArn,repoArn},null,2)+'\n';result.files['INSPECT.py']=codeArtifactInspection;return result;
  },
}                            ;

const guide=`# Encrypted package migration staging

Creates a NEW CodeArtifact domain and empty repository using an existing customer KMS key. The selected format chooses a pilot endpoint/checklist, not a restriction on the repository's supported formats. No upstream, external public connection, resource permissions policy, identity policy, key-policy change, login, token, upload, download, CI change or existing repository modification is exported. CodeArtifact creates service-managed KMS grants during domain creation; the apply principal must have approved CreateGrant/DescribeKey permissions. This is a real encryption-boundary change, not a way to bypass key policy review.

## Boundary and prerequisites
Initial scope is three listed US commercial regions. This package uses standard TLS CodeArtifact control endpoints; the published endpoint/FIPS tables do not establish a qualified FIPS path for this workflow. Do not invent a FIPS hostname from SDK resolver capabilities. If the actual civilian/DoD/State boundary requires validated access that this offering cannot demonstrate, do not apply or transfer data. Record exact service/region authorization, data classification and handling, ATO/SSP, internal DT/APL exceptions where applicable, DoDIN/CDM requirements, cryptographic evidence, records/residency and package metadata/licensing/provenance approvals. A key ARN does not authorize a service for classified data.

All assets within this domain share its encryption key, including future repositories. Confirm key-policy/service grant use, approved rotation/recovery, no pending deletion and sufficient key lifetime; disabling/deleting it can make packages unavailable. Empty staging does not establish package backup or cross-region recovery. Protect Terraform state and metadata. Domain/repository names must not contain secrets or sensitive project descriptions.

No public upstream means no public dependency proxy, not network isolation or absence of same-account IAM access. Existing identity policies may already grant CodeArtifact access. Independently review IAM/SCP/key grants, publishing/reading/admin separation and origin controls. For private client access qualify same-region codeartifact.api and codeartifact.repositories interface endpoints, private DNS/conditional forwarding, SG443, endpoint policies and asset access. Most formats additionally need S3 gateway access for package assets; Python/Swift have an exception in current docs. This package does not create those endpoints or claim a private data path. Never broaden S3 or key permissions indiscriminately to make a client test pass.

## Stage and verify
Run python INSPECT.py before apply: exact STS/key metadata and absent owned domain. Only ResourceNotFoundException means absent; access/throttling errors block. Then terraform init/validate/plan, review precisely two new resources and expected service key grants, and owner-apply. Run python INSPECT.py --deployed. It verifies available exact domain/key, sole empty repository, no external/upstream or domain/repository resource policies, management tags and selected HTTPS endpoint. It neither retrieves tokens nor reads package bytes. Concurrent publishers must stay stopped during empty-stage verification. Absence of resource policies does not prove all IAM access denied.

## Package migration procedure
1. Export a source manifest of exact namespace/name/version/format, asset filenames/size/hash, signatures/provenance/SBOM, licenses and dependency graph. Record immutability/origin and duplicate-version rules. Scan and approve content before crossing boundaries; don't import arbitrary public dependencies.
2. Approve scoped publisher and separate consumer identities, short-lived credentials, authorized package-manager versions and network path. CodeArtifact token acquisition requires GetAuthorizationToken plus sts:GetServiceBearerToken; permissions on a domain policy alone do not grant the STS action. No token is generated or placed in this package, state or command arguments. Use approved secret handling and avoid logging package-manager credentials.
3. Transfer a small signed approved pilot with format-native tooling in the authorized environment. Pin explicit repository endpoints and versions; don't run package installation scripts or arbitrary build hooks during integrity validation. Compare every exported asset hash/size and provenance at destination. Reconcile dependencies and namespace/version mapping; CodeArtifact is not a generic VM or container-image target.
4. Test a clean approved consumer/build using pinned artifacts, network policy and denied unauthorized identity. Capture exact package/version/hash and reproducible build evidence, not credentials. Plan format-specific metadata/version immutability and origin restrictions; no automatic public fallback or upstream is configured here.
5. Freeze source publishing, reconcile delta manifests and any in-flight builds, switch reviewed CI/package-manager configuration, run application/build acceptance, observe and obtain owner sign-off. Roll back client configuration to the intact source if acceptance fails. Keep source/key/evidence through approved retention; separately authorize deletion only after manifests and recovery are accepted.

Costs include stored unique assets, requests, transfers and KMS; obtain current region/quote inputs. Do not equate source logical repository totals with physical storage when domain asset deduplication applies. Record transfer/dual-run and private endpoint charges. Existing-domain/upstream/cross-account/publicproxy/otherformat/automatedtransfer variants remain unqualified; this staging workflow does not claim complete package migration execution.

https://docs.aws.amazon.com/codeartifact/latest/ug/domain-create.html
https://docs.aws.amazon.com/codeartifact/latest/ug/security-encryption.html
https://docs.aws.amazon.com/codeartifact/latest/ug/create-vpc-endpoints.html
https://docs.aws.amazon.com/codeartifact/latest/ug/create-s3-gateway-endpoint.html
https://docs.aws.amazon.com/general/latest/gr/codeartifact.html
`;
