export const serviceCatalogGuide=`# Publish an approved CloudFormation product

Creates ONE new owned portfolio, associates ONE existing owned CloudFormation product, and adds a LAUNCH constraint using ONE existing dedicated launch role. Staged mode creates no consumer principal association. Consumer mode associates ONE distinct existing IAM role only after the product association and launch constraint. No product version/template, IAM role/policy, provisioning engine, portfolio share or actual provisioned product is created by this package.

## Product and authority review
Approve the exact account/region/product ARN, every active artifact, template provenance/version/integrity, capabilities, parameters including NoEcho handling, IAM effects, resource costs, data access and teardown behavior. Portfolio association exposes all active product versions; this is NOT a single-version allowlist. Future releases can become visible too. Product owners must govern source sync and activation before release. The inspector reports an artifact-metadata fingerprint for change review, not a template-content signature or admission control. Shared/Marketplace/Terraform/external-engine products need separate workflows; only owned AVAILABLE CLOUD_FORMATION_TEMPLATE products qualify here.

Record actual civilian/DoD/State classification and approved boundary/ATO/SSP, internal architecture/APLs and exceptions, applicable DoDIN/CDM integration, exact cryptographic evidence and acquisition/deployment authority. Metadata names/tags must be suitable for that boundary. FIPS control endpoints do not authorize product payloads or downstream services. Verify product resources, logs, artifacts, keys, support paths and runtime regions independently. No data is migrated merely because the product is published.

## Existing roles
The launch role must already have reviewed Service Catalog trust and least permissions for the precise CloudFormation template, template storage and deployed services. Creating a launch constraint requires the caller's approved iam:PassRole for that exact role and servicecatalog.amazonaws.com. A LAUNCH constraint applies to this PRODUCT/PORTFOLIO association, not all products or portfolios. The consumer role must be distinct, belong to the owner account and already have the necessary approved end-user IAM permissions. A principal association adds portfolio access; it does not itself supply all provisioning IAM permissions. Admins and other preexisting product paths can still have access in staged mode.

The inspector checks dedicated launch-role principal/action metadata. It does not simulate effective IAM/SCP/permission boundaries, policy denies, source-condition evaluation, PassRole or CloudFormation permissions. Review confused-deputy protection for the actual account/source, and qualify the launch role's resource actions. It creates/edits no role or policy. Do not use an administrator role as a shortcut.

## Stage, inspect and pilot
Use approved Python3/current boto3 credentials. Run python INSPECT.py before apply to verify exact product identity/status/type, active artifact metadata, existing roles/trust and paged new-portfolio-name absence. No parameter defaults, templates, signed URLs or payloads are fetched or printed. It avoids DescribeProvisioningArtifact/DescribeProvisioningParameters because those operations can invoke external provisioning engines for EXTERNAL products; the product type is checked first and only metadata APIs are used.

Run terraform init/validate/plan. Staged mode should create the portfolio, product association and launch constraint; no consumer association. Owner-apply and run python INSPECT.py --portfolio-id <new-id>. Save product/artifact fingerprint, exact portfolio ARN, role identities and launch constraint evidence. No consumer/effective launch readiness is implied.

For an authorized pilot, select Consumer access and the exact existing pilot consumer role, record the additional approval for all active/future governed releases, and review/apply the one principal association. Terraform explicitly orders that grant after the LAUNCH constraint. Inspect again. No wildcard/IAM_PATTERN, foreign principal, account/organization share or extra product is expected; all share types and principal/constraint/product lists are checked for drift. The inspector performs no provisioning, confirmation or policy change.

Then use the approved pilot identity and actual product version/parameters to test provisioning, resource health, tagging, logs, cost, update and teardown under change control. Use synthetic/authorized data and idempotent application procedures. Those application-specific provisioning operations are not run/exported as an automatic step here. A portfolio metadata check cannot prove runtime success, access denial for every other identity, or proper handling of an arbitrary template. Record the pilot result before production rollout or migration-wave use.

## Operations, cost and rollback
Manage product release activation, source integrity, role policy changes, artifact drift, service quotas and consumer membership through owner governance. Metadata fingerprint changes require review; they do not automatically freeze or revoke access. One consumer-role association is not one human: assess everyone who can assume that role. Keep billing/capacity/license estimates in the separate TCO/migration modules and use actual product/resource rates; product visibility is not a spend limit or guarantee of savings.

Removing access is not deletion of provisioned products. Removing a launch constraint can cause future operations to use different credentials; coordinate existing provisioned products, rollback and support before retiring it. Retain needed templates, roles, keys and records for updates/termination and DR. prevent_destroy protects these configured resources and intentionally blocks accidental disassociation/replacement; it is not organization-wide policy enforcement. Do not remove state or weaken protections to bypass approval. This package exports no termination, disassociation or share operation.

https://docs.aws.amazon.com/servicecatalog/latest/adminguide/constraints-launch.html
https://docs.aws.amazon.com/servicecatalog/latest/adminguide/what-is_concepts.html
https://docs.aws.amazon.com/servicecatalog/latest/adminguide/external-engine.html
https://docs.aws.amazon.com/general/latest/gr/servicecatalog.html
`;

