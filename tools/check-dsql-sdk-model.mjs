/** Offline botocore request/response contract checks and actual client endpoint selection. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_TMP} from './work.mjs';
const baseline=spawnSync(process.execPath,['tools/check-dsql.mjs'],{encoding:'utf8',windowsHide:true});
if(baseline.error)throw baseline.error;
if(baseline.status!==0)throw new Error(baseline.stdout+baseline.stderr);
const fixture=join(baseline.stdout.trim().split(/\r?\n/).at(-1),'SDK-FIXTURE.json');
const work=mkdtempSync(join(WORK_TMP,'dsql-sdk-model-'));
writeFileSync(join(work,'test.py'),String.raw`import json,os,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.validate import validate_parameters
from botocore.stub import Stubber
def blocked(*args,**kwargs):
    raise AssertionError('Network forbidden')
socket.socket=blocked
socket.create_connection=blocked
socket.getaddrinfo=blocked
raw=Path(sys.argv[1]).read_text()
checked=0
for region in ['us-east-1','us-east-2','us-west-2']:
    fixture=json.loads(raw.replace('us-east-1',region))
    c,d=fixture['config'],fixture['data']
    d['key']['KeyId']=c['kms'].split(':key/')[1]
    os.environ['AWS_ENDPOINT_URL']='https://untrusted.invalid'
    session=boto3.Session(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
    cfg=Config(region_name=region,signature_version='v4',use_fips_endpoint=True,use_dualstack_endpoint=False,ignore_configured_endpoint_urls=True)
    assert cfg.use_dualstack_endpoint is False and cfg.ignore_configured_endpoint_urls is True
    clients={name:session.client(name,region_name=region,config=cfg) for name in ['sts','kms','iam','ec2','dsql']}
    for name,client in clients.items():
        assert (client.meta.region_name==region or (name=='iam' and client.meta.region_name=='aws-global')) and client.meta.config.signature_version=='v4',(name,client.meta.region_name,client.meta.config.signature_version)
        assert client.meta.config.use_fips_endpoint is True and client.meta.config.use_dualstack_endpoint is not True
        assert client.meta.endpoint_url.startswith('https://') and 'untrusted' not in client.meta.endpoint_url and 'fips' in client.meta.endpoint_url,(name,client.meta.endpoint_url)
    cluster=dict(d['cluster'],creationTime='2026-12-01T00:00:00Z')
    calls=[
      ('sts','get_caller_identity',{},dict(Account=d['account'],Arn=d['caller'],UserId='OFFLINE:fixture')),
      ('kms','describe_key',{'KeyId':c['kms']},{'KeyMetadata':d['key']}),
      ('iam','get_role',{'RoleName':c['roleName']},{'Role':{'Arn':d['role'],'Path':'/','RoleName':c['roleName'],'RoleId':'AROA'+'A'*17,'CreateDate':'2026-12-01T00:00:00Z'}}),
      ('ec2','describe_subnets',{'SubnetIds':c['subnets']},{'Subnets':d['subnets']}),
      ('ec2','describe_vpcs',{'VpcIds':['vpc-12345678']},{'Vpcs':[d['vpc']]}),
      ('ec2','describe_vpc_attribute',{'VpcId':'vpc-12345678','Attribute':'enableDnsSupport'},{'EnableDnsSupport':{'Value':True}}),
      ('ec2','describe_security_groups',{'GroupIds':c['clients']},{'SecurityGroups':d['clients']}),
      ('ec2','describe_vpc_endpoints',{'VpcEndpointIds':['vpce-12345678']},{'VpcEndpoints':[d['endpoint']]}),
      ('ec2','describe_security_groups',{'GroupIds':['sg-abcdef12']},{'SecurityGroups':[d['group']]}),
      ('ec2','describe_network_interfaces',{'NetworkInterfaceIds':['eni-12345678','eni-abcdef12']},{'NetworkInterfaces':d['nics']}),
      ('dsql','get_cluster',{'identifier':'a'*26},cluster),
      ('dsql','get_vpc_endpoint_service_name',{'identifier':'a'*26},{'serviceName':d['service']}),
      ('dsql','get_cluster_policy',{'identifier':'a'*26},{'policy':json.dumps(d['policy']),'policyVersion':'1'}),
    ]
    for name,method,request,response in calls:
        client=clients[name]
        operation=client.meta.service_model.operation_model(client.meta.method_to_api_mapping[method])
        validate_parameters(request,operation.input_shape)
        validate_parameters(response,operation.output_shape)
        with Stubber(client) as stub:
            stub.add_response(method,response,request)
            assert getattr(client,method)(**request)==response
            stub.assert_no_pending_responses()
        checked+=1
print(str(checked)+' modeled read-only contracts passed across all three DSQL regions; botocore '+botocore.__version__+'; real FIPS client endpoint selection, hostile configured URL ignored, dummy credentials and blocked sockets; no live calls or SQL')
`);
const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py'),fixture],{encoding:'utf8',windowsHide:true,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((check.stdout||'')+(check.stderr||''));
if(check.error)throw check.error;
if(check.status!==0)throw new Error('Inspect '+work);
console.log(work);
