/** Exported read-only preflight through real SDK Stubbers; no database/AWS operations. */
import{mkdtempSync,mkdirSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_DOCDB_SERVICE as blueprint}from'../src/cloud/aws-docdb-service.ts';
const work=mkdtempSync(join(WORK_TMP,'docdb-capacity-'));let index=0;
for(const version of ['4.0.0','5.0.0','8.0.0'])for(const storage of ['standard','iopt1'])for(const nodes of [1,2,3]){
 const region=['us-east-1','eu-west-1','us-gov-west-1'][index++%3],subnets=Array.from({length:Math.max(2,nodes)},(_,i)=>'subnet-'+(i+1).toString(16).padStart(17,'0')),r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'application-documents',version,storage,nodes,subnets:subnets.join(','),clients:'sg-0123456789abcdef0',audit:nodes===1?'ddl':nodes===2?'ddl,dml_write':'all'});if(r.findings.length)throw Error(JSON.stringify(r.findings));const dir=join(work,'case-'+index);mkdirSync(dir);for(const name of ['CHECK-CAPACITY.py','CAPACITY-CONFIG.json'])writeFileSync(join(dir,name),r.files[name]);
}
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
root=Path(__file__).resolve().parent;OriginalSession=boto3.Session;calls=0;cases=0;invalid=0;os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for directory in sorted(p for p in root.iterdir() if p.is_dir()):
    path=directory/'CAPACITY-CONFIG.json';raw=path.read_text();c=json.loads(raw);region=c['region'];family='docdb'+'.'.join(c['version'].split('.')[:2]);module=runpy.run_path(str(directory/'CHECK-CAPACITY.py'),run_name='sdk_test')
    def no_session(**kwargs):raise AssertionError('Invalid configuration created a session')
    boto3.Session=no_session;sys.argv=['CHECK-CAPACITY.py'];bad=[]
    for key in c:
        for value in [None,{},[],True]:
            changed=copy.deepcopy(c);changed[key]=value;bad.append(json.dumps(changed))
    changed=copy.deepcopy(c);changed['region']='us-west-2' if region!='us-west-2' else 'us-east-1';bad.extend([json.dumps(changed),raw.strip()[:-1]+',"storage":'+json.dumps(c['storage'])+'}',raw+' '*65537,'{"number":NaN}','{"number":1e309}'])
    for value in bad:
        path.write_text(value)
        try:module['main']()
        except (ValueError,KeyError,TypeError):pass
        else:raise AssertionError('Malformed configuration accepted')
        invalid+=1
    path.write_text(raw)
    for mode in ['valid','wrong-storage','missing-storage','wrong-tls']:
        cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=False,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3});session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy');clients={name:session.client(name,region_name=region,config=cfg) for name in ['docdb','ec2']};stubs={name:Stubber(client) for name,client in clients.items()}
        for client in clients.values():assert client.meta.endpoint_url.startswith('https://') and 'untrusted' not in client.meta.endpoint_url
        def add(service,method,response,params):
            global calls
            stubs[service].add_response(method,response,params);calls+=1
        add('docdb','describe_db_engine_versions',{'DBEngineVersions':[{'Engine':'docdb','EngineVersion':c['version'],'DBParameterGroupFamily':family,'SupportsLogExportsToCloudwatchLogs':True,'ExportableLogTypes':['audit','profiler']}]},{'Engine':'docdb','EngineVersion':c['version'],'MaxRecords':100})
        zones=[region+chr(97+i) for i in range(max(2,c['nodes']))];option={'Engine':'docdb','EngineVersion':c['version'],'DBInstanceClass':c['instance'],'Vpc':True,'StorageType':c['storage'],'AvailabilityZones':[{'Name':zone} for zone in zones]}
        if mode=='wrong-storage':option['StorageType']='iopt1' if c['storage']=='standard' else 'standard'
        if mode=='missing-storage':option.pop('StorageType')
        other=copy.deepcopy(option);other['StorageType']='iopt1' if c['storage']=='standard' else 'standard';other['AvailabilityZones']=[{'Name':region+'z'}]
        add('docdb','describe_orderable_db_instance_options',{'OrderableDBInstanceOptions':[other,option] if mode in ['valid','wrong-tls'] else [option]},{'Engine':'docdb','EngineVersion':c['version'],'DBInstanceClass':c['instance'],'Vpc':True,'MaxRecords':100})
        if mode in ['valid','wrong-tls']:
            add('ec2','describe_subnets',{'Subnets':[{'SubnetId':subnet,'AvailabilityZone':zones[i]} for i,subnet in enumerate(c['subnets'])]},{'SubnetIds':c['subnets']})
            parameters=[{'ParameterName':'tls','IsModifiable':True,'ApplyType':'static','AllowedValues':'enabled,disabled' if mode=='wrong-tls' else 'enabled,disabled,tls1.2+,tls1.3+','MinimumEngineVersion':'internal-patch-owner-review'},{'ParameterName':'audit_logs','IsModifiable':True,'ApplyType':'dynamic','AllowedValues':'disabled,ddl,dml_write,all'}]
            add('docdb','describe_engine_default_cluster_parameters',{'EngineDefaults':{'DBParameterGroupFamily':family,'Parameters':parameters}},{'DBParameterGroupFamily':family,'MaxRecords':100})
        for stub in stubs.values():stub.activate()
        def client(name,**kwargs):
            assert kwargs['region_name']==region and kwargs['config'].signature_version=='v4' and kwargs['config'].use_fips_endpoint is False and kwargs['config'].ignore_configured_endpoint_urls and kwargs['config'].retries['total_max_attempts']==3
            return clients[name]
        session.client=client
        def factory(**kwargs):
            assert kwargs=={'region_name':region}
            return session
        boto3.Session=factory;output=io.StringIO();failure=None
        with contextlib.redirect_stdout(output):
            try:module['main']()
            except ValueError as error:failure=error
        assert bool(failure)==(mode!='valid'),(mode,failure)
        if mode=='valid':assert json.loads(output.getvalue())['capacityMetadataVerified'] is True
        for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
        cases+=1
print(str(cases)+' exported offering/parameter cases/'+str(calls)+' real botocore'+botocore.__version__+' Stubber reads and '+str(invalid)+' invalid pre-session configurations passed. Three modeled regions/engine4-5-8/both storage/1-3nodes; synthetic availability is not live regional offering proof. Dummy credentials/sockets-DNS blocked, no database or secret access.')
`);
const r=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:120000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((r.stdout||'')+(r.stderr||''));if(r.error)throw r.error;if(r.status!==0)throw Error('Inspect '+work);console.log(work);
