import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_RESOURCE_EXPLORER_SERVICE as blueprint} from './aws-resource-explorer-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-inventory',account:'123456789012',tag_key:'MigrationWave',tag_value:'pilot-1',approved:'true'};
test('Resource Explorer creates a LOCAL index/nondefault scoped view without search or grants',()=>{
  assert.equal(addServicesFor('aws').find(s=>s.id==='aws-resource-explorer')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1']){
    const r=blueprint.build({...values,aws_region});assert.deepEqual(r.findings,[]);const main=r.files['main.tf']!;
    assert.match(main,/type\s+= "LOCAL"/);assert.match(main,/default_view\s+= false/);assert.match(main,/depends_on\s+= \[aws_resourceexplorer2_index.configured\]/);assert.match(main,new RegExp('service:ec2 region:'+aws_region+' tag:MigrationWave=pilot-1'));
    assert.match(main,new RegExp('arn:'+(aws_region.startsWith('us-gov-')?'aws-us-gov':'aws')+':iam::123456789012:root'));
    assert.equal((main.match(/prevent_destroy = true/g)||[]).length,2);assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= true/);assert.match(r.files['providers.tf']!,/allowed_account_ids/);
    assert.doesNotMatch(main,/AGGREGATOR|aws_iam_|local-exec/);assert.doesNotMatch(r.files['INSPECT.py']!,/\.search\(|create_index\(|associate_default_view\(|update_index_type\(/);
  }
});
test('Resource Explorer rejects query injection, unqualified placement and unapproved metadata collection',()=>{
  for(const bad of [{tag_key:'aws:owner'},{tag_key:'Wave OR service:s3'},{tag_value:'pilot*'},{tag_value:'pilot=all'},{tag_value:''},{account:'123'},{name:'Bad View'},{approved:'false'},{aws_region:'eu-west-1'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
