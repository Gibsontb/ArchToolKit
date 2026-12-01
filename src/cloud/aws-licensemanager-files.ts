export const licenseGuide=`# Manual self-managed license configuration

This creates ONE new configuration in an account whose License Manager core service role is already established. It does not acquire a license, prove vendor entitlement, discover software, change Organizations, create service-linked roles, associate resources/AMIs/hosts, grant licenses, convert licenses, launch or stop workloads, or calculate vendor prices. Self-managed license configurations are distinct from Marketplace entitlements, managed grants, user-based subscriptions and Linux subscriptions.

## Required evidence
The license owner must identify the exact agreement, product/version, permitted deployment and BYOL rights, purchased units, term/renewal/support, counting metric, tenancy, resource minimums/maximums, stopped-resource treatment, CPU optimization and host-affinity restrictions. Record an approved reference without copying contract secrets into names/tags. Core and Socket configurations require Dedicated Hosts; Instance/vCPU can use the specifically approved tenancy. Instance counts and optional per-resource CPU bounds are different dimensions. A blank optional bound means no such rule is encoded; if a required vendor restriction cannot be represented, do not proceed as if the configuration ensures compliance.

RVTools vCPU allocations, physical core/socket totals, powered-on counts and memory commitment are inventory observations, not purchased entitlements. Map each software deployment to its actual host/VM, product and contract with unique identifiers. Account for host minimums, virtualization rights, license mobility, reassignment/affinity, disaster recovery, passive instances, clusters and support separately. Do not divide physical cores by an overcommit ratio to invent license quantities. Do not assume Broadcom, Microsoft, Oracle or another vendor has interchangeable rules or that a migration automatically transfers licenses.

Record civilian/DoD/State classification, actual account/region and approved boundary/ATO/SSP, applicable internal architecture/APLs and exceptions, DoDIN/CDM requirements and exact cryptographic evidence. Commercial/GovCloud FIPS transport is not a data authorization. The existing core role AWSServiceRoleForAWSLicenseManagerRole can let the service act on AWS resources. Its first-run console creation must have been separately reviewed; this package only reads that role. No console onboarding, IAM grant or cross-account organization integration runs here.

## Inspect, plan, create
Use approved Python3/boto3 credentials. Run python INSPECT.py to verify caller account/partition, exact preexisting service-role identity/trust, and paged configuration inventory with no same-name collision. Review effective IAM/SCP/service settings outside this metadata test. Then terraform init/validate/plan: exactly one manual configuration, no discovery/product information or resource associations. Owner-apply and retain the emitted ARN. Run python INSPECT.py --config-arn <exact-arn> to verify owner, ACTIVE status, name, counting type, purchased count, hard/soft limit, exact rule set, tag, no product discovery, zero consumption and zero paged resource associations. Zero consumption alone is insufficient because an AMI/stopped resource association might consume nothing. Inspection does not scan software or read a license key.

## Controlled association and migration
This is preparation, not a running enforcement deployment. A soft limit tracks overage; it does not stop launches. A hard limit can block later associated launches and must be tested with approved pilot capacity and failure recovery. No alert delivery is configured by this package; qualify notifications separately. Host affinity may delay reuse; stopped-resource and vCPU-optimization selections must match actual contract rights. Test the precise AMI/instance/host association and consumption model in an authorized pilot before scaling or cutover. The package deliberately exports no association or discovery write.

Systems Manager managed instances support vCPU/Instance self-managed licenses; on-premises Core/Socket topology cannot be assumed to enforce through that path. RDS Oracle/Db2 product discovery requires a distinct vCPU configuration with no rules or hard limit; this tenancy-rule workflow is not that RDS workflow. Automated discovery, license asset groups, RAM sharing, multi-account entitlements and application conversion need separate qualified changes.

## Cost and rollback
Model entitlement purchase/subscription/support/renewal from actual vendor quotes and terms, with one record per agreement and allocation. Infrastructure rates remain separate from software rights. Include dedicated-host capacity, idle/HA/DR capacity and dual-run reassignment limits where required. Neither this configuration nor RVTools supplies a current vendor unit price. Reconcile the separate TCO scenario against approved quotes, using matching currency/time horizons and excluding duplicate bundled licenses. No forced cloud savings or licensing compliance claim follows from zero recorded consumption.

Before expanding, changing or retiring a configuration, inventory actual associations/consumption and separately approved software rights. Do not delete/disable a used configuration to bypass launch limits or contractual obligations. Preserve evidence and licenses for rollback/DR. Terraform prevent_destroy protects this configuration, not the actual vendor contract or all external API changes. This package does not disassociate, reduce entitlements, disable enforcement or delete anything.

https://docs.aws.amazon.com/license-manager/latest/userguide/config-overview.html
https://docs.aws.amazon.com/license-manager/latest/userguide/create-license-configuration.html
https://docs.aws.amazon.com/license-manager/latest/userguide/license-manager-role-core.html
https://docs.aws.amazon.com/license-manager/latest/APIReference/API_ListAssociationsForLicenseConfiguration.html
https://docs.aws.amazon.com/general/latest/gr/licensemanager.html
`;

