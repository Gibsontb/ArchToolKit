import {test} from 'node:test';import assert from 'node:assert/strict';
import {resourceBlueprint} from './schema-blueprints.ts';import {defaultValues} from '../kit/blueprint.ts';
const raw=(type:string,values:Record<string,string|boolean>)=>{const b=resourceBlueprint(type,'res');return b.build({...defaultValues(b),...values},'reviewed');};
const arn='arn:aws:cloudfront::123456789012:key-value-store/12345678-abcd-4bcd-8bcd-123456789abc';
test('expert Profiler exposes both actual platforms and preserves explicit orchestration choices',()=>{
 const b=resourceBlueprint('aws_codeguruprofiler_profiling_group','res');assert.deepEqual(b.inputs.find(i=>i.id==='r.compute_platform')?.options?.map(i=>i.value),['Default','AWSLambda']);
 for(const platform of ['Default','AWSLambda'])for(const flag of ['true','false']){const out=raw('aws_codeguruprofiler_profiling_group',{'r.name':'reviewed','r.compute_platform':platform,'r.agent_orchestration_config.profiling_enabled':flag});assert.deepEqual(out.findings,[]);assert.match(out.files['main.tf']!,new RegExp('profiling_enabled = '+flag));assert.match(out.files['RESOURCE-REVIEW.md']!,/false is not an IAM\/network denial/);}
 for(const value of ['unsupported','Default\n'])assert.deepEqual(raw('aws_codeguruprofiler_profiling_group',{'r.compute_platform':value==='Default\n'?'bad value':value}).files,{});
});
test('raw KVS requires non-secret and destructive-exclusive intent and validates literal byte bounds',()=>{
 const type='aws_cloudfrontkeyvaluestore_keys_exclusive',base={'r.key_value_store_arn':arn,raw_nonsecret_approved:'true'};
 assert.deepEqual(raw(type,base).files,{});
 const empty=raw(type,{...base,raw_exclusive_approved:'true'});assert.deepEqual(empty.findings,[]);assert.doesNotMatch(empty.files['main.tf']!,/resource_key_value_pair\s*\{/);assert.match(empty.files['RESOURCE-REVIEW.md']!,/empty set deletes ALL keys/);
 for(const batch of ['1','50'])assert.deepEqual(raw(type,{...base,raw_exclusive_approved:'true','r.max_batch_size':batch}).findings,[]);
 for(const batch of ['0','51','1.5'])assert.deepEqual(raw(type,{...base,raw_exclusive_approved:'true','r.max_batch_size':batch}).files,{});
 const single={'r.key_value_store_arn':arn,'r.key':'k','r.value':'false',raw_nonsecret_approved:'true'};
 assert.deepEqual(raw('aws_cloudfrontkeyvaluestore_key',single).findings,[]);
 for(const patch of [{raw_nonsecret_approved:'false'},{'r.key':'é'.repeat(257)},{'r.value':'é'.repeat(513)},{'r.key_value_store_arn':'arn:aws-us-gov:cloudfront::123456789012:key-value-store/id'}])assert.deepEqual(raw('aws_cloudfrontkeyvaluestore_key',{...single,...patch}).files,{});
 assert.deepEqual(raw('aws_cloudfrontkeyvaluestore_key',{...single,'r.key':'é'.repeat(256),'r.value':'é'.repeat(512)}).findings,[]);
});
