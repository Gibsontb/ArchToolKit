                                                   
import {error,            } from '../core/findings.js';
import {blk,dat,hcl,output,res,x} from '../terraform/blueprints/migration/common.js';
import {awsServiceModule,awsServicePartition,awsServiceRegion} from './aws-service-module.js';
import {resourceExplorerInspection} from './aws-resource-explorer-files.js';

export const AWS_RESOURCE_EXPLORER_SERVICE={
  id:'aws_service_resource_explorer_local',label:'Create a local resource index and tagged EC2 migration view',
  description:'New regional LOCAL index and nondefault filtered view. Indexing collects broader regional metadata than the view exposes and may create an account service-linked role. Existing indexes/aggregators require a separate workflow.',
  emits:['aws_resourceexplorer2_index','aws_resourceexplorer2_view'],
  inputs:[awsServiceRegion,{id:'name',label:'New migration view name',control:'text'},
    {id:'account',label:'Expected inventory owner account ID',control:'text'},
    {id:'tag_key',label:'Migration resource tag key',control:'text'},
    {id:'tag_value',label:'Migration resource tag value',control:'text'},
    {id:'approved',label:'Owner approved regional metadata indexing, tag visibility and account service-linked role',control:'select',default:'false',options:[{value:'false',label:'Approval not recorded'},{value:'true',label:'Approved metadata collection boundary'}]},
  ],
  build(values)                                    {
    const findings          =[],text=(key       )=>String(values[key]??'').trim(),reject=(path       ,message       )=>findings.push(error('aws.resource-explorer.'+path,message,{path}));
    const region=text('aws_region'),partition=awsServicePartition(region),name=text('name'),account=text('account'),key=text('tag_key'),value=text('tag_value');
    if(!['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'].includes(region))reject('aws_region','Select a qualified US commercial or GovCloud FIPS region.');
    if(!/^\d{12}$/.test(account))reject('account','Use the12-digit index/view owner account.');
    if(!/^[a-z][a-z0-9-]{1,38}[a-z0-9]$/.test(name))reject('name','Use3–40 lowercase letters/digits/internal hyphens.');
    if(!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(key)||/^aws:/i.test(key))reject('tag_key','Use1–64 letters/digits/underscores/hyphens starting with a letter; no query operators or wildcards.');
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value))reject('tag_value','Use1–64 letters/digits/underscores/hyphens; no spaces, query operators or wildcards.');
    if(text('approved')!=='true')reject('approved','Record approval for broader regional index metadata and service-linked-role collection, not just the filtered view.');
    const scope='arn:'+partition+':iam::'+account+':root',prefix='arn:'+partition+':resource-explorer-2:'+region+':'+account+':',filter='service:ec2 region:'+region+' tag:'+key+'='+value;
    const result=awsServiceModule(region,[blk('provider',{alias:'inventory',region,use_fips_endpoint:true,allowed_account_ids:[account]},[],['aws']),dat('aws_caller_identity','current',{}),
      res('aws_resourceexplorer2_index','configured',{provider:x('aws.inventory'),type:'LOCAL',tags:x(hcl({Name:name}))},[
        blk('lifecycle',{prevent_destroy:true},[
          blk('precondition',{condition:x('data.aws_caller_identity.current.account_id == '+JSON.stringify(account)),error_message:'Wrong resource inventory owner.'}),
          blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify(prefix+'index/')+')'),error_message:'Unexpected index owner/region.'}),
        ]),
      ]),
      res('aws_resourceexplorer2_view','configured',{provider:x('aws.inventory'),name,scope,default_view:false,tags:x(hcl({Name:name})),depends_on:x('[aws_resourceexplorer2_index.configured]')},[
        blk('filters',{filter_string:filter}),blk('included_property',{name:'tags'}),
        blk('lifecycle',{prevent_destroy:true},[blk('postcondition',{condition:x('startswith(self.arn, '+JSON.stringify(prefix+'view/'+name+'/')+') && self.scope == '+JSON.stringify(scope)),error_message:'Unexpected view owner/region/scope.'})]),
      ]),output('index_arn','aws_resourceexplorer2_index.configured.arn'),output('view_arn','aws_resourceexplorer2_view.configured.arn'),
    ],guide,findings);
    result.files['INDEX-CONFIG.json']=JSON.stringify({region,partition,name,account,scope,prefix,filter},null,2)+'\n';result.files['INSPECT.py']=resourceExplorerInspection;return result;
  },
}                            ;

