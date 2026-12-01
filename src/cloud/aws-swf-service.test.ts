import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_SWF_SERVICE as blueprint} from './aws-swf-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'migration-workflow',approved:'true'};
test('SWF registers an exact protected domain with explicit history retention across six US regions',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='amazon-simple-workflow-service')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const days of ['7','30','60','90']){
    const result=blueprint.build({...values,aws_region,days});assert.deepEqual(result.findings,[]);
    assert.match(result.files['main.tf']!,/prevent_destroy\s+= true/);
    assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= true/);assert.match(result.files['providers.tf']!,/allowed_account_ids/);
    const config=JSON.parse(result.files['WORKFLOW-CONFIG.json']!);assert.equal(config.days,days);assert.equal(config.partition,aws_region.startsWith('us-gov-')?'aws-us-gov':'aws');
    assert.match(result.files['main.tf']!,new RegExp('workflow_execution_retention_period_in_days\\s+= "'+days+'"'));
    assert.doesNotMatch(result.files['main.tf']!,/aws_iam|local-exec|aws_instance/);
    assert.doesNotMatch(result.files['INSPECT.py']!,/\.register_domain\(|\.start_workflow_execution\(|\.poll_for_activity_task\(|\.get_workflow_execution_history\(|\.deprecate_domain\(/);
  }
});
test('SWF rejects unreviewed retention, boundaries and ownership',()=>{
  for(const bad of [{days:'0'},{days:'NONE'},{days:'91'},{days:'30.5'},{aws_region:'eu-west-1'},{account:'123'},{name:'unsafe/name'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
