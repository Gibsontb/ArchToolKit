export const networkMonitorInspection=String.raw`#!/usr/bin/env python3
"""Read-only source network and probe metadata. Never sends packets or creates probes."""
import argparse,ipaddress,json,re,sys
from pathlib import Path
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
def require(ok,message):
    if not ok: raise ValueError(message)

def configuration():
    def unique(pairs):
        result={}
        for key,value in pairs:
            require(key not in result,'Duplicate configuration key')
            result[key]=value
        return result
    def invalid(value): raise ValueError('Nonfinite JSON')
    with Path(__file__).with_name('NETWORK-CONFIG.json').open('rb') as source:
        raw=source.read(65537)
    require(len(raw)<=65536,'Configuration too large')
    c=json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid)
    fields={'region','name','account','subnet','sourceArn','destination','protocol','port','packet','aggregation'}
    require(isinstance(c,dict) and set(c)==fields,'Invalid configuration fields')
    require(all(isinstance(c[key],str) for key in fields-{'port','packet','aggregation'}),'Invalid configuration types')
    require(c['region'] in ['us-east-1','us-east-2','us-west-1','us-west-2'] and re.fullmatch(r'[A-Za-z0-9_-]{1,200}',c['name']) and re.fullmatch(r'[0-9]{12}',c['account']),'Invalid region/name/owner')
    require(re.fullmatch(r'subnet-(?:[a-f0-9]{8}|[a-f0-9]{17})',c['subnet']) and c['sourceArn']=='arn:aws:ec2:'+c['region']+':'+c['account']+':subnet/'+c['subnet'],'Invalid source subnet ARN')
    destination=ipaddress.ip_address(c['destination'])
    require(destination.version==4 and str(destination)==c['destination'] and str(destination)!='10.0.0.2' and any(destination in ipaddress.ip_network(cidr) for cidr in ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16']),'Invalid private destination')
    require(c['protocol'] in ['TCP','ICMP'],'Invalid probe protocol')
    require((type(c['port']) is int and 1<=c['port']<=65535) if c['protocol']=='TCP' else c['port'] is None,'Invalid protocol/port')
    require(type(c['packet']) is int and 56<=c['packet']<=8500 and type(c['aggregation']) is int and c['aggregation'] in [30,60],'Invalid packet size/aggregation')
    return c
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--probe');args=parser.parse_args()
    if args.probe: require(re.fullmatch(r'probe-[A-Za-z0-9-]{21,64}',args.probe),'Invalid actual probe ID')
    c=configuration()
    session=boto3.Session(region_name=c['region']);cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    require(session.client('sts',region_name=c['region'],config=cfg).get_caller_identity()['Account']==c['account'],'Wrong source/monitor owner account')
    ec2=session.client('ec2',region_name=c['region'],config=cfg);client=session.client('networkmonitor',region_name=c['region'],config=cfg)
    rows=ec2.describe_subnets(SubnetIds=[c['subnet']])['Subnets'];require(len(rows)==1,'Expected exact source subnet');s=rows[0]
    require(s.get('SubnetId')==c['subnet'] and s.get('OwnerId')==c['account'] and s.get('State')=='available' and not s.get('MapPublicIpOnLaunch') and not s.get('Ipv6Native') and not s.get('OutpostArn') and s.get('AvailableIpAddressCount',0)>=6,'Source owner/private regional subnet/IP planning floor mismatch')
    require(re.fullmatch(re.escape(c['region'])+r'[a-z]',s.get('AvailabilityZone','')),'Local/Wavelength source zones require separate qualification')
    vpc=s['VpcId'];rows=ec2.describe_vpcs(VpcIds=[vpc])['Vpcs'];require(len(rows)==1 and rows[0].get('VpcId')==vpc and rows[0].get('OwnerId')==c['account'] and rows[0].get('State')=='available','Source VPC owner/state mismatch');v=rows[0]
    destination=ipaddress.ip_address(c['destination'])
    require(destination.version==4 and any(destination in ipaddress.ip_network(n) for n in ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16']) and str(destination)!='10.0.0.2','Expected approved RFC1918 IPv4 destination')
    cidrs={v['CidrBlock']}|{a['CidrBlock'] for a in v.get('CidrBlockAssociationSet',[]) if a.get('CidrBlockState',{}).get('State')=='associated'}
    require(all(destination not in ipaddress.ip_network(cidr) for cidr in cidrs),'Initial hybrid probe destination must be outside all source VPC CIDRs')
    routes=ec2.describe_route_tables(Filters=[{'Name':'association.subnet-id','Values':[c['subnet']]}])['RouteTables']
    if not routes: routes=ec2.describe_route_tables(Filters=[{'Name':'vpc-id','Values':[vpc]},{'Name':'association.main','Values':['true']}])['RouteTables']
    require(len(routes)==1 and routes[0].get('VpcId')==vpc and routes[0].get('OwnerId')==c['account'],'Ambiguous/foreign effective route table')
    candidates=[]
    for route in routes[0].get('Routes',[]):
        require(not str(route.get('GatewayId','')).startswith('igw-'),'Source subnet has an unreviewed direct internet gateway route')
        cidr=route.get('DestinationCidrBlock')
        if cidr and destination in ipaddress.ip_network(cidr): candidates.append((ipaddress.ip_network(cidr).prefixlen,route))
    require(candidates,'No IPv4 CIDR route to approved hybrid destination; prefix-list-only paths need separate review')
    longest=max(item[0] for item in candidates);selected=[route for prefix,route in candidates if prefix==longest]
    require(len(selected)==1,'Ambiguous equal-prefix routes require owner review')
    best=selected[0];require(best.get('State')=='active','Selected longest-prefix route is not active')
    require(str(best.get('GatewayId','')).startswith('vgw-') or any(best.get(key) for key in ['TransitGatewayId','NetworkInterfaceId','InstanceId','VpcPeeringConnectionId','CoreNetworkArn']),'Expected approved routed hybrid path; local/NAT/default internet path is outside initial scope')
    try: monitor=client.get_monitor(monitorName=c['name'])
    except ClientError as error:
        require(not args.probe and error.response.get('Error',{}).get('Code')=='ResourceNotFoundException','Monitor lookup failed; absence not established')
        print(json.dumps({'preflightMetadataVerified':True,'existingMonitor':False,'routeTable':routes[0]['RouteTableId'],'connectivityProven':False,'ownerTrafficFirewallAndServiceRoleApprovalRequired':True}));return
    require(args.probe,'Monitor already exists; reconcile instead of implicitly adopting')
    arn='arn:aws:networkmonitor:'+c['region']+':'+c['account']+':monitor/'+c['name']
    require(monitor.get('monitorName')==c['name'] and monitor.get('monitorArn')==arn and monitor.get('state')=='ACTIVE' and monitor.get('aggregationPeriod')==c['aggregation'],'Monitor identity/state/aggregation mismatch')
    probes=monitor.get('probes',[]);require(len(probes)==1 and probes[0].get('probeId')==args.probe,'Expected exactly the generated probe, no extra traffic sources')
    probe=client.get_probe(monitorName=c['name'],probeId=args.probe)
    for p in [probes[0],probe]:
        require(p.get('probeId')==args.probe and p.get('probeArn')=='arn:aws:networkmonitor:'+c['region']+':'+c['account']+':probe/'+args.probe and p.get('state')=='ACTIVE' and p.get('sourceArn')==c['sourceArn'] and p.get('vpcId')==vpc and p.get('destination')==c['destination'] and p.get('protocol')==c['protocol'] and p.get('addressFamily')=='IPV4' and p.get('packetSize')==c['packet'],'Probe source/destination/identity/state/settings mismatch')
        require(p.get('destinationPort')==c['port'] if c['protocol']=='TCP' else p.get('destinationPort') in [None,0],'Unexpected destination port')
    print(json.dumps({'probeMetadataVerified':True,'probe':args.probe,'protocol':c['protocol'],'connectivityProven':False,'metricCompletenessProven':False,'applicationReadinessProven':False,'ownerMetricsFirewallAndRecoveryReviewRequired':True},sort_keys=True))
if __name__=='__main__':
    try: main()
    except Exception:
        print('Network Synthetic Monitor metadata check failed. Reconcile approved network/probe scope and read permissions; no active probe or network changes were invoked.',file=sys.stderr);sys.exit(1)
`;
