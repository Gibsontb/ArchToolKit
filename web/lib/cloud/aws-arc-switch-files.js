/** Reviewed maintenance-window pair transition; control plane must remain available. */
export const arcPairSwitch=String.raw`import argparse,hashlib,json,re,runpy
from pathlib import Path
from urllib.parse import urlsplit
import boto3
from botocore.config import Config

def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')

def rules(api,account,panel,controls):
    result={};tokens=set();token=None
    while True:
        request={'ControlPanelArn':panel}
        if token:request['NextToken']=token
        page=api.list_safety_rules(**request)
        for wrapper in page.get('SafetyRules',[]):
            if set(wrapper)!=set(['ASSERTION']):raise ValueError('Only the reviewed dedicated two-assertion panel is qualified')
            rule=wrapper['ASSERTION'];arn=rule.get('SafetyRuleArn','');config=rule.get('RuleConfig',{})
            if type(config.get('Threshold')) is not int or type(config.get('Inverted')) is not bool:raise ValueError('Invalid rule configuration types')
            if rule.get('ControlPanelArn')!=panel or rule.get('Owner')!=account or rule.get('Status')!='DEPLOYED' or not re.fullmatch(re.escape(panel)+r'/safetyrule/[A-Za-z0-9-]{1,64}',arn):raise ValueError('Unexpected owned deployed safety rule')
            asserted=rule.get('AssertedControls',[])
            if len(asserted)!=2 or set(asserted)!=set(controls) or type(rule.get('WaitPeriodMs')) is not int or rule['WaitPeriodMs']<5000:raise ValueError('Unexpected rule scope/evaluation delay')
            if config not in ({'Type':'ATLEAST','Threshold':1,'Inverted':False},{'Type':'ATLEAST','Threshold':2,'Inverted':True}):raise ValueError('Require both exactly-one safeguards')
            normalized={'arn':arn,'controls':sorted(asserted),'config':config,'waitPeriodMs':rule['WaitPeriodMs']}
            if arn in result and result[arn]!=normalized:raise ValueError('Conflicting duplicate rule')
            result[arn]=normalized
            if len(result)>2:raise ValueError('Unexpected additional safety rule')
        next_token=page.get('NextToken')
        if not next_token:break
        if not isinstance(next_token,str) or next_token in tokens:raise ValueError('Invalid/repeated rule pagination')
        tokens.add(next_token);token=next_token
        if len(tokens)>100:raise ValueError('Excessive safety pagination')
    configs=[rule['config'] for rule in result.values()]
    if len(result)!=2 or {'Type':'ATLEAST','Threshold':1,'Inverted':False} not in configs or {'Type':'ATLEAST','Threshold':2,'Inverted':True} not in configs:raise ValueError('Both deployed exactly-one safeguards required before switching')
    return sorted(result.values(),key=lambda rule:rule['arn'])

def states(client,values):
    result={}
    for cell in ('primary','secondary'):
        arn=values[cell+'_control_arn'];response=client.get_routing_control_state(RoutingControlArn=arn)
        if response.get('RoutingControlArn')!=arn or response.get('RoutingControlState') not in ('On','Off'):raise ValueError('Unexpected routing-control state response')
        result[cell]=response['RoutingControlState']
    return result

def endpoint_client(session,metadata,region):
    if region!='us-west-2':raise ValueError('Only the returned Oregon data endpoint is qualified in this maintenance lane')
    matches=[item for item in metadata['clusterEndpoints'] if item.get('Region')==region]
    if len(matches)!=1:raise ValueError('No unique returned endpoint for selected signing region')
    url=matches[0]['Endpoint'];parsed=urlsplit(url)
    if parsed.scheme!='https' or parsed.username or parsed.password or parsed.port or parsed.query or parsed.fragment or not parsed.hostname or not (parsed.hostname.endswith('.amazonaws.com') or parsed.hostname.endswith('.api.aws')):raise ValueError('Unexpected returned commercial HTTPS endpoint')
    return session.client('route53-recovery-cluster',config=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'}),endpoint_url=url)

def write(path,value):
    with Path(path).open('xb') as target:target.write(canonical(value)+b'\n')

def run(c,outputs,args,verifier,session):
    if args.active not in ('primary','secondary'):raise ValueError('Declare expected active cell')
    if not args.approve_metadata_retention:raise ValueError('Approve resource/endpoint/rule metadata retention')
    target='secondary' if args.active=='primary' else 'primary'
    if args.switch and (args.confirm_account!=c.get('account') or args.confirm_target!=target or not args.approve_target_ready):raise ValueError('Explicit account/target confirmation and independent target-readiness approval required')
    metadata=verifier['check'](c,outputs,*verifier['clients'](session));values=metadata['resources']
    if type(metadata.get('panelRoutingControlCount')) is not int or metadata['panelRoutingControlCount']!=2:raise ValueError('Require the dedicated two-control panel')
    api=session.client('route53-recovery-control-config',config=Config(region_name='us-west-2',use_fips_endpoint=False),endpoint_url='https://route53-recovery-control-config.us-west-2.amazonaws.com')
    safety=rules(api,c['account'],values['control_panel_arn'],[values['primary_control_arn'],values['secondary_control_arn']])
    client=endpoint_client(session,metadata,args.endpoint_region)
    first=states(client,values);second=states(client,values)
    if first!=second:raise ValueError('Observed state drift; coordinate with owner before any transition')
    expected={args.active:'On',target:'Off'};desired={args.active:'Off',target:'On'}
    binding={'config':c,'resources':values,'endpoints':metadata['clusterEndpoints'],'rules':safety,'active':args.active,'endpointRegion':args.endpoint_region}
    digest=hashlib.sha256(canonical(binding)).hexdigest()
    if args.capture_baseline:
        if first!=expected:raise ValueError('Expected exact active/standby source states before baseline capture')
        write(args.capture_baseline,{'bindingSha256':digest,'metadata':binding,'sourceStates':first})
        return {'state':'BASELINE_CAPTURED','targetReady':False,'applicationVerified':False}
    if not args.baseline:raise ValueError('Reviewed baseline required')
    baseline=verifier['load'](args.baseline)
    if baseline.get('bindingSha256')!=digest or baseline.get('metadata')!=binding or baseline.get('sourceStates')!=expected:raise ValueError('Baseline/configuration/safety drift; owner review required')
    if args.status:
        return {'state':'TARGET_STATES_ONLY' if first==desired else 'SOURCE_STATES_ONLY' if first==expected else 'UNEXPECTED_STATES','states':first,'applicationVerified':False,'dnsVerified':False}
    if not args.switch or first!=expected or not args.output:raise ValueError('Explicit switch, unchanged source states and fresh output directory required')
    out=Path(args.output);out.mkdir(parents=False,exist_ok=False)
    entries=[{'RoutingControlArn':values[cell+'_control_arn'],'RoutingControlState':desired[cell]} for cell in ('primary','secondary')]
    write(out/'INTENT.json',{'bindingSha256':digest,'sourceStates':first,'targetStates':desired,'entries':entries,'targetReadyDeclared':True,'applicationVerified':False})
    try:response=client.update_routing_control_states(UpdateRoutingControlStateEntries=entries)
    except Exception:raise RuntimeError('Routing transition outcome uncertain. Reconcile intent and actual states before any retry or failback.') from None
    if response.get('ResponseMetadata',{}).get('HTTPStatusCode')!=200:raise ValueError('Missing successful transport receipt; reconcile actual states independently')
    write(out/'ACCEPTED.json',{'state':'ACCEPTED_NOT_APPLICATION_VERIFIED','bindingSha256':digest,'targetStates':desired})
    return {'state':'ACCEPTED_NOT_APPLICATION_VERIFIED','applicationVerified':False,'dnsVerified':False}

def main():
    parser=argparse.ArgumentParser();mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--capture-baseline');mode.add_argument('--switch',action='store_true');mode.add_argument('--status',action='store_true')
    parser.add_argument('--terraform-outputs',required=True);parser.add_argument('--active',choices=['primary','secondary'],required=True);parser.add_argument('--endpoint-region',default='us-west-2');parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--approve-target-ready',action='store_true');parser.add_argument('--baseline');parser.add_argument('--confirm-account');parser.add_argument('--confirm-target');parser.add_argument('--output');args=parser.parse_args()
    root=Path(__file__).resolve().parent;verifier=runpy.run_path(str(root/'VERIFY-FOUNDATION.py'));c=verifier['load'](root/'ARC-CONFIG.json');outputs=verifier['load'](args.terraform_outputs);verifier['validate'](c,outputs)
    print(json.dumps(run(c,outputs,args,verifier,boto3.Session(region_name='us-west-2')),sort_keys=True))

if __name__=='__main__':main()
`;
