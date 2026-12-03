/** Offline API serialization only: not CLI/provider wire execution or delivery proof. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{defaultValues}from'../src/kit/blueprint.ts';import{AWS_FIREHOSE_SERVICE as blueprint}from'../src/cloud/aws-firehose-service.ts';
const work=mkdtempSync(join(WORK_TMP,'firehose-sdk-model-')),fixtures=[];
for(const source of ['DIRECT','KINESIS'])for(const compression of ['UNCOMPRESSED','GZIP','ZIP','Snappy','HADOOP_SNAPPY'])for(const interval of [0,1,30,60,120,300,900]){
 const region=['us-east-1','eu-west-1','us-gov-west-1'][fixtures.length%3],partition=region.startsWith('us-gov-')?'aws-us-gov':'aws',role='arn:'+partition+':iam::123456789012:role/FirehoseDelivery',stream='arn:'+partition+':kinesis:'+region+':123456789012:stream/events';
 const result=blueprint.build({...defaultValues(blueprint),aws_region:region,name:'_delivery',source,role,bucket:'application-delivery',prefix:'events/',stream,compression,interval});assert.deepEqual(result.findings,[]);assert.match(result.files['main.tf'],new RegExp('buffering_interval\\s+= '+interval+'\\b'));
 fixtures.push({region,partition,source,compression,interval,role,stream,records:JSON.parse(result.files['EXAMPLE-RECORDS.json'])});
}
writeFileSync(join(work,'fixtures.json'),JSON.stringify(fixtures));
writeFileSync(join(work,'test.py'),String.raw`import base64,json,os,socket,sys
from pathlib import Path
sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
def forbidden(*args,**kwargs):raise AssertionError('Network forbidden')
socket.socket=forbidden;socket.getaddrinfo=forbidden;socket.create_connection=forbidden
clients={};count=0
for c in json.loads(Path(__file__).with_name('fixtures.json').read_text()):
    region=c['region'];cfg=Config(region_name=region,ignore_configured_endpoint_urls=True)
    if region not in clients:
        session=boto3.Session(region_name=region,aws_access_key_id='offline-dummy',aws_secret_access_key='offline-dummy')
        clients[region]={name:session.client(name,region_name=region,config=cfg) for name in ['firehose','kinesis']}
    client=clients[region]['firehose'];operation=client.meta.service_model.operation_model('CreateDeliveryStream')
    request={'DeliveryStreamName':'_delivery','DeliveryStreamType':'DirectPut' if c['source']=='DIRECT' else 'KinesisStreamAsSource','ExtendedS3DestinationConfiguration':{'RoleARN':c['role'],'BucketARN':'arn:'+c['partition']+':s3:::application-delivery','Prefix':'events/','CompressionFormat':c['compression'],'BufferingHints':{'IntervalInSeconds':c['interval'],'SizeInMBs':5}}}
    if c['source']=='DIRECT':request['DeliveryStreamEncryptionConfigurationInput']={'KeyType':'AWS_OWNED_CMK'}
    else:request['KinesisStreamSourceConfiguration']={'KinesisStreamARN':c['stream'],'RoleARN':c['role']}
    serialized=client._serializer.serialize_to_request(request,operation);body=json.loads(serialized['body'])
    assert body['ExtendedS3DestinationConfiguration']['BufferingHints']['IntervalInSeconds']==c['interval']
    records=[{'Data':base64.b64decode(record['Data'],validate=True),**({'PartitionKey':record['PartitionKey']} if c['source']=='KINESIS' else {})} for record in c['records']]
    if c['source']=='DIRECT':client._serializer.serialize_to_request({'DeliveryStreamName':'_delivery','Records':records},client.meta.service_model.operation_model('PutRecordBatch'))
    else:
        producer=clients[region]['kinesis'];producer._serializer.serialize_to_request({'StreamARN':c['stream'],'Records':records},producer.meta.service_model.operation_model('PutRecords'))
    assert all(record['Data'].endswith(b'\n') for record in records);count+=1
print(str(count)+' creation buffering/compression and '+str(count)+' exported-record producer API serializations passed with botocore'+botocore.__version__+'; zero explicitly retained, dummy credentials/sockets-DNS blocked. No Create/Put method called. Not live provider/CLI wire proof.')
`);
const result=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true,timeout:60000,env:{...process.env,AWS_SDK_SITE:process.env.AWS_SDK_SITE||resolve(WORK_TMP,'aws-sdk-endpoint-check')}});process.stdout.write((result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+work);console.log(work);
