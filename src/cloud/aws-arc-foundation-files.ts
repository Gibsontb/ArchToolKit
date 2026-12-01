/** Post-deployment metadata validation only; never reads application data or changes routing. */
export const arcFoundationCheck=String.raw`import argparse,json,re
from pathlib import Path
import boto3
from botocore.config import Config

def load(path):
    raw=Path(path).read_bytes()
    if len(raw)>1048576: raise ValueError('Metadata file exceeds 1MiB')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result: raise ValueError('Duplicate metadata key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite metadata')))

def validate(c,outputs):
    if c.get('region')!='us-west-2' or c.get('mode') not in ('NEW','EXISTING') or not re.fullmatch(r'[0-9]{12}',c.get('account','')): raise ValueError('Unexpected ARC configuration')
    keys=('cluster_arn','control_panel_arn','primary_control_arn','secondary_control_arn','primary_health_check_id','secondary_health_check_id');values={}
    for key in keys:
        item=outputs.get(key,{})
        if item.get('sensitive') is True or not isinstance(item.get('value'),str) or not item['value']: raise ValueError('Missing/nonliteral/sensitive output')
        values[key]=item['value']
    prefix='arn:aws:route53-recovery-control::'+c['account']+':'
    if not re.fullmatch(re.escape(prefix)+r'cluster/[A-Za-z0-9-]{1,64}',values['cluster_arn']): raise ValueError('Unexpected owned cluster ARN')
    if c['mode']=='EXISTING' and values['cluster_arn']!=c.get('cluster'): raise ValueError('Existing cluster output differs')
    if not re.fullmatch(re.escape(prefix)+r'controlpanel/[A-Za-z0-9-]{1,64}',values['control_panel_arn']): raise ValueError('Unexpected owned panel ARN')
    for cell in ('primary','secondary'):
        if not re.fullmatch(re.escape(values['control_panel_arn'])+r'/routingcontrol/[A-Za-z0-9-]{1,64}',values[cell+'_control_arn']): raise ValueError('Control outside intended panel')
        if not re.fullmatch(r'[A-Za-z0-9-]{1,64}',values[cell+'_health_check_id']): raise ValueError('Invalid health-check ID')
    if values['primary_control_arn']==values['secondary_control_arn'] or values['primary_health_check_id']==values['secondary_health_check_id']: raise ValueError('Require distinct controls/checks')
    return values

def clients(session=None):
    session=session or boto3.Session(region_name='us-west-2')
    cfg=Config(region_name='us-west-2',use_fips_endpoint=False)
    return (session.client('sts',config=cfg,endpoint_url='https://sts.us-west-2.amazonaws.com'),session.client('route53-recovery-control-config',config=cfg,endpoint_url='https://route53-recovery-control-config.us-west-2.amazonaws.com'),session.client('route53',config=Config(region_name='us-east-1',use_fips_endpoint=False),endpoint_url='https://route53.amazonaws.com'))

def check(c,outputs,sts,api,dns):
    values=validate(c,outputs);identity=sts.get_caller_identity()
    if identity.get('Account')!=c['account'] or not identity.get('Arn','').startswith('arn:aws:'): raise ValueError('Unexpected caller')
    cluster=api.describe_cluster(ClusterArn=values['cluster_arn']).get('Cluster',{})
    if cluster.get('ClusterArn')!=values['cluster_arn'] or cluster.get('Owner')!=c['account'] or cluster.get('Status')!='DEPLOYED': raise ValueError('Require exact owned DEPLOYED cluster')
    endpoints=cluster.get('ClusterEndpoints',[])
    if len(endpoints)!=5 or len({item.get('Region') for item in endpoints})!=5 or len({item.get('Endpoint') for item in endpoints})!=5: raise ValueError('Require five distinct returned regional endpoints')
    for item in endpoints:
        if not isinstance(item.get('Endpoint'),str) or not item['Endpoint'].startswith('https://') or not re.fullmatch(r'[a-z]{2}-[a-z]+-[0-9]',item.get('Region','')): raise ValueError('Invalid returned cluster endpoint descriptor')
    panel=api.describe_control_panel(ControlPanelArn=values['control_panel_arn']).get('ControlPanel',{})
    if panel.get('ControlPanelArn')!=values['control_panel_arn'] or panel.get('ClusterArn')!=values['cluster_arn'] or panel.get('Owner')!=c['account'] or panel.get('Status')!='DEPLOYED': raise ValueError('Unexpected owned panel/cluster/status')
    for cell in ('primary','secondary'):
        control=api.describe_routing_control(RoutingControlArn=values[cell+'_control_arn']).get('RoutingControl',{})
        if control.get('RoutingControlArn')!=values[cell+'_control_arn'] or control.get('ControlPanelArn')!=values['control_panel_arn'] or control.get('Owner')!=c['account'] or control.get('Status')!='DEPLOYED': raise ValueError('Unexpected owned control/panel/status')
        health=dns.get_health_check(HealthCheckId=values[cell+'_health_check_id']).get('HealthCheck',{});config=health.get('HealthCheckConfig',{})
        if health.get('Id')!=values[cell+'_health_check_id'] or config.get('Type')!='RECOVERY_CONTROL' or config.get('RoutingControlArn')!=values[cell+'_control_arn'] or config.get('Inverted',False) or config.get('Disabled',False): raise ValueError('Unexpected/inverted/disabled routing-control health check')
    return {'state':'RESOURCE_LINKS_VERIFIED','resources':values,'clusterEndpoints':sorted(endpoints,key=lambda item:item['Region']),'panelRoutingControlCount':panel.get('RoutingControlCount'),'routingStatesRead':False,'safetyRulesVerified':False,'dnsRecordsVerified':False,'applicationReady':False}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--terraform-outputs',required=True);parser.add_argument('--output',required=True);parser.add_argument('--approve-metadata-retention',action='store_true');args=parser.parse_args()
    if not args.approve_metadata_retention: raise ValueError('Approve configuration/endpoint metadata retention')
    if Path(args.output).exists(): raise FileExistsError('Use a fresh metadata output file')
    c=load(Path(__file__).resolve().parent/'ARC-CONFIG.json');outputs=load(args.terraform_outputs);validate(c,outputs)
    result=check(c,outputs,*clients())
    with Path(args.output).open('x',encoding='utf-8') as target:json.dump(result,target,sort_keys=True,indent=2);target.write('\n')
    print('Resource links verified only. Routing states, safety rules, DNS and application readiness remain unverified.')

if __name__=='__main__':main()
`;