export const serviceCatalogInspection=String.raw`import argparse,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def inspect(config,portfolio_id=None,session=None):
    region,partition,account,name,provider,product,product_arn,launch_role,access=(config[k] for k in ('region','partition','account','name','provider','product','productArn','launchRole','access'))
    if region not in ('us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1') or partition!=('aws-us-gov' if region.startswith('us-gov-') else 'aws') or not re.fullmatch(r'\d{12}',account):raise ValueError('Invalid catalog boundary')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{2,79}',name) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 _.\-]{2,79}',provider) or not re.fullmatch(r'prod-[a-z0-9]{8,24}',product):raise ValueError('Invalid catalog identifiers')
    if product_arn!='arn:'+partition+':catalog:'+region+':'+account+':product/'+product or access not in ('staged','consumer'):raise ValueError('Invalid product scope/access mode')
    if portfolio_id and not re.fullmatch(r'port-[a-z0-9]{8,24}',portfolio_id):raise ValueError('Invalid portfolio ID')
    role_pattern=r'arn:'+partition+':iam::'+account+r':role/(?:[A-Za-z0-9+=,.@_-]+/)*[A-Za-z0-9+=,.@_-]{1,64}'
    if not re.fullmatch(role_pattern,launch_role):raise ValueError('Invalid launch role')
    consumer=config.get('consumerRole')
    if access=='consumer' and (not consumer or not re.fullmatch(role_pattern,consumer) or consumer==launch_role):raise ValueError('Invalid distinct owned consumer role')
    session=session or boto3.Session();sdk=Config(region_name=region,use_fips_endpoint=True,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:'+partition+':'):raise ValueError('Wrong catalog caller')
    client=session.client('servicecatalog',config=sdk);iam=session.client('iam',config=sdk)
    detail=client.describe_product_as_admin(Id=product).get('ProductViewDetail',{})
    summary=detail.get('ProductViewSummary',{})
    if detail.get('ProductARN')!=product_arn or detail.get('Status')!='AVAILABLE' or summary.get('ProductId')!=product or summary.get('Type')!='CLOUD_FORMATION_TEMPLATE':raise ValueError('Require exact owned available CloudFormation product; no external engine')
    artifacts=client.list_provisioning_artifacts(ProductId=product)
    if artifacts.get('NextPageToken'):raise ValueError('Unexpected artifact pagination; this API returns all versions')
    active=[a for a in artifacts.get('ProvisioningArtifactDetails',[]) if a.get('Active') is True]
    if not active or any(a.get('Type')!='CLOUD_FORMATION_TEMPLATE' or not a.get('Id') for a in active) or len({a['Id'] for a in active})!=len(active):raise ValueError('No unique approved-type active artifact set')
    snapshot=sorted((a['Id'],a.get('SourceRevision',''),a.get('Guidance','')) for a in active)
    fingerprint=hashlib.sha256(json.dumps(snapshot,separators=(',',':')).encode()).hexdigest()
    def as_list(value):return value if isinstance(value,list) else [value]
    def role(arn):
        result=iam.get_role(RoleName=arn.rsplit('/',1)[-1]).get('Role',{})
        if result.get('Arn')!=arn:raise ValueError('Existing role identity mismatch')
        return result
    trust=role(launch_role).get('AssumeRolePolicyDocument',{})
    if isinstance(trust,str):trust=json.loads(trust)
    allow=[s for s in as_list(trust.get('Statement',[])) if s.get('Effect')=='Allow']
    if not allow or any(set(s.get('Principal',{}))!={'Service'} or as_list(s['Principal']['Service'])!=['servicecatalog.amazonaws.com'] or set(as_list(s.get('Action')))!={'sts:AssumeRole'} for s in allow):raise ValueError('Launch role must have dedicated Service Catalog trust; effective permissions need separate review')
    if access=='consumer':role(consumer)
    def pages(operation,key,**arguments):
        token=None;seen=set();items=[]
        while True:
            response=getattr(client,operation)(**arguments,PageSize=20,**({'PageToken':token} if token else {}))
            items.extend(response.get(key,[]));token=response.get('NextPageToken')
            if not token:return items
            if token in seen:raise ValueError('Repeated catalog pagination token')
            seen.add(token)
    portfolios=pages('list_portfolios','PortfolioDetails')
    matches=[p for p in portfolios if p.get('DisplayName')==name]
    if not portfolio_id:
        if matches:raise ValueError('Portfolio name already exists; no implicit adoption')
        return {'status':'product-role-and-new-name-metadata-checked','activeArtifactCount':len(active),'artifactMetadataFingerprint':fingerprint,'effectiveLaunchOrRuntimeProven':False}
    expected_arn='arn:'+partition+':catalog:'+region+':'+account+':portfolio/'+portfolio_id
    if len(matches)!=1 or matches[0].get('Id')!=portfolio_id:raise ValueError('New portfolio not uniquely inventoried')
    response=client.describe_portfolio(Id=portfolio_id);portfolio=response.get('PortfolioDetail',{})
    for key,expected in {'Id':portfolio_id,'ARN':expected_arn,'DisplayName':name,'ProviderName':provider}.items():
        if portfolio.get(key)!=expected:raise ValueError('Portfolio mismatch: '+key)
    if sum(t.get('Key')=='Name' and t.get('Value')==name for t in response.get('Tags',[]))!=1:raise ValueError('Missing/duplicate portfolio Name tag')
    products=pages('search_products_as_admin','ProductViewDetails',PortfolioId=portfolio_id)
    if len(products)!=1 or products[0].get('ProductARN')!=product_arn:raise ValueError('Unexpected portfolio products')
    constraints=pages('list_constraints_for_portfolio','ConstraintDetails',PortfolioId=portfolio_id)
    if len(constraints)!=1:raise ValueError('Unexpected constraint set')
    constraint=constraints[0]
    for key,expected in {'Owner':account,'PortfolioId':portfolio_id,'ProductId':product,'Type':'LAUNCH'}.items():
        if constraint.get(key)!=expected:raise ValueError('Constraint scope/type mismatch')
    constraint_id=constraint.get('ConstraintId')
    if not constraint_id:raise ValueError('Missing constraint ID')
    result=client.describe_constraint(Id=constraint_id)
    actual_constraint=result.get('ConstraintDetail',{})
    if any(actual_constraint.get(key)!=constraint.get(key) for key in ('ConstraintId','Owner','PortfolioId','ProductId','Type')):raise ValueError('Constraint identity/scope changed')
    if result.get('Status')!='AVAILABLE' or json.loads(result.get('ConstraintParameters','{}'))!={'RoleArn':launch_role}:raise ValueError('Launch constraint unavailable or uses unexpected role parameters')
    principals=pages('list_principals_for_portfolio','Principals',PortfolioId=portfolio_id)
    expected_principals=[{'PrincipalARN':consumer,'PrincipalType':'IAM'}] if access=='consumer' else []
    if principals!=expected_principals:raise ValueError('Unexpected consumer/principal access')
    for kind in ('ACCOUNT','ORGANIZATION','ORGANIZATIONAL_UNIT','ORGANIZATION_MEMBER_ACCOUNT'):
        if pages('describe_portfolio_shares','PortfolioShareDetails',PortfolioId=portfolio_id,Type=kind):raise ValueError('Unexpected account/organization share')
    return {'status':'portfolio-and-launch-constraint-metadata-verified','portfolioArn':expected_arn,'consumerAssociationCount':len(principals),'activeArtifactCount':len(active),'artifactMetadataFingerprint':fingerprint,'effectiveLaunchOrRuntimeProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Catalog metadata only; no provisioning, engine invocation, grants or writes')
    parser.add_argument('--portfolio-id');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('CATALOG-CONFIG.json').read_text()),args.portfolio_id),indent=2))
`;
