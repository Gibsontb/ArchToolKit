import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../kit/blueprint.ts';
import { AWS_FIREHOSE_SERVICE } from './aws-firehose-service.ts';
import { addServicesFor } from './add-service-catalog.ts';
const values = { ...defaultValues(AWS_FIREHOSE_SERVICE), aws_region: 'us-east-1', name: 'application-events', role: 'arn:aws:iam::123456789012:role/FirehoseDelivery', bucket: 'application-delivery', prefix: 'events/' };
test('Firehose direct setup scopes delivery and enables encrypted buffering', () => {
  assert.equal(addServicesFor('aws').find(row => row.id === 'amazon-data-firehose')?.terraform[0], AWS_FIREHOSE_SERVICE);
  const result = AWS_FIREHOSE_SERVICE.build(values);
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /server_side_encryption/);
  assert.match(result.files['main.tf']!, /AWS_OWNED_CMK/);
  assert.match(result.files['main.tf']!, /application-delivery\/events\/\*/);
  assert.doesNotMatch(result.files['main.tf']!, /kinesis_source_configuration/);
  const records = JSON.parse(result.files['EXAMPLE-RECORDS.json']!);
  assert.equal(records.length, 2);
  assert.ok(atob(records[0].Data).endsWith('\n'));
  assert.match(result.files['SEND-EXAMPLE.ps1']!, /if \(-not \$Send\)/);
  assert.match(result.files['SEND-EXAMPLE.ps1']!, /failed-record-indices/);
});
test('Kinesis source excludes direct buffer settings and resolves source encryption', () => {
  const result = AWS_FIREHOSE_SERVICE.build({ ...values, source: 'KINESIS', stream: 'arn:aws:kinesis:us-east-1:123456789012:stream/events', buffer_kms: 'stale' });
  assert.deepEqual(result.findings, []);
  assert.match(result.files['main.tf']!, /kinesis_source_configuration/);
  assert.match(result.files['main.tf']!, /encryption_type == "KMS"/);
  assert.doesNotMatch(result.files['main.tf']!, /server_side_encryption|stale/);
  assert.ok(JSON.parse(result.files['EXAMPLE-RECORDS.json']!).every((record: { PartitionKey?: string }) => record.PartitionKey));
});
test('Firehose rejects invalid boundaries and unsupported delivery settings', () => {
  for (const [key, value] of Object.entries({ name: '', role: 'invalid', bucket: 'invalid bucket', prefix: '../events/', size: 0, interval: 2, compression: 'invalid', destination_kms: 'invalid' })) {
    assert.ok(AWS_FIREHOSE_SERVICE.build({ ...values, [key]: value }).findings.some(finding => finding.path === key), key);
  }
  assert.ok(AWS_FIREHOSE_SERVICE.build({ ...values, source: 'KINESIS', stream: 'arn:aws:kinesis:eu-west-1:123456789012:stream/events' }).findings.some(finding => finding.path === 'stream'));
});
test('Firehose rejects saved scalar coercion without artifacts and preserves hidden source controls',()=>{
  for(const key of ['aws_region','name','source','role','bucket','prefix','destination_kms','buffer_kms','compression'])for(const value of [[],['value'],{},true,123]){
    const result=AWS_FIREHOSE_SERVICE.build({...values,[key]:value});assert.ok(result.findings.some(f=>f.path===key),key);assert.deepEqual(result.files,{});
  }
  for(const key of ['size','interval','log_days'])for(const value of [[],[5],{},true,false,null,'',' ',NaN,Infinity]){const result=AWS_FIREHOSE_SERVICE.build({...values,[key]:value});assert.ok(result.findings.some(f=>f.path===key),key);assert.deepEqual(result.files,{});}
  assert.deepEqual(AWS_FIREHOSE_SERVICE.build({...values,stream:{stale:true} as never}).findings,[]);
  assert.deepEqual(AWS_FIREHOSE_SERVICE.build({...values,source:'KINESIS',stream:'arn:aws:kinesis:us-east-1:123456789012:stream/events',buffer_kms:{stale:true} as never}).findings,[]);
  for(const role of ['arn:aws:iam::123456789012:role/'+ 'a'.repeat(65),'arn:aws:iam::123456789012:role/path//Role']){const result=AWS_FIREHOSE_SERVICE.build({...values,role});assert.ok(result.findings.some(f=>f.path==='role'));assert.deepEqual(result.files,{});}
});
test('Firehose supports published name bounds, compression choices and short buffering hints',()=>{
  for(const source of ['DIRECT','KINESIS'])for(const compression of ['UNCOMPRESSED','GZIP','ZIP','Snappy','HADOOP_SNAPPY'])for(const interval of [0,1,30,60,120,300,900]){
    const result=AWS_FIREHOSE_SERVICE.build({...values,name:interval===0?'_':'9'+'a'.repeat(63),source,stream:'arn:aws:kinesis:us-east-1:123456789012:stream/events',compression,interval});assert.deepEqual(result.findings,[]);
    assert.match(result.files['main.tf']!,new RegExp('buffering_interval\\s+= '+interval+'\\b'));
    assert.match(result.files['main.tf']!,/skip_destroy\s+= true/);
  }
});
