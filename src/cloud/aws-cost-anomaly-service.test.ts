import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_COST_ANOMALY_SERVICE as blueprint} from './aws-cost-anomaly-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-cost-alerts',monitor:'arn:aws:ce::123456789012:anomalymonitor/abcdef12-1234-4ea0-84cc-918a97d736ef',emails:'billing-owner@example.com,platform-owner@example.com',topic:'arn:aws:sns:us-east-1:123456789012:approved-cost-alerts',approved:'true'};
test('Cost Anomaly alerts combine all delivery frequencies and modern threshold modes on one existing monitor',()=>{
  for(const id of ['taxonomy:costanomalydetection','aws-cost-explorer'])assert.equal(addServicesFor('aws').find(row=>row.id===id)?.terraform[0],blueprint);
  for(const frequency of ['DAILY','WEEKLY','IMMEDIATE'])for(const mode of ['absolute','percentage','and','or']){
    const result=blueprint.build({...values,frequency,mode});assert.deepEqual(result.findings,[]);
    const config=JSON.parse(result.files['ANOMALY-CONFIG.json']!);assert.equal(config.frequency,frequency);assert.equal(config.monitor,values.monitor);
    assert.equal(config.subscribers.length,frequency==='IMMEDIATE'?1:2);assert.equal(config.subscribers[0].Type,frequency==='IMMEDIATE'?'SNS':'EMAIL');
    assert.deepEqual(Object.keys(config.expression),[mode==='and'?'And':mode==='or'?'Or':'Dimensions']);
    const dimensions=config.expression.Dimensions?[config.expression.Dimensions]:(config.expression.And??config.expression.Or).map((child:{Dimensions:unknown})=>child.Dimensions);
    for(const dimension of dimensions){
      assert.deepEqual(dimension.MatchOptions,['GREATER_THAN_OR_EQUAL']);
      assert.deepEqual(dimension.Values,[dimension.Key==='ANOMALY_TOTAL_IMPACT_ABSOLUTE'?'100':'40']);
    }
    assert.match(result.files['main.tf']!,/threshold_expression/);assert.match(result.files['main.tf']!,/GREATER_THAN_OR_EQUAL/);assert.match(result.files['main.tf']!,/prevent_destroy\s+= true/);
    assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= false/);
    assert.equal(result.files['main.tf']!.includes('data "aws_sns_topic"'),frequency==='IMMEDIATE');
    assert.doesNotMatch(result.files['main.tf']!,/resource "aws_sns|aws_ce_anomaly_monitor|aws_iam|local-exec|threshold\s+=/);
  }
});
test('Cost Anomaly rejects wrong billing boundaries, recipients and invalid thresholds while ignoring hidden fields',()=>{
  for(const emails of ['.owner@example.com','owner.@example.com','a'.repeat(65)+'@example.com','owner@example.com,owner@EXAMPLE.COM'])assert.ok(blueprint.build({...values,emails}).findings.length,emails);
  for(const bad of [{account:'123'},{aws_region:'us-gov-west-1'},{aws_region:'us-west-2'},{monitor:values.monitor.replace('123456789012','000000000000')},{emails:''},{emails:'bad address'},{emails:'owner@example.com,owner@example.com'},{frequency:'HOURLY'},{frequency:'IMMEDIATE',topic:'arn:aws:sns:us-east-1:123456789012:queue.fifo'},{frequency:'IMMEDIATE',topic:values.topic.replace('us-east-1','us-west-2')},{frequency:'IMMEDIATE',topic:values.topic.replace('123456789012','000000000000')},{mode:'none'},{absolute:'NaN'},{absolute:'-1'},{percentage:'10000000001'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
  assert.deepEqual(blueprint.build({...values,frequency:'IMMEDIATE',emails:'irrelevant',mode:'absolute',percentage:'irrelevant'}).findings,[]);
  assert.deepEqual(blueprint.build({...values,frequency:'DAILY',topic:'irrelevant',mode:'percentage',absolute:'irrelevant'}).findings,[]);
});
