/** Metadata-only processor report. No database connections, secret reads or modifications. */
export const sqlServerCpuReportProgram=String.raw`import argparse,datetime,json,re
from pathlib import Path
import boto3
from botocore.config import Config

REGIONS=('us-east-1','us-east-2','us-west-1','us-west-2')
def clients(region,session=None):
    session=session or boto3.Session(region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False,retries={'total_max_attempts':1,'mode':'standard'})
    return {name:session.client(name,config=cfg,endpoint_url='https://'+name+'.'+region+'.amazonaws.com') for name in ('sts','rds')}
def encoded(value):return json.dumps(value,sort_keys=True,separators=(',',':'),allow_nan=False).encode('utf-8')
def load_config(raw):
    if len(raw)>65536:raise ValueError('Oversized configuration')
    def pairs(items):
        result={}
        for key,value in items:
            if key in result:raise ValueError('Duplicate configuration key')
            result[key]=value
        return result
    return json.loads(raw.decode('utf-8'),object_pairs_hook=pairs,parse_constant=lambda _:(_ for _ in ()).throw(ValueError('Nonfinite configuration')))
def snapshot(c,value,account):
    arn='arn:aws:rds:'+c['region']+':'+account+':db:'+c['name']
    if value.get('DBInstanceArn')!=arn or value.get('DBInstanceIdentifier')!=c['name'] or value.get('Engine')!=c['engine'] or value.get('LicenseModel')!='license-included':raise ValueError('Exact owned license-included SQL Server instance required')
    created=value.get('InstanceCreateTime');resource=value.get('DbiResourceId');version=value.get('EngineVersion');instance=value.get('DBInstanceClass');storage=value.get('StorageType')
    if not isinstance(created,datetime.datetime) or created.tzinfo is None or not isinstance(resource,str) or not resource.startswith('db-') or not isinstance(version,str) or not version or not isinstance(instance,str) or not re.fullmatch(r'db\.[a-z0-9-]+\.[a-z0-9]+',instance) or storage not in ('gp2','gp3','io1','io2','standard'):raise ValueError('Missing stable DB identity or offering metadata')
    if not value.get('DBSubnetGroup',{}).get('VpcId'):raise ValueError('This report requires an existing VPC DB instance')
    features={}
    for item in value.get('ProcessorFeatures',[]):
        name=item.get('Name');setting=item.get('Value')
        if name not in ('coreCount','threadsPerCore') or not isinstance(setting,str) or len(setting)>128 or name in features:raise ValueError('Unknown/duplicate configured processor feature')
        features[name]=setting
    return {'arn':arn,'resourceId':resource,'created':created.isoformat(),'engine':c['engine'],'version':version,'class':instance,'license':'license-included','storageType':storage,'status':value.get('DBInstanceStatus'),'multiAz':value.get('MultiAZ'),'processorFeatures':features,'pendingModificationKeys':sorted(value.get('PendingModifiedValues',{}))}
def collect(c,account,approved,session=None,now=None):
    if not approved or c.get('region') not in REGIONS or not re.fullmatch(r'[0-9]{12}',account) or not re.fullmatch(r'[a-z][a-z0-9-]{0,62}',c.get('name','')) or c.get('engine') not in ('sqlserver-ex','sqlserver-web','sqlserver-se','sqlserver-ee'):raise ValueError('Approve selected metadata retention and use an exact qualified commercial owner/DB configuration')
    api=clients(c['region'],session)
    def read(name,**kwargs):
        try:return getattr(api['rds'],name)(**kwargs)
        except Exception:raise RuntimeError('RDS metadata read failed; no CPU, cost or availability conclusion can be made') from None
    try:identity=api['sts'].get_caller_identity()
    except Exception:raise RuntimeError('Caller identity read failed') from None
    if identity.get('Account')!=account or not identity.get('Arn','').startswith('arn:aws:'):raise ValueError('Wrong caller owner/partition')
    def database():
        response=read('describe_db_instances',DBInstanceIdentifier=c['name']);items=response.get('DBInstances',[])
        if response.get('Marker') or len(items)!=1:raise ValueError('Ambiguous DB instance response')
        return snapshot(c,items[0],account)
    before=database();params={'Engine':before['engine'],'EngineVersion':before['version'],'DBInstanceClass':before['class'],'LicenseModel':before['license'],'Vpc':True,'MaxRecords':100};marker=None;seen=set();profiles={};records=0
    while True:
        page=read('describe_orderable_db_instance_options',**params,**({'Marker':marker} if marker else {}))
        if 'OrderableDBInstanceOptions' not in page:raise ValueError('Missing regional offering metadata')
        for row in page['OrderableDBInstanceOptions']:
            records+=1
            if records>5000:raise ValueError('Bounded offering report limit reached')
            for field,expected in [('Engine',before['engine']),('EngineVersion',before['version']),('DBInstanceClass',before['class']),('LicenseModel',before['license']),('Vpc',True)]:
                if row.get(field)!=expected:raise ValueError('Unexpected regional offering outside exact DB filters')
            if row.get('StorageType')!=before['storageType'] or before['multiAz'] is True and row.get('MultiAZCapable') is not True:continue
            features={}
            for feature in row.get('AvailableProcessorFeatures',[]):
                name=feature.get('Name');default=feature.get('DefaultValue');allowed=feature.get('AllowedValues')
                if name not in ('coreCount','threadsPerCore') or name in features or default is not None and (not isinstance(default,str) or len(default)>128) or allowed is not None and (not isinstance(allowed,str) or len(allowed)>4096):raise ValueError('Unknown/duplicate/oversized processor capability')
                features[name]={'defaultValue':default,'allowedValues':allowed}
            selected={'storageType':row['StorageType'],'multiAzCapable':row.get('MultiAZCapable'),'features':features};profiles[encoded(selected)]=selected
        marker=page.get('Marker')
        if not marker:break
        if not isinstance(marker,str) or marker in seen or len(seen)>=1000:raise ValueError('Invalid/repeated/excessive offering pagination')
        seen.add(marker)
    after=database()
    if before!=after:raise ValueError('DB metadata changed during capability read; rerun observation')
    def positive(value):
        return int(value) if isinstance(value,str) and re.fullmatch(r'[1-9][0-9]{0,5}',value) else None
    effective={};sources={}
    for feature in ('coreCount','threadsPerCore'):
        if feature in before['processorFeatures']:
            effective[feature]=positive(before['processorFeatures'][feature]);sources[feature]='configured' if effective[feature] is not None else 'unknown-configured-format'
        else:
            defaults=[profile['features'].get(feature,{}).get('defaultValue') for profile in profiles.values()]
            parsed=[positive(value) for value in defaults];effective[feature]=parsed[0] if parsed and all(value is not None and value==parsed[0] for value in parsed) else None;sources[feature]='consistent-regional-default' if effective[feature] is not None else 'unknown-or-inconsistent-default'
    now=now or datetime.datetime.now(datetime.timezone.utc)
    if now.tzinfo is None:raise ValueError('Observation time must be timezone-aware')
    active=effective['coreCount']*effective['threadsPerCore'] if all(value is not None for value in effective.values()) else None
    return {'scope':'RDS_SQLSERVER_PROCESSOR_METADATA_ONLY','observedAt':now.isoformat(),'region':c['region'],'db':before,'offeringProfiles':sorted(profiles.values(),key=lambda p:encoded(p)),'matchingProfileCount':len(profiles),'effectiveFeaturesFromMetadata':effective,'featureValueSources':sources,'derivedActiveVcpus':active,'calculation':'coreCount × threadsPerCore only when both values are explicit configured values or consistent numeric RDS defaults; never inferred from EC2 class size','expectedVersionMatches':not c.get('version') or c['version']==before['version'],'expectedClassMatches':c.get('instance') in (None,'','auto') or c['instance']==before['class'],'processorChangesApplied':False,'cpuConfigurationValidityProven':False,'licensingEntitlementProven':False,'savingsGuaranteed':False,'applicationVerified':False,'atomicSnapshotGuaranteed':False}
def write_report(output,report):
    directory=Path(output);directory.mkdir(parents=False,exist_ok=False)
    with (directory/'PROCESSORS.json').open('xb') as target:target.write(encoded(report)+b'\n')
    literal=json.dumps(report,sort_keys=True,indent=2).replace(chr(96),'\\u0060');fence=chr(96)*3
    text='# RDS SQL Server processor metadata\n\nCurrent configured values and regional offering metadata only. Missing or inconsistent defaults remain unknown. The vCPU product is not a physical host count or license quote. Verify edition minimums, actual purchasing terms, performance and the approved change process separately. No processor configuration or other resource was changed, and reads are not atomic. AllowedValues is retained exactly as vendor metadata, not interpreted as commands.\n\n'+fence+'json\n'+literal+'\n'+fence+'\n'
    with (directory/'PROCESSORS.md').open('x',encoding='utf-8') as target:target.write(text)
def main():
    parser=argparse.ArgumentParser();parser.add_argument('--account',required=True);parser.add_argument('--approve-metadata-retention',action='store_true');parser.add_argument('--output',required=True);args=parser.parse_args()
    if not args.approve_metadata_retention:raise ValueError('Approve selected metadata retention before any request')
    if Path(args.output).exists():raise FileExistsError('Use a fresh report directory')
    raw=(Path(__file__).resolve().parent/'SQLSERVER-CPU-CONFIG.json').read_bytes()
    c=load_config(raw);report=collect(c,args.account,args.approve_metadata_retention);write_report(args.output,report);print('Processor metadata report written. No configuration, license, cost or application acceptance has been established.')
if __name__=='__main__':main()
`;
