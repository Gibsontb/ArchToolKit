export const arcZonalGuide=`# Temporary manual zonal shift for an existing ALB/NLB

1. Confirm source account/region, load-balancer owner, actual AZ ID and independent application/dependency capacity in the remaining zones. This lane supports existing ACTIVE ALB/NLB resources already integrated with ARC, manual shift only, in four US commercial regions. It excludes ASG/EKS, Local Zones/Outposts, autoshift/practice configuration, overlapping shifts, resource creation, attribute changes, cancel/extend and GovCloud/FIPS qualification. Terraform verifies identity only; it does not execute Python or manage the load balancer.
2. Record applicable civilian/DoD/State classification and handling, source/remaining-zone boundary, DT product approval/exception, SSP/ATO, CDM/DoDIN applicability and cryptographic-path evidence with responsible owners. No workload payload is read, but resource names, IPs, subnets, groups, alarms and comments may be returned transiently by metadata APIs. Owner approval covers those reads and retained selected identifiers/topology/creation/attributes/AZ weights. The client omits resource names, addresses, groups, alarm descriptions and free-text comments from retained snapshots. A metadata hash does not prove effective IAM, authorization, capacity, data residency or application safety.
3. Before generating a change, independently review actual targets, health/fail-open state, cross-zone behavior, keepalive/drain timing, shared targets, replication and restoration. Zonal shift has no intended effect on a failing-open load balancer or single-AZ target groups. When ALB is behind NLB, shift the NLB. For cross-zone enabled NLB, every attached target group must enable cross-zone or inherit the LB setting. Shared targets may lose capacity for other load balancers too. This client does not inspect target health, target-group policies or prove these topology conditions. Expiry automatically permits traffic to return; verify recovery before expiry or obtain a separate approved extension/cancel procedure. No automatic rollback is provided.
4. Use approved current Python/boto3 and temporary credentials with sts:GetCallerIdentity, elasticloadbalancing:DescribeLoadBalancers/DescribeLoadBalancerAttributes, ec2:DescribeAvailabilityZones and arc-zonal-shift:GetManagedResource/ListZonalShifts/StartZonalShift for the intended resources/actions. No IAM policy is attached here. Existing zonal_shift.config.enabled must be true; enable it through a separate reviewed ELB change if absent. The script never enables autoshift or mutates attributes. Price actual LB, duplicate capacity, transfer/processing, monitoring and operational overlap using approved regional rates/quotes; no invented flat rate or guaranteed savings.
5. Run python ZONAL.py --capture-baseline approved-zonal.json. It verifies exact caller and ACTIVE owned ALB/NLB, two or more regular available AZs, account-specific zone-name-to-ID mapping, existing integration and full ARC weights of1. It rejects any active shift/autoshift/practice configuration or enabled autoshift. Selected topology, creation identity, relevant attributes and weights are written exclusively to a configuration-bound baseline. Review it with the owner and coordinate a change window. Reads and the later start are not an atomic lock or compare-and-swap.
6. After independently verifying remaining-zone capacity, topology, health and safe restoration, run python ZONAL.py --start --baseline approved-zonal.json --confirm-account YOUR_ACCOUNT --confirm-away YOUR_AZ_ID --approve-capacity-and-restoration --output fresh-zonal-directory. It rechecks the baseline, reserves a fresh directory and writes INTENT.json before ONE no-retry StartZonalShift. It sends only the selected resource/AZ/duration and a bounded nonsecret change reference comment. A returned ACTIVE shift receipt is not proof that traffic drained, targets are healthy or the application recovered. Connections can persist, including across the selected interval.
7. On timeout, service error, missing/invalid receipt or local write failure, preserve INTENT and reconcile actual state before any rerun. Do not assume failure means no shift occurred. Run python ZONAL.py --status for a read-only list of visible shifts for this exact resource, or add --receipt fresh-zonal-directory/ACCEPTED.json to inspect the accepted ID. Status paginates and discards comments. No visible record is not proof of absence or expiry. Expiry changes since the receipt are surfaced for owner review. ACTIVE/EXPIRED/CANCELED describes the control operation, not DNS, connection drain, target health, capacity or application acceptance.
8. Monitor real request/error/latency/connection/target/capacity metrics, dependencies and data integrity through start, drain and expiry/restoration. Obtain owner acceptance independently. The script performs no cancellation, extension, load-balancer deletion, source retirement, automatic failback or workload migration. Preserve the baseline, intent and selected receipt/status metadata under approved retention and reconcile any concurrent operational changes.

References verified November29,2026:
- https://docs.aws.amazon.com/arc-zonal-shift/latest/api/API_GetManagedResource.html
- https://docs.aws.amazon.com/arc-zonal-shift/latest/api/API_StartZonalShift.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/arc-zonal-shift.resource-types.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/arc-zonal-shift.resource-types.app-load-balancers.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/arc-zonal-shift.resource-types.network-load-balancers.html
- https://docs.aws.amazon.com/r53recovery/latest/dg/getting-started-cli-zonalshift.html
- https://docs.aws.amazon.com/service-authorization/latest/reference/list_arc-zonal-shift.html
- https://docs.aws.amazon.com/general/latest/gr/arc.html
`;
export const arcZonalProgram=String.raw`import argparse,datetime,hashlib,json,math,re
from pathlib import Path
import boto3
from botocore.config import Config

def encoded(value):
    def date(v):
        if isinstance(v,datetime.datetime) and v.tzinfo is not None:return v.isoformat()
        raise ValueError('Unexpected metadata value')
    return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False,default=date).encode('utf-8')

def load(path):
    raw=Path(path).read_bytes()
    if len(raw)>1048576:raise ValueError('Metadata file exceeds 1MiB')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate metadata key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite metadata')))

def validate(c):
    if c.get('approved') is not True or c.get('region') not in ('us-east-1','us-east-2','us-west-1','us-west-2') or not re.fullmatch(r'[0-9]{12}',c.get('account','')):raise ValueError('Approved qualified account/region required')
    match=re.fullmatch(re.escape('arn:aws:elasticloadbalancing:'+c['region']+':'+c['account']+':loadbalancer/')+r'(app|net)/[A-Za-z0-9-]{1,32}/[0-9a-f]{16}',c.get('resource',''))
    if not match:raise ValueError('Exact owned regional ALB/NLB ARN required')
    if not re.fullmatch(r'[a-z0-9]+-az[0-9]+',c.get('away','')) or len(c['away'])>20:raise ValueError('Use an actual regular AZ ID')
    if c.get('duration') not in ('1m','5m','15m','30m','1h','2h','4h','8h','12h','24h','48h','72h'):raise ValueError('Unqualified duration')
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,63}',c.get('change','')):raise ValueError('Use an approved nonsecret change reference')
    return 'application' if match[1]=='app' else 'network'

def clients(c,session=None):
    validate(c);session=session or boto3.Session(region_name=c['region']);cfg=Config(region_name=c['region'],use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:session.client(name,config=cfg,endpoint_url='https://'+prefix+'.'+c['region']+'.amazonaws.com') for name,prefix in [('sts','sts'),('elbv2','elasticloadbalancing'),('ec2','ec2'),('arc-zonal-shift','arc-zonal-shift')]}

def caller(c,api):
    validate(c);identity=api['sts'].get_caller_identity()
    if identity.get('Account')!=c['account'] or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Unexpected caller account/partition')

def inspect(c,api):
    kind=validate(c);caller(c,api)
    rows=api['elbv2'].describe_load_balancers(LoadBalancerArns=[c['resource']]).get('LoadBalancers',[])
    if len(rows)!=1:raise ValueError('Require one exact load balancer')
    lb=rows[0]
    if lb.get('LoadBalancerArn')!=c['resource'] or lb.get('Type')!=kind or lb.get('State',{}).get('Code')!='active' or not isinstance(lb.get('CreatedTime'),datetime.datetime) or lb['CreatedTime'].tzinfo is None:raise ValueError('Require exact ACTIVE typed load balancer with creation identity')
    if not re.fullmatch(r'vpc-(?:[0-9a-f]{8}|[0-9a-f]{17})',lb.get('VpcId','')) or lb.get('Scheme') not in ('internal','internet-facing') or lb.get('IpAddressType') not in ('ipv4','dualstack','dualstack-without-public-ipv4'):raise ValueError('Incomplete load-balancer topology')
    zones=lb.get('AvailabilityZones',[]);names=[zone.get('ZoneName') for zone in zones]
    if len(zones)<2 or len(set(names))!=len(zones) or any(not isinstance(name,str) or not re.fullmatch(re.escape(c['region'])+r'[a-z]',name) for name in names) or any(zone.get('OutpostId') for zone in zones):raise ValueError('Require multiple regular availability zones')
    if any(not re.fullmatch(r'subnet-(?:[0-9a-f]{8}|[0-9a-f]{17})',zone.get('SubnetId','')) for zone in zones):raise ValueError('Incomplete zonal subnet identity')
    attributes={}
    for item in api['elbv2'].describe_load_balancer_attributes(LoadBalancerArn=c['resource']).get('Attributes',[]):
        key=item.get('Key');value=item.get('Value')
        if key in attributes and attributes[key]!=value:raise ValueError('Conflicting attribute metadata')
        attributes[key]=value
    if attributes.get('zonal_shift.config.enabled')!='true' or attributes.get('load_balancing.cross_zone.enabled') not in ('true','false'):raise ValueError('Existing ARC integration and known cross-zone setting required')
    mapping=api['ec2'].describe_availability_zones(ZoneNames=sorted(names)).get('AvailabilityZones',[]);by_name={}
    for zone in mapping:
        name=zone.get('ZoneName');identifier=zone.get('ZoneId','')
        if name in by_name or zone.get('RegionName')!=c['region'] or zone.get('ZoneType')!='availability-zone' or zone.get('State')!='available' or not re.fullmatch(r'[a-z0-9]+-az[0-9]+',identifier):raise ValueError('Unexpected/duplicate/unavailable regular AZ mapping')
        by_name[name]=identifier
    if set(by_name)!=set(names) or len(set(by_name.values()))!=len(names) or c['away'] not in by_name.values():raise ValueError('Selected AZ ID must belong to exact load balancer topology')
    managed=api['arc-zonal-shift'].get_managed_resource(resourceIdentifier=c['resource']);weights=managed.get('appliedWeights',{})
    if managed.get('arn')!=c['resource'] or type(managed.get('zonalShifts')) is not list or type(managed.get('autoshifts')) is not list or managed['zonalShifts'] or managed['autoshifts'] or managed.get('practiceRunConfiguration') or managed.get('zonalAutoshiftStatus')!='DISABLED':raise ValueError('Require exact manual-only managed resource without overlapping shifts/practice configuration')
    if not isinstance(weights,dict) or set(weights)!=set(by_name.values()) or any(type(value) not in (int,float) or not math.isfinite(value) or value!=1 for value in weights.values()):raise ValueError('Require full unshifted weights for all exact AZ IDs')
    retained={'arn':c['resource'],'created':lb['CreatedTime'],'type':kind,'scheme':lb.get('Scheme'),'vpc':lb.get('VpcId'),'ipAddressType':lb.get('IpAddressType'),'zones':sorted([{'name':zone['ZoneName'],'id':by_name[zone['ZoneName']],'subnet':zone.get('SubnetId')} for zone in zones],key=lambda zone:zone['id']),'attributes':{key:attributes[key] for key in ('zonal_shift.config.enabled','load_balancing.cross_zone.enabled','client_keep_alive.seconds','idle_timeout.timeout_seconds') if key in attributes},'weights':weights,'autoshift':'DISABLED'}
    return json.loads(encoded(retained))

def record(c,response):
    identifier=response.get('zonalShiftId','');start=response.get('startTime');expiry=response.get('expiryTime')
    if not re.fullmatch(r'[a-z0-9]+-az[0-9]+',response.get('awayFrom','')) or len(response['awayFrom'])>20:raise ValueError('Unexpected returned AZ ID')
    if not re.fullmatch(r'[A-Za-z0-9-]{6,36}',identifier) or response.get('resourceIdentifier')!=c['resource'] or response.get('awayFrom')!=c['away'] or response.get('status') not in ('ACTIVE','EXPIRED','CANCELED'):raise ValueError('Unexpected scoped shift metadata')
    if not isinstance(start,datetime.datetime) or start.tzinfo is None or not isinstance(expiry,datetime.datetime) or expiry.tzinfo is None or expiry<=start:raise ValueError('Unexpected shift timestamps')
    return {'id':identifier,'resource':c['resource'],'away':c['away'],'start':start.isoformat(),'expiry':expiry.isoformat(),'status':response['status']}

def write(path,value):
    with Path(path).open('xb') as target:target.write(encoded(value)+b'\n')

def status(c,api,receipt):
    caller(c,api);expected=None
    if receipt:
        saved=load(receipt)
        if saved.get('configSha256')!=hashlib.sha256(encoded(c)).hexdigest() or not isinstance(saved.get('shift'),dict):raise ValueError('Receipt/configuration mismatch')
        expected=saved['shift']
        if expected.get('resource')!=c['resource'] or expected.get('away')!=c['away'] or not re.fullmatch(r'[A-Za-z0-9-]{6,36}',expected.get('id','')):raise ValueError('Unexpected receipt scope')
    result={};tokens=set();token=None
    while True:
        request={'resourceIdentifier':c['resource']}
        if token:request['nextToken']=token
        page=api['arc-zonal-shift'].list_zonal_shifts(**request)
        for item in page.get('items',[]):
            # Other zonal shifts may legitimately use a different AZ; do not attribute them to this request.
            if item.get('resourceIdentifier')!=c['resource']:raise ValueError('Foreign resource in shift listing')
            if expected and item.get('zonalShiftId')!=expected['id']:continue
            scoped={**c,'away':item.get('awayFrom')};row=record(scoped,item)
            if row['id'] in result and result[row['id']]!=row:raise ValueError('Conflicting duplicate shift')
            result[row['id']]=row
        token=page.get('nextToken')
        if not token:break
        if not isinstance(token,str) or token in tokens or len(tokens)>=1000:raise ValueError('Invalid/repeated/excessive pagination')
        tokens.add(token)
    if expected:
        row=result.get(expected['id'])
        if not row or row['away']!=expected['away'] or row['start']!=expected['start']:raise ValueError('Receipt ID not uniquely consistent/visible; do not infer absence or expiry')
        return {'state':'SHIFT_STATUS_ONLY','shift':row,'expiryChangedSinceAcceptance':row['expiry']!=expected['expiry'],'applicationVerified':False}
    return {'state':'VISIBLE_SHIFTS_ONLY_NOT_ATTRIBUTION_OR_ABSENCE_PROOF','shifts':sorted(result.values(),key=lambda row:row['id']),'applicationVerified':False}

def run(c,args,api):
    validate(c)
    if args.status:return status(c,api,args.receipt)
    if args.start and (args.confirm_account!=c['account'] or args.confirm_away!=c['away'] or not args.approve_capacity_and_restoration):raise ValueError('Explicit account/AZ and independent capacity/restoration approval required')
    snapshot=inspect(c,api);digest=hashlib.sha256(encoded(c)).hexdigest()
    if args.capture_baseline:
        write(args.capture_baseline,{'configSha256':digest,'snapshot':snapshot});return {'state':'BASELINE_CAPTURED','applicationVerified':False}
    if not args.start or not args.baseline or not args.output:raise ValueError('Explicit start, reviewed baseline and fresh output required')
    baseline=load(args.baseline)
    if baseline.get('configSha256')!=digest or baseline.get('snapshot')!=snapshot:raise ValueError('Observed baseline/configuration drift')
    out=Path(args.output);out.mkdir(parents=False,exist_ok=False);request={'resourceIdentifier':c['resource'],'awayFrom':c['away'],'expiresIn':c['duration'],'comment':'Approved change '+c['change']}
    write(out/'INTENT.json',{'configSha256':digest,'request':request,'baselineSha256':hashlib.sha256(encoded(snapshot)).hexdigest(),'capacityAndRestorationDeclared':True})
    try:response=api['arc-zonal-shift'].start_zonal_shift(**request)
    except Exception:raise RuntimeError('Shift outcome uncertain. Preserve intent and reconcile visible shifts before any retry.') from None
    shift=record(c,response);seconds=int(c['duration'][:-1])*(60 if c['duration'].endswith('m') else 3600)
    if response.get('ResponseMetadata',{}).get('HTTPStatusCode')!=201 or shift['status']!='ACTIVE' or abs((response['expiryTime']-response['startTime']).total_seconds()-seconds)>1 or response.get('comment')!=request['comment']:raise ValueError('Unexpected start receipt; reconcile actual shift before any retry')
    write(out/'ACCEPTED.json',{'configSha256':digest,'shift':shift,'applicationVerified':False})
    return {'state':'ACTIVE_RECEIPT_ONLY','shift':shift,'applicationVerified':False,'trafficDrainedVerified':False}

def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group(required=True);mode.add_argument('--capture-baseline');mode.add_argument('--start',action='store_true');mode.add_argument('--status',action='store_true')
    parser.add_argument('--baseline');parser.add_argument('--receipt');parser.add_argument('--confirm-account');parser.add_argument('--confirm-away');parser.add_argument('--approve-capacity-and-restoration',action='store_true');parser.add_argument('--output');args=parser.parse_args()
    c=load(Path(__file__).resolve().parent/'ZONAL-CONFIG.json');print(json.dumps(run(c,args,clients(c)),sort_keys=True))

if __name__=='__main__':main()
`;
