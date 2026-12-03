/** Offline serialization of exported Spark requests; no SDK operation is invoked. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {WORK_TMP} from './work.mjs';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_EMR_SERVERLESS_SERVICE as blueprint,emrServerlessReleases} from '../src/cloud/aws-emr-serverless-service.ts';
import {emrServerlessZones} from '../src/cloud/aws-emr-serverless-regions.ts';
const work=mkdtempSync(join(WORK_TMP,'emr-sdk-model-')),fixtures=[];
for(const region of Object.keys(emrServerlessZones))for(const cpu of [8,16,32,64,128]){
 const partition=region.startsWith('cn-')?'aws-cn':region.startsWith('us-gov-')?'aws-us-gov':'aws';
 const r=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'spark-model',release:'emr-spark-8.2.0',cpu,role:'arn:'+partition+':iam::123456789012:role/EmrExecution',script:'s3://application-artifacts/scripts/example.py'});
 assert.deepEqual(r.findings,[]);fixtures.push({region,job:JSON.parse(r.files['JOB-TEMPLATE.json'])});
}
for(const release of emrServerlessReleases){
 const r=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',name:'spark-model',release,role:'arn:aws:iam::123456789012:role/EmrExecution',script:'s3://application-artifacts/scripts/example.py'});
 assert.deepEqual(r.findings,[]);fixtures.push({region:'us-east-1',job:JSON.parse(r.files['JOB-TEMPLATE.json'])});
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import json,os,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
clients={};count=0
for fixture in json.loads(Path(__file__).with_name('fixtures.json').read_text()):
    region=fixture['region']
    if region not in clients:
        session=boto3.Session(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
        clients[region]=session.client('emr-serverless',region_name=region,config=Config(ignore_configured_endpoint_urls=True))
    client=clients[region];request=dict(fixture['job'],applicationId='app123',clientToken='00000000-0000-4000-8000-000000000001')
    serialized=client._serializer.serialize_to_request(request,client.meta.service_model.operation_model('StartJobRun'))
    body=json.loads(serialized['body'])
    for key,value in fixture['job'].items():assert body[key]==value,(region,key)
    assert body['clientToken']==request['clientToken'];count+=1
print(str(count)+' exported StartJobRun request serializations passed with botocore'+botocore.__version__+'; dummy credentials/sockets-DNS blocked. No SDK operation or Spark job ran.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});
process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
