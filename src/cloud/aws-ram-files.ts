export const ramGuide=`# One private subnet shared within an existing organization

Creates a protected regional RAM share with the reviewed AWS-managed subnet permission, associates ONE existing owned nondefault private subnet, and optionally associates ONE different account in the same organization. Staged mode has no explicit consumer principal; it is not an IAM deny for administrators or other existing shares. Shared mode grants meaningful access: AWSRAMDefaultPermissionSubnet includes launching instances and creating network interfaces, subject to consumer IAM/service rules. This is not a read-only inventory share. No workloads are launched by this package, but consumers may create billable resources after access is granted.

## Prerequisites and scope
The owner and recipient must already belong to the same AWS organization. Organization-wide RAM sharing must already have been enabled BY THE MANAGEMENT ACCOUNT through RAM. Merely enabling Organizations trusted access is insufficient because it does not create the required AWSServiceRoleForResourceAccessManager. This package does not create IAM roles, enable trusted access, enroll accounts, accept invitations, change Organizations or list every account from a member network account. Obtain management-account evidence of existing RAM onboarding and recipient membership; preflight verifies the owner's organization but does not independently prove recipient membership or the management account's RAM setting. AWS enforces organization-only access at association; post inspection requires an internal associated principal. A denied API is never evidence of absence or permission to enable anything.

This initial lane uses four US commercial regions with standard TLS across RAM, EC2, STS and Organizations. RAM supports additional endpoints, but this package does not qualify the entire chain for FIPS/GovCloud. Apply actual civilian/DoD/State classification, account/network boundaries, SSP/ATO, DT/APL/exceptions, CDM/DoDIN applicability and cryptographic requirements to owners, recipients, logs and generated state. A shared subnet is not a cross-classification transfer authorization.

## Plan and inspect
1. Inventory subnet CIDRs, free addresses, route tables, NACLs, security groups, DNS, endpoints, IPAM, AZ IDs (account AZ names can differ), flow logs, egress/inspection and consumer service restrictions. The code requires nondefault VPC/subnet and public-IP-on-launch disabled; it does not prove the route table is private or inspect/modify its routes. Network owners must review routing explicitly. Shared VPC ownership does not transfer to the consumer.
2. Review the current default AWSRAMDefaultPermissionSubnet version and its actual policy. Enter that version and preserve approval. AWS permits only the default permission version for a new share. Terraform5.100 associates the permission ARN and cannot pin its version, so a default change between inspection and apply is a race: coordinate the window, stop on changed metadata and independently verify the resulting version. Existing attached permissions do not automatically update just because AWS changes the default. No managed permission is created or edited here.
3. Run python INSPECT.py using approved Python3/boto3 and read-only credentials. It verifies owner/organization, VPC/subnet, reviewed default permission and new-name absence. It reads no workload payload and performs no write. Existing identical names are rejected; adoption/import is a separately reviewed ownership operation.
4. Run terraform init/validate/plan. Review exactly two staged resources or three shared resources, account/region, subnet and recipient. Owner-apply only after approved preflight. There are no OU/organization-wide principals or external invitations in this lane. allow_external_principals=false also excludes the account-leave retention option that requires external sharing.
5. Run python INSPECT.py --share-arn <outputArn>. Require an ACTIVE owner share, exact subnet/permission version, exact staged/shared principal set and ASSOCIATED status. Pending associations or eventual-consistency mismatches are unresolved, not successful application delivery. Run a separately approved consumer pilot to test effective IAM, routing, DNS, quotas, address availability, actual launch/connectivity and logging. The metadata inspector does not prove those runtime controls.

## Migration, cost and retirement
Associate the intended application wave only after the pilot. Model consumer compute/storage/licenses and owner NAT/egress/transit/inspection/network charges in the separate TCO module; subnet sharing does not imply free networking or a savings percentage. Record which account pays each cost. Preserve IAM boundary evidence and monitoring for both accounts.

All generated share/association resources use prevent_destroy. Unsharing does not reliably terminate existing consumer resources; coordinate consumers, identify their ENIs/workloads, migrate/drain/test first, and obtain network-owner approval before a separate disassociation/retirement change. Do not weaken protections or delete state as a rollback. Network configuration and the original subnet remain owned by the source account.

https://docs.aws.amazon.com/vpc/latest/userguide/vpc-share-prerequisites.html
https://docs.aws.amazon.com/ram/latest/userguide/getting-started-sharing.html
https://docs.aws.amazon.com/ram/latest/userguide/security-ram-permissions.html
https://docs.aws.amazon.com/general/latest/gr/ram.html
`;

