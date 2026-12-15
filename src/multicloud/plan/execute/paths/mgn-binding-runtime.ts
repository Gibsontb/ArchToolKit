/** Standard-library optional recorded-binding guard; it performs read-only CLI calls. */
export const MGN_BINDING_RUNTIME=String.raw`"""Verify one recorded MGN binding before the execution kit selects its source.
No mutation API, credential output, hostname discovery or tag fallback.
"""
import argparse,hashlib,json,math,os,re,subprocess,sys
from pathlib import Path

def require(ok):
    if not ok:raise ValueError('Recorded MGN binding verification failed')
def unique(pairs):
    result={}
    for key,value in pairs:
        require(key not in result);result[key]=value
    return result
def reject_constant(value):raise ValueError('Nonfinite JSON constant')
def finite(value,depth=0):
    require(depth<=64)
    if type(value) is float:require(math.isfinite(value))
    elif type(value) is dict:
        for child in value.values():finite(child,depth+1)
    elif type(value) is list:
        for child in value:finite(child,depth+1)
def parse(raw):
    value=json.loads(raw,object_pairs_hook=unique,parse_constant=reject_constant);finite(value);return value
def read_file(path,limit):
    path=Path(path);require(path.is_file() and not path.is_symlink())
    with path.open('rb') as stream:raw=stream.read(limit+1)
    require(len(raw)<=limit);return parse(raw.decode('utf-8'))
def text(value,maximum=512):return type(value) is str and 0<len(value)<=maximum and value==value.strip() and not any(ord(ch)<32 or 127<=ord(ch)<=159 for ch in value)
def bios(value):
    compact=value.replace('-','').lower() if type(value) is str else ''
    require(re.fullmatch(r'[0-9a-f]{32}',compact) and compact not in ('0'*32,'f'*32));return compact

def partition(region):
    require(region in ('us-east-1','us-west-2','us-gov-east-1','us-gov-west-1'))
    return 'aws-us-gov' if region.startswith('us-gov-') else 'aws'

def control_endpoint(service,region):
    require(service in ('mgn','ec2','sts'));gov=partition(region)=='aws-us-gov'
    return 'https://'+('mgn-fips' if gov and service=='mgn' else service)+'.'+region+'.amazonaws.com'
def validate(binding,manifest,plan_id,item_id,region,complete):
    require(text(plan_id) and text(item_id));owner_partition=partition(region)
    require(type(binding) is dict and binding.get('kind')=='archtoolkit.mgn-source-bindings' and type(binding.get('version')) is int and binding['version']==1 and binding.get('planId')==plan_id)
    require(binding.get('liveIdentityVerified') is False and binding.get('readyForPilot') is False)
    require(type(manifest) is dict and manifest.get('kind')=='archtoolkit.migration-manifest' and type(manifest.get('v')) is int and manifest['v']==1 and manifest.get('planId')==plan_id)
    account=binding.get('account');wave=binding.get('wave');require(type(account) is str and re.fullmatch(r'[0-9]{12}',account) and binding.get('region')==region and type(wave) is int and wave>0)
    if owner_partition=='aws-us-gov':
        boundary=binding.get('awsMigrationBoundary');require(type(boundary) is dict and boundary==manifest.get('awsMigrationBoundary') and boundary.get('partition')==owner_partition and boundary.get('account')==account and boundary.get('region')==region and boundary.get('workflow')=='MGN_VM' and boundary.get('classification') in ('UNCLASSIFIED','CUI') and type(boundary.get('review')) is dict and re.fullmatch(r'sha256:[a-f0-9]{64}',str(boundary['review'].get('snapshot',''))))
    rows=binding.get('bindings');items=manifest.get('items');originals=binding.get('originals');require(type(rows) is list and 1<=len(rows)<=200 and type(items) is list and len(items)<=100000 and type(originals) is list and len(originals)==len(rows))
    require(all(type(item) is dict and text(item.get('id')) for item in items) and len({i['id'] for i in items})==len(items))
    selected=[i for i in items if i['id']==item_id];require(len(selected)==1);item=selected[0]
    require(item.get('kind')=='workload' and item.get('path')=='aws-mgn' and item.get('wave')==wave and type(item.get('target')) is dict and item['target'].get('platform')=='aws' and item['target'].get('region')==region and type(item.get('source')) is dict)
    uid=item['source'].get('sourceUid');require(text(uid) and item['source'].get('platform')=='vsphere')
    require(sum(i.get('kind')=='workload' and type(i.get('source')) is dict and i['source'].get('sourceUid')==uid for i in items)==1)
    keys=('itemId','sourceUid','name','vcenter','wave','biosUuid','userProvidedID','sourceServerID','sourceArn','ec2LaunchTemplateID','account','region','configSha256')
    ids=set();uids=set();bi=set();users=set();arns=set();by_id={i['id']:i for i in items}
    for row in rows:
        require(type(row) is dict and set(row)==set(keys) and text(row['itemId']) and text(row['sourceUid']) and row['account']==account and row['region']==region and type(row['wave']) is int and row['wave']==wave)
        require(type(row['sourceServerID']) is str and re.fullmatch(r's-[a-zA-Z0-9]{17}',row['sourceServerID']) and row['sourceArn']=='arn:'+owner_partition+':mgn:'+region+':'+account+':source-server/'+row['sourceServerID'])
        require(type(row['userProvidedID']) is str and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,119}',row['userProvidedID']) and type(row['ec2LaunchTemplateID']) is str and re.fullmatch(r'lt-[0-9a-f]{17}',row['ec2LaunchTemplateID']) and type(row['configSha256']) is str and re.fullmatch(r'[0-9a-f]{64}',row['configSha256']))
        identity=bios(row['biosUuid']);require(row['itemId'] not in ids and row['sourceUid'] not in uids and identity not in bi and row['userProvidedID'] not in users and row['sourceArn'] not in arns)
        ids.add(row['itemId']);uids.add(row['sourceUid']);bi.add(identity);users.add(row['userProvidedID']);arns.add(row['sourceArn'])
        current=by_id.get(row['itemId']);require(current is not None and current.get('kind')=='workload' and current.get('path')=='aws-mgn' and current.get('wave')==wave and type(current.get('source')) is dict and current['source'].get('sourceUid')==row['sourceUid'] and type(current.get('target')) is dict and current['target'].get('platform')=='aws' and current['target'].get('region')==region)
        require(current['source'].get('platform')=='vsphere' and sum(i.get('kind')=='workload' and type(i.get('source')) is dict and i['source'].get('sourceUid')==row['sourceUid'] for i in items)==1)
    matches=[r for r in rows if r['itemId']==item_id];require(len(matches)==1);record=matches[0];require(record['sourceUid']==uid)
    if complete:
        expected={i['id'] for i in items if i.get('kind')=='workload' and i.get('path')=='aws-mgn' and i.get('wave')==wave}
        require(binding.get('waveCoverageComplete') is True and binding.get('pending')==[] and ids==expected)
    originals_by_sha={}
    for pair in originals:
        require(type(pair) is dict and set(pair)=={'config','handoff'} and type(pair['config']) is str and len(pair['config'].encode('utf-8'))<=65536 and type(pair['handoff']) is str and len(pair['handoff'].encode('utf-8'))<=16384)
        sha=hashlib.sha256(pair['config'].encode('utf-8')).hexdigest();require(sha not in originals_by_sha);originals_by_sha[sha]=pair
    require(set(originals_by_sha)=={r['configSha256'] for r in rows})
    for row in rows:
        pair=originals_by_sha[row['configSha256']];c=parse(pair['config']);h=parse(pair['handoff']);require(type(c) is dict and type(h) is dict)
        require(type(c.get('version')) is int and c['version']==1 and c.get('approved') is True and c.get('diskScope')=='NONE_CONFIRMED' and c.get('account')==account and c.get('region')==region and bios(c.get('biosUuid'))==bios(row['biosUuid']) and c.get('userId')==row['userProvidedID'] and c.get('os') in ('WINDOWS','LINUX') and text(c.get('hostname'),63))
        require(h.get('stage')=='handoff' and h.get('readOnly') is True and h.get('readyForPilot') is False and h.get('nextBuilder')=='aws_service_mgn_pilot' and h.get('configSha256')==row['configSha256'] and h.get('account')==account and h.get('region')==region and h.get('sourceArn')==row['sourceArn'] and h.get('sourceServerID')==row['sourceServerID'] and bios(h.get('biosUuid'))==bios(row['biosUuid']) and h.get('userProvidedID')==row['userProvidedID'] and h.get('ec2LaunchTemplateID')==row['ec2LaunchTemplateID'])
    config=parse(originals_by_sha[record['configSha256']]['config']);return record,config

def aws_read(service,operation,region,extra):
    require((service,operation) in (('sts','get-caller-identity'),('mgn','describe-source-servers'),('mgn','get-launch-configuration')))
    argv=['aws',service,operation,'--region',region,'--endpoint-url',control_endpoint(service,region),'--output','json','--no-cli-pager','--no-cli-auto-prompt',*extra]
    env=dict(os.environ);env.update({'AWS_MAX_ATTEMPTS':'1','AWS_IGNORE_CONFIGURED_ENDPOINT_URLS':'true','AWS_USE_FIPS_ENDPOINT':'true' if partition(region)=='aws-us-gov' else 'false','AWS_USE_DUALSTACK_ENDPOINT':'false','AWS_PAGER':'','AWS_CLI_AUTO_PROMPT':'off'})
    result=subprocess.run(argv,check=True,capture_output=True,text=True,encoding='utf-8',timeout=30,env=env)
    require(type(result.stdout) is str and len(result.stdout.encode('utf-8'))<=1048576);return parse(result.stdout)

def inspect(binding,manifest,plan_id,item_id,region,complete=False,read=aws_read):
    row,config=validate(binding,manifest,plan_id,item_id,region,complete)
    caller=read('sts','get-caller-identity',region,[]);require(type(caller) is dict and caller.get('Account')==row['account'] and type(caller.get('Arn')) is str)
    owner=caller['Arn'].split(':');require(len(owner)>=6 and owner[0]=='arn' and owner[1]==partition(region) and owner[2] in ('iam','sts') and owner[3]=='' and owner[4]==row['account'] and bool(owner[5]))
    result=read('mgn','describe-source-servers',region,['--filters',json.dumps({'sourceServerIDs':[row['sourceServerID']],'isArchived':False},separators=(',',':'))])
    require(type(result) is dict and not result.get('nextToken') and type(result.get('items')) is list and len(result['items'])==1);source=result['items'][0]
    require(type(source) is dict and source.get('sourceServerID')==row['sourceServerID'] and source.get('arn')==row['sourceArn'] and source.get('replicationType')=='AGENT_BASED' and source.get('isArchived') is False and source.get('userProvidedID')==row['userProvidedID'])
    props=source.get('sourceProperties');require(type(props) is dict);hints=props.get('identificationHints');require(type(hints) is dict and not hints.get('awsInstanceID') and bios(hints.get('vmWareUuid'))==bios(row['biosUuid']) and type(hints.get('hostname')) is str and hints['hostname'].lower()==config['hostname'].lower())
    os_name=props.get('os',{}).get('fullString','');require(type(os_name) is str and (('windows' in os_name.lower()) if config['os']=='WINDOWS' else bool(os_name) and 'windows' not in os_name.lower()))
    launch=read('mgn','get-launch-configuration',region,['--source-server-id',row['sourceServerID']]);require(type(launch) is dict and launch.get('sourceServerID')==row['sourceServerID'] and launch.get('ec2LaunchTemplateID')==row['ec2LaunchTemplateID'])
    return source

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--binding',required=True);parser.add_argument('--manifest',required=True);parser.add_argument('--plan',required=True);parser.add_argument('--item',required=True);parser.add_argument('--region',required=True);parser.add_argument('--require-complete-wave',action='store_true');args=parser.parse_args()
    try:
        result=inspect(read_file(args.binding,16777216),read_file(args.manifest,134217728),args.plan,args.item,args.region,args.require_complete_wave)
        print(json.dumps(result,separators=(',',':'),allow_nan=False));return 0
    except Exception:
        print('Recorded MGN binding verification failed; no source selected. Review the exact current plan/wave/source UID, complete wave coverage and current AWS identity/template metadata.',file=sys.stderr);return 3
if __name__=='__main__':raise SystemExit(main())
`;
