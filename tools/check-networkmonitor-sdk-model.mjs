/** Execute exported private-probe inspector with real SDK Stubbers and blocked sockets. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
const baseline=spawnSync(process.execPath,['tools/check-networkmonitor.mjs'],{encoding:'utf8',windowsHide:true});
if(baseline.error)throw baseline.error;if(baseline.status!==0)throw Error(baseline.stdout+baseline.stderr);
const directory=baseline.stdout.trim().split(/\r?\n/).at(-1),work=mkdtempSync(join(WORK_TMP,'networkmonitor-sdk-model-'));
writeFileSync(join(work,'test.py'),String.raw`import contextlib,copy,io,json,os,runpy,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
def blocked(*args,**kwargs): raise AssertionError('Network forbidden')
socket.socket=blocked;socket.getaddrinfo=blocked;socket.create_connection=blocked
root=Path(sys.argv[1]);raw=(root/'SDK-FIXTURE.json').read_text();module=runpy.run_path(str(root/'INSPECT.py'),run_name='sdk_test')
OriginalSession=boto3.Session;cases=0;calls=0
os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
for region in ['us-east-1','us-east-2','us-west-1','us-west-2']:
 for protocol in ['TCP','ICMP']:
  for packet in [56,8500]:
   for main_route in [False,True]:
    for postcheck in [False,True]:
      fixture=json.loads(raw.replace('us-east-1',region));c,d=fixture['config'],fixture['data']
      c.update(protocol=protocol,packet=packet,aggregation=30 if packet==56 else 60,port=(1 if packet==56 else 65535) if protocol=='TCP' else None,name='A' if packet==56 else '_'+'n'*199,destination='10.200.0.10' if packet==56 else '172.20.0.10')
      (root/'NETWORK-CONFIG.json').write_text(json.dumps(c))
      cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True,retries={'mode':'standard','total_max_attempts':3})
      session=OriginalSession(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
      clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','ec2','networkmonitor']}
      for name,client in clients.items():
        assert client.meta.region_name==region and client.meta.config.signature_version=='v4' and client.meta.config.use_fips_endpoint is True
        assert 'fips' in client.meta.endpoint_url and 'untrusted' not in client.meta.endpoint_url and client.meta.endpoint_url.startswith('https://')
      class PreparedSession:
        def client(self,name,**kwargs):
            provided=kwargs['config'];assert kwargs['region_name']==region and provided.region_name==region and provided.signature_version=='v4' and provided.use_fips_endpoint is True
            assert provided.use_dualstack_endpoint is False and provided.ignore_configured_endpoint_urls is True and provided.retries['total_max_attempts']==3
            return clients[name]
      def prepared(**kwargs):
        assert kwargs=={'region_name':region};return PreparedSession()
      boto3.Session=prepared
      try:
       with contextlib.ExitStack() as stack:
        stubs={name:stack.enter_context(Stubber(client)) for name,client in clients.items()}
        def response(service,method,result,request):
            global calls
            stubs[service].add_response(method,result,request);calls+=1
        response('sts','get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::'+c['account']+':assumed-role/Approved/fixture','UserId':'OFFLINE:fixture'},{})
        response('ec2','describe_subnets',{'Subnets':[d['subnet']]},{'SubnetIds':[c['subnet']]})
        vpc=d['vpc']['VpcId'];response('ec2','describe_vpcs',{'Vpcs':[d['vpc']]},{'VpcIds':[vpc]})
        selected={'Filters':[{'Name':'association.subnet-id','Values':[c['subnet']]}]}
        if main_route:
            response('ec2','describe_route_tables',{'RouteTables':[]},selected)
            selected={'Filters':[{'Name':'vpc-id','Values':[vpc]},{'Name':'association.main','Values':['true']}]}
        route=d['route'];route['Routes'][0]['DestinationCidrBlock']='10.200.0.0/16' if packet==56 else '172.20.0.0/16'
        response('ec2','describe_route_tables',{'RouteTables':[route]},selected)
        request={'monitorName':c['name']};identifier=d['probe']['probeId']
        if not postcheck:
            stubs['networkmonitor'].add_client_error('get_monitor',service_error_code='ResourceNotFoundException',service_message='synthetic absence',http_status_code=404,expected_params=request);calls+=1
        else:
            probe=d['probe'];probe.update(protocol=protocol,packetSize=packet,destination=c['destination'],createdAt='2026-12-01T00:00:00Z',modifiedAt='2026-12-01T00:00:00Z')
            if protocol=='TCP': probe['destinationPort']=c['port']
            else: probe.pop('destinationPort',None)
            monitor=d['monitor'];monitor.update(monitorName=c['name'],monitorArn='arn:aws:networkmonitor:'+region+':'+c['account']+':monitor/'+c['name'],aggregationPeriod=c['aggregation'],probes=[probe],createdAt='2026-12-01T00:00:00Z',modifiedAt='2026-12-01T00:00:00Z')
            response('networkmonitor','get_monitor',monitor,request)
            response('networkmonitor','get_probe',probe,{**request,'probeId':identifier})
        sys.argv=['INSPECT.py']+(['--probe',identifier] if postcheck else [])
        with contextlib.redirect_stdout(io.StringIO()) as output: module['main']()
        report=json.loads(output.getvalue())
        assert report.get('probeMetadataVerified') and report['connectivityProven'] is False if postcheck else report.get('preflightMetadataVerified') and report['connectivityProven'] is False
        for stub in stubs.values(): stub.assert_no_pending_responses()
        cases+=1
      finally: boto3.Session=OriginalSession
print(str(cases)+' exported inspector cases/'+str(calls)+' real botocore '+botocore.__version__+' Stubber reads passed across four regions/three services, TCP-ICMP/56-8500bytes/30-60s and selected-main routes; FIPS endpoints/hostile URL ignored/dummy credentials/sockets-DNS blocked; no active packets or AWS operations.')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py'),directory],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