export const ramInspection=String.raw`import argparse,hashlib,json,re
from pathlib import Path
import boto3
from botocore.config import Config
def require(condition,message):
    if not condition:raise ValueError(message)
def inspect(c,share_arn=None,session=None):
    require(c['region'] in ('us-east-1','us-east-2','us-west-1','us-west-2') and re.fullmatch(r'\d{12}',c['account']) and re.fullmatch(r'o-[a-z0-9]{10,32}',c['organization']),'Invalid sharing scope')
    require(c['mode'] in ('staged','shared') and type(c['version']) is int and c['version']>0,'Invalid activation/version')
    require(re.fullmatch(r'vpc-(?:[a-f0-9]{8}|[a-f0-9]{17})',c['vpc']) and re.fullmatch(r'subnet-(?:[a-f0-9]{8}|[a-f0-9]{17})',c['subnet']),'Invalid network IDs')
    require(c['arn']=='arn:aws:ec2:'+c['region']+':'+c['account']+':subnet/'+c['subnet'] and c['permission']=='arn:aws:ram::aws:permission/AWSRAMDefaultPermissionSubnet','Wrong resource/permission scope')
    require((c['mode']=='staged' and c['recipient'] is None) or (c['mode']=='shared' and re.fullmatch(r'\d{12}',str(c['recipient'])) and c['recipient']!=c['account']),'Invalid recipient')
    if share_arn:require(re.fullmatch(r'arn:aws:ram:'+c['region']+':'+c['account']+r':resource-share/[a-zA-Z0-9-]+',share_arn),'Foreign share ARN')
    session=session or boto3.Session();cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=cfg).get_caller_identity();require(identity.get('Account')==c['account'] and identity.get('Arn','').startswith('arn:aws:'),'Wrong subnet owner')
    org=session.client('organizations',config=Config(region_name='us-east-1',use_fips_endpoint=False)).describe_organization().get('Organization',{})
    require(org.get('Id')==c['organization'] and org.get('FeatureSet')=='ALL','Wrong organization or all features not enabled')
    ec2=session.client('ec2',config=cfg);vpcs=ec2.describe_vpcs(VpcIds=[c['vpc']]).get('Vpcs',[]);subnets=ec2.describe_subnets(SubnetIds=[c['subnet']]).get('Subnets',[])
    require(len(vpcs)==1 and vpcs[0].get('VpcId')==c['vpc'] and vpcs[0].get('OwnerId')==c['account'] and vpcs[0].get('IsDefault') is False,'Wrong/default VPC owner')
    require(len(subnets)==1,'Unexpected subnet count');s=subnets[0]
    require(s.get('SubnetId')==c['subnet'] and s.get('SubnetArn')==c['arn'] and s.get('OwnerId')==c['account'] and s.get('VpcId')==c['vpc'] and s.get('State')=='available' and s.get('DefaultForAz') is False and s.get('MapPublicIpOnLaunch') is False,'Wrong/default/public/unavailable subnet')
    ram=session.client('ram',config=cfg)
    def pages(operation,key,**arguments):
        token=None;seen=set();items=[]
        while True:
            response=getattr(ram,operation)(**arguments,maxResults=100,**({'nextToken':token} if token else {}));items.extend(response.get(key,[]));token=response.get('nextToken')
            if not token:return items
            require(token not in seen,'Repeated RAM token');seen.add(token)
    permission=ram.get_permission(permissionArn=c['permission'],permissionVersion=c['version']).get('permission',{})
    require(permission.get('arn')==c['permission'] and permission.get('name')=='AWSRAMDefaultPermissionSubnet' and permission.get('resourceType')=='ec2:Subnet' and permission.get('version')==str(c['version']) and permission.get('defaultVersion') is True and permission.get('permissionType')=='AWS_MANAGED' and permission.get('status')=='ATTACHABLE' and not permission.get('permissionTemplateParameters'),'Permission identity/default version changed, unattachable or unsupported template parameters')
    policy=permission.get('permission');require(isinstance(policy,str) and isinstance(json.loads(policy),dict),'Missing permission policy')
    shares=pages('get_resource_shares','resourceShares',resourceOwner='SELF',**({'resourceShareArns':[share_arn]} if share_arn else {'name':c['name']}))
    if not share_arn:
        require(not shares,'Share name already exists; coordinate ownership instead of duplicate/adoption')
        return {'newNameAbsent':True,'permissionPolicySha256':hashlib.sha256(policy.encode()).hexdigest(),'recipientMembershipAndRamOrganizationOnboardingProven':False,'runtimeAccessProven':False}
    require(len(shares)==1,'Missing/duplicate share');share=shares[0]
    require(share.get('resourceShareArn')==share_arn and share.get('name')==c['name'] and share.get('owningAccountId')==c['account'] and share.get('allowExternalPrincipals') is False and share.get('status')=='ACTIVE' and share.get('featureSet')=='STANDARD' and any(t.get('key')=='Name' and t.get('value')==c['name'] for t in share.get('tags',[])),'Wrong share state/scope/tag')
    permissions=pages('list_resource_share_permissions','permissions',resourceShareArn=share_arn)
    require(len(permissions)==1 and permissions[0].get('arn')==c['permission'] and permissions[0].get('version')==str(c['version']),'Unexpected share permission/version')
    expected={'RESOURCE':[c['arn']],'PRINCIPAL':[c['recipient']] if c['mode']=='shared' else []}
    for kind,entities in expected.items():
        associations=pages('get_resource_share_associations','resourceShareAssociations',associationType=kind,resourceShareArns=[share_arn])
        require(sorted(a.get('associatedEntity','') for a in associations)==sorted(entities),'Unexpected association set')
        require(all(a.get('resourceShareArn')==share_arn and a.get('associationType')==kind and a.get('status')=='ASSOCIATED' and (kind!='PRINCIPAL' or a.get('external') is False) for a in associations),'Pending/failed/external association')
    return {'shareMetadataVerified':True,'staged':c['mode']=='staged','permissionPolicySha256':hashlib.sha256(policy.encode()).hexdigest(),'runtimeAccessProven':False}
if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Read-only owned subnet/RAM share metadata; no grants, organization changes or workload operations');parser.add_argument('--share-arn');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('RAM-CONFIG.json').read_text()),args.share_arn),indent=2))
`;
