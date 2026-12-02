import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_PROFILER_SERVICE as blueprint,profilerRegions} from './aws-profiler-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-pilot',approved:'true'};
test('Profiler stages only a disabled protected group for host and Lambda across documented commercial regions',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-codeguru-profiler')?.terraform[0],blueprint);
  for(const aws_region of profilerRegions)for(const platform of ['Default','AWSLambda']){
    const result=blueprint.build({...values,aws_region,platform});assert.deepEqual(result.findings,[]);
    assert.match(result.files['main.tf']!,/profiling_enabled\s+= false/);assert.match(result.files['main.tf']!,/prevent_destroy\s+= true/);
    assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= false/);assert.match(result.files['providers.tf']!,/allowed_account_ids/);
    assert.match(result.files['main.tf']!,new RegExp('arn:aws:codeguru-profiler:'+aws_region));
    assert.equal(JSON.parse(result.files['PROFILER-CONFIG.json']!).platform,platform);
    assert.doesNotMatch(result.files['main.tf']!,/aws_iam|aws_lambda|local-exec/);
    assert.doesNotMatch(result.files['INSPECT.py']!,/\.configure_agent\(|\.get_profile\(|\.post_agent_profile\(|\.update_profiling_group\(|\.delete_profiling_group\(/);
  }
});

test('Profiler supports API name bounds and blocks saved-type and approval coercion without files',()=>{
  for(const name of ['A','-','_'+'n'.repeat(254)])assert.deepEqual(blueprint.build({...values,name,approved:true}).findings,[]);
  assert.deepEqual(blueprint.build({...values,name:'n'.repeat(256)}).files,{});
  for(const field of ['aws_region','account','name','platform','approved'])for(const value of [[],{},null,123,['true'],true]){
    if(field==='approved'&&value===true)continue;
    const result=blueprint.build({...values,[field]:value} as never);assert.ok(result.findings.some(f=>f.path===field),field);assert.deepEqual(result.files,{});
  }
});
test('Profiler rejects unqualified boundaries, invalid identities and unapproved staging',()=>{
  for(const bad of [{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{account:'123'},{name:'../unsafe'},{platform:'EC2'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
