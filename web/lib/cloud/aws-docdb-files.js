/** Read-only offering/parameter preflight. No database connection or mutation. */
export function docdbCapacity(expected                                                                                                                    ){
return 'EXPECTED = '+JSON.stringify(expected)+'\n'+String.raw`import argparse,json,math,re,sys
from pathlib import Path
import boto3
from botocore.config import Config

def require(ok,message):
    if not ok:raise ValueError(message)

def configuration():
    def unique(pairs):
        result={}
        for key,value in pairs:
            if key in result:raise ValueError('Duplicate configuration key')
            result[key]=value
        return result
    def invalid(value):raise ValueError('Nonfinite JSON')
    def finite(value):
        result=float(value)
        if not math.isfinite(result):raise ValueError('Nonfinite JSON')
        return result
    with Path(__file__).with_name('CAPACITY-CONFIG.json').open('rb') as source:raw=source.read(65537)
    require(len(raw)<=65536,'Configuration exceeds64KiB')
    c=json.loads(raw.decode('utf-8'),object_pairs_hook=unique,parse_constant=invalid,parse_float=finite)
    require(isinstance(c,dict) and set(c)==set(EXPECTED),'Unexpected configuration fields')
    require(all(isinstance(c[key],str) for key in ['region','version','instance','storage','audit','tls']) and type(c['nodes']) is int,'Invalid field types')
    require(isinstance(c['subnets'],list) and all(isinstance(value,str) for value in c['subnets']),'Invalid subnet list')
    require(c==EXPECTED,'Regenerate the complete package after changing engine, storage, network or parameter selections')
    return c

def pages(method,extract=lambda response:response,**request):
    marker=None;seen=set()
    for page in range(100):
        response=extract(method(**request,MaxRecords=100,**({'Marker':marker} if marker else {})))
        require(isinstance(response,dict),'Malformed metadata page');yield response
        marker=response.get('Marker')
        if marker is None or marker=='':return
        require(isinstance(marker,str) and len(marker)<=2048 and marker not in seen,'Invalid/repeated pagination marker');seen.add(marker)
    raise ValueError('Metadata pagination exceeded100pages')

def main():
    argparse.ArgumentParser(description='Read-only selected DocumentDB offering/parameter metadata; never creates or connects to a database').parse_args()
    c=configuration()
    session=boto3.Session(region_name=c['region'])
    cfg=Config(region_name=c['region'],signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
    client=session.client('docdb',region_name=c['region'],config=cfg)
    versions=[item for response in pages(client.describe_db_engine_versions,Engine='docdb',EngineVersion=c['version']) for item in response.get('DBEngineVersions',[])]
    require(len(versions)==1 and versions[0].get('Engine')=='docdb' and versions[0].get('EngineVersion')==c['version'],'Exact engine version is not uniquely available')
    engine=versions[0];family=engine.get('DBParameterGroupFamily')
    require(family=='docdb'+'.'.join(c['version'].split('.')[:2]),'Unexpected parameter family')
    require(engine.get('SupportsLogExportsToCloudwatchLogs') is True and 'audit' in engine.get('ExportableLogTypes',[]),'Audit export support not established')
    options=[item for response in pages(client.describe_orderable_db_instance_options,Engine='docdb',EngineVersion=c['version'],DBInstanceClass=c['instance'],Vpc=True) for item in response.get('OrderableDBInstanceOptions',[])]
    selected=[item for item in options if item.get('Engine')=='docdb' and item.get('EngineVersion')==c['version'] and item.get('DBInstanceClass')==c['instance'] and item.get('Vpc') is True and item.get('StorageType')==c['storage']]
    require(selected,'Selected storage type/class/engine offering not explicitly established; missing StorageType is not inferred')
    available={zone.get('Name') for item in selected for zone in item.get('AvailabilityZones',[]) if isinstance(zone,dict)}
    ec2=session.client('ec2',region_name=c['region'],config=cfg)
    subnets=ec2.describe_subnets(SubnetIds=c['subnets']).get('Subnets',[])
    require(len(subnets)==len(c['subnets']) and {item.get('SubnetId') for item in subnets}==set(c['subnets']),'Exact subnet metadata mismatch')
    zones={item.get('AvailabilityZone') for item in subnets}
    require(len(zones)>=max(2,c['nodes']) and zones<=available,'Selected storage offering does not cover required distinct subnet AZs')
    require(all(isinstance(zone,str) and re.fullmatch(re.escape(c['region'])+r'[a-z]',zone) for zone in zones),'Unsupported source zone')
    params={}
    for response in pages(client.describe_engine_default_cluster_parameters,extract=lambda response:response.get('EngineDefaults'),DBParameterGroupFamily=family):
        require(response.get('DBParameterGroupFamily')==family,'Wrong default parameter family')
        for item in response.get('Parameters',[]):
            key=item.get('ParameterName')
            require(isinstance(key,str) and key not in params,'Duplicate/invalid parameter metadata');params[key]=item
    for key,value,apply_type in [('tls',c['tls'],'static'),('audit_logs',c['audit'],'dynamic')]:
        item=params.get(key,{})
        require(item.get('IsModifiable') is True and item.get('ApplyType')==apply_type and isinstance(item.get('AllowedValues'),str),'Parameter support not established')
        allowed={value.strip() for value in item['AllowedValues'].split(',')}
        require(all(part in allowed for part in value.split(',')),'Selected TLS/audit value not explicitly allowed')
    print(json.dumps({'capacityMetadataVerified':True,'region':c['region'],'engineVersion':c['version'],'parameterFamily':family,'storageType':c['storage'],'instanceClass':c['instance'],'selectedAZs':sorted(zones),'tlsMinimumEngineVersion':params['tls'].get('MinimumEngineVersion'),'runtimeTLSProven':False,'privateRoutingProven':False,'accountKeyAccessProven':False,'ownerPatchAndApplicationTestsRequired':True},sort_keys=True))

if __name__=='__main__':
    try:main()
    except Exception:
        print('DocumentDB offering preflight failed. Review exact approved region/engine/class/storage/AZ/parameter metadata and read permissions. No database or data operation was performed.',file=sys.stderr)
        sys.exit(1)
`;
}