export const licenseInspection=String.raw`import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def inspect(config,config_arn=None,session=None):
    region,partition,account,name,kind,count,hard,rules,role_arn,prefix=(config[k] for k in ('region','partition','account','name','type','count','hard','rules','roleArn','prefix'))
    if region not in ('us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'): raise ValueError('Unqualified region')
    if partition!=('aws-us-gov' if region.startswith('us-gov-') else 'aws') or not re.fullmatch(r'\d{12}',account) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{2,79}',name): raise ValueError('Invalid scope')
    if kind not in ('vCPU','Instance','Core','Socket') or type(count) is not int or not 1<=count<=1000000000 or type(hard) is not bool: raise ValueError('Invalid entitlement units')
    if not isinstance(rules,list) or not rules or len(set(rules))!=len(rules): raise ValueError('Invalid/duplicate rules')
    if prefix!='arn:'+partition+':license-manager:'+region+':'+account+':license-configuration:lic-': raise ValueError('Invalid ARN prefix')
    if role_arn!='arn:'+partition+':iam::'+account+':role/aws-service-role/license-manager.amazonaws.com/AWSServiceRoleForAWSLicenseManagerRole': raise ValueError('Invalid core-role ARN')
    if config_arn and not re.fullmatch(re.escape(prefix)+r'[a-f0-9]{32}',config_arn): raise ValueError('Wrong configuration ARN scope')
    session=session or boto3.Session();sdk=Config(region_name=region,use_fips_endpoint=True,retries={'max_attempts':3,'mode':'standard'})
    identity=session.client('sts',config=sdk).get_caller_identity()
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:'+partition+':'): raise ValueError('Wrong caller')
    role=session.client('iam',config=sdk).get_role(RoleName='AWSServiceRoleForAWSLicenseManagerRole').get('Role',{})
    if role.get('Arn')!=role_arn or role.get('Path')!='/aws-service-role/license-manager.amazonaws.com/': raise ValueError('Core role missing/mismatched')
    policy=role.get('AssumeRolePolicyDocument',{});statements=policy.get('Statement',[])
    if isinstance(statements,dict): statements=[statements]
    def as_list(value): return value if isinstance(value,list) else [value]
    if not statements or any(s.get('Effect')!='Allow' or as_list(s.get('Action'))!=['sts:AssumeRole'] or s.get('Principal')!={'Service':'license-manager.amazonaws.com'} for s in statements): raise ValueError('Unexpected core service-role trust')
    client=session.client('license-manager',config=sdk)
    def pages(operation,key,**arguments):
        token=None;seen=set();items=[]
        while True:
            response=getattr(client,operation)(**arguments,MaxResults=100,**({'NextToken':token} if token else {}))
            items.extend(response.get(key,[]));token=response.get('NextToken')
            if not token:return items
            if token in seen:raise ValueError('Repeated pagination token')
            seen.add(token)
    configurations=pages('list_license_configurations','LicenseConfigurations')
    matches=[item for item in configurations if item.get('Name')==name]
    if not config_arn:
        if matches:raise ValueError('Name already exists; no implicit adoption')
        return {'status':'name-absent-core-role-present','inventoryCount':len(configurations)}
    if len(matches)!=1 or matches[0].get('LicenseConfigurationArn')!=config_arn: raise ValueError('Exact new configuration not uniquely inventoried')
    item=client.get_license_configuration(LicenseConfigurationArn=config_arn)
    for key,expected in {'LicenseConfigurationArn':config_arn,'OwnerAccountId':account,'Name':name,'Status':'ACTIVE','LicenseCountingType':kind,'LicenseCount':count,'LicenseCountHardLimit':hard,'ConsumedLicenses':0}.items():
        if item.get(key)!=expected:raise ValueError('Configuration mismatch: '+key)
    actual=item.get('LicenseRules',[])
    if len(actual)!=len(rules) or set(actual)!=set(rules):raise ValueError('Rule set mismatch')
    if item.get('ProductInformationList') or item.get('AutomatedDiscoveryInformation'):raise ValueError('Unexpected automated discovery')
    if sum(tag.get('Key')=='Name' and tag.get('Value')==name for tag in item.get('Tags',[]))!=1:raise ValueError('Missing/duplicate Name tag')
    associations=pages('list_associations_for_license_configuration','LicenseConfigurationAssociations',LicenseConfigurationArn=config_arn)
    if associations:raise ValueError('Configuration already associated; staging scope exceeded')
    return {'status':'manual-unassociated-configuration-metadata-verified','arn':config_arn,'licenseRightsOrPriceProven':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Metadata only; no discovery, grant, association or conversion writes')
    parser.add_argument('--config-arn');args=parser.parse_args()
    print(json.dumps(inspect(json.loads(Path(__file__).with_name('LICENSE-CONFIG.json').read_text()),args.config_arn),indent=2))
`;