const guide=`# Regional inventory index and migration view

Creates ONE new LOCAL Resource Explorer index and ONE nondefault view for EC2-service resources in the selected region matching one exact migration tag. The filter narrows this view's search results; it DOES NOT limit what the index collects, prevent other views/IAM users from seeing metadata, or authorize moving workload data. Indexing discovers broader supported regional resources. Creating the first index can create an account service-linked role with broad discovery permissions. Current Resource Explorer search behavior can automatically create infrastructure in other regions for permitted users after that role exists. Approve the real account/region metadata and IAM boundary first.

No aggregator promotion, organization/multi-account setup, default-view association, resource retagging, workload change, search, credential retrieval, IAM grant or data export is executed by the package/inspector. A LOCAL index DOES replicate to an existing aggregator automatically: the inspector rejects any aggregator and any ReplicatingTo/ReplicatingFrom metadata for this initial workflow. This is a point-in-time guard, not an enforced policy preventing another administrator from later creating an aggregator. Approve ongoing controls against unintended replication and repeat inspection before inventory use.

## Prerequisites and review
Record actual civilian/DoD/State classification and handling for identifiers, names, tags, topology, query results and logs; approved service/region/boundary/ATO/SSP, internal architecture/APL and applicable CDM/DoDIN requirements, cryptographic evidence, residency/retention and inventory access owners. FIPS control endpoints do not prove end-to-end authorization. Never put secrets in names/tags. The region must have no existing user-owned index; don't delete/import an existing index to make this workflow fit. Review current immediate-discovery/service-owned indexes and IAM behavior. No wholesale account policy edits or broad managed policy attachment is exported.

Run python INSPECT.py before apply. It reads exact STS account, all paginated index metadata, absence of a selected-region index, and the current default-view fingerprint. It does NOT invoke Search, because searches can trigger automatic setup. Save defaultViewFingerprint from its JSON report (a SHA256 fingerprint or none) with approved evidence. Only ResourceNotFoundException means missing index/default; permission/service errors block. Coordinate other administrators to prevent concurrent setup/aggregation.

Run terraform init/validate/plan, review precisely one LOCAL index and one filtered view, tags, service-linked-role implications and no new default association, then owner-apply. Obtain index_arn/view_arn outputs and run:
python INSPECT.py --index <exact-index-arn> --view <exact-view-arn> --default-fingerprint <saved-preflight-fingerprint>
It verifies actual ACTIVE LOCAL identity, no replication/aggregator, exact owner/region/scope/filter/tags/includedProperties, and unchanged default fingerprint. It does not search indexed resources or prove inventory completeness. If the service or another user changes the default, stop and reconcile rather than automatically resetting it. Terraform prevent_destroy is a local guard, not tamper-proof metadata retention.

## Inventory and migration use
Grant a separately reviewed inventory reader only the intended view/search permissions and deny unintended alternate-view/index administration as required. Test both allowed migration resources and denied out-of-scope resources with owner-approved identities. A tag is not immutable authorization: new matching tags change view results, and tag changes can hide resources. Independently reconcile source accounts/regions, all supported and unsupported resource types, deleted/stale results and discovery lag. EC2-service results include networking/storage and other EC2 types, not only VMs. View results are not a dependency map or complete capacity inventory.

Use the exact view ARN explicitly in later authorized Search requests, page results, and preserve unique resource ARNs and region/account provenance. Resource Explorer Search has a1000-result ceiling per query and eventually consistent indexing; split approved queries and reconcile completeness without counting overlapping results twice. Enrich instances, volumes and relationships using owner-scoped EC2 APIs before connecting to inventory/TCO/waves. No automatic import or cost estimate is claimed by this staging module. Preserve unit/capacity evidence and don't equate metadata search counts with billable assets.

Pilot with reviewed existing migration tags, reconcile a known baseline, qualify refresh/lag and denied-identity behavior, then record acceptance for inventory consumers. Roll back consumers to their prior inventory source if completeness fails. Index/view deletion removes discovery metadata and can affect dependent tools; retained inventory evidence and records require a separately approved cleanup. Do not automatically remove the service-linked role, which can serve other regions. Existing-index views, approved cross-region aggregation and multi-account discovery require separate workflows.

https://docs.aws.amazon.com/resource-explorer/latest/userguide/configure-views-create.html
https://docs.aws.amazon.com/resource-explorer/latest/userguide/manage-immediate-resource-discovery-experience.html
https://docs.aws.amazon.com/resource-explorer/latest/userguide/security_iam_service-linked-roles.html
https://docs.aws.amazon.com/general/latest/gr/arex.html
`;
