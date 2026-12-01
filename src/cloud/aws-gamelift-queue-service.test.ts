import {test}from'node:test';import assert from'node:assert/strict';import{defaultValues}from'../kit/blueprint.ts';import{AWS_GAMELIFT_QUEUE_SERVICE as b,GAMELIFT_QUEUE_REGIONS}from'./aws-gamelift-queue-service.ts';
import{addServicesFor}from'./add-service-catalog.ts';
const account='123456789012',fleet=(region:string,n=1)=>'arn:aws:gamelift:'+region+':'+account+':fleet/fleet-12345678-abcd-4bcd-8bcd-'+String(n).padStart(12,'0');
export const queueValues={...defaultValues(b),aws_region:'us-east-1',account,name:'approved-placements',fleets:fleet('us-east-1')+','+fleet('us-west-2'),topic:'arn:aws:sns:us-east-1:'+account+':approved-events',key:'arn:aws:kms:us-east-1:'+account+':key/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true'};
test('GameLift queue exports SDK location-restricted setup without unsupported provider resources or placement calls',()=>{
 for(const id of ['amazon-gamelift','amazon-gamelift-servers'])assert.ok(addServicesFor('aws').find(row=>row.id===id)!.terraform.includes(b));
 for(const region of GAMELIFT_QUEUE_REGIONS)for(const latency of ['50','100','150','200'])for(const timeout of ['60','120','300','600'])for(const priority of ['LATENCY','COST']){
  const r=b.build({...queueValues,aws_region:region,latency,timeout,priority,topic:queueValues.topic.replace('us-east-1',region),key:queueValues.key.replace('us-east-1',region)});assert.deepEqual(r.findings,[]);const c=JSON.parse(r.files['QUEUE-CONFIG.json']!);assert.equal(c.priority,priority);assert.equal(c.timeout,Number(timeout));assert.equal(c.latency,Number(latency));assert.deepEqual(c.fleets,queueValues.fleets.split(','));
  assert.doesNotMatch(r.files['main.tf']!,/resource\s+"|local-exec|filter_configuration/);assert.match(r.files['QUEUE.py']!,/FilterConfiguration/);assert.doesNotMatch(r.files['QUEUE.py']!,/\.start_game_session_placement\(|\.create_fleet\(|\.publish\(|\.subscribe\(|\.delete_game_session_queue\(/);
 }
});
test('GameLift queue rejects unapproved, foreign, duplicate and malformed selections without exporting code',()=>{
 for(const bad of [{approved:'false'},{aws_region:'us-gov-west-1'},{account:'123'},{name:'bad_name'},{fleets:''},{fleets:fleet('us-east-1')+','+fleet('us-east-1')},{fleets:fleet('eu-west-1')},{fleets:fleet('us-east-1').replace(account,'000000000000')},{fleets:fleet('us-east-1').replace('fleet/fleet-','alias/alias-')},{fleets:Array.from({length:6},(_,i)=>fleet('us-east-1',i+1)).join(',')},{timeout:'0'},{latency:'0'},{priority:'DESTINATION'},{topic:queueValues.topic+'.fifo'},{topic:queueValues.topic.replace('us-east-1','us-west-2')},{key:queueValues.key.replace(account,'000000000000')}]){const r=b.build({...queueValues,...bad});assert.ok(r.findings.length,JSON.stringify(bad));assert.deepEqual(r.files,{});}
});
