import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_CODECONNECTIONS_SERVICE as blueprint} from './aws-codeconnections-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',name:'migration-source',account:'123456789012',approved:'true'};
test('CodeConnections stages protected modern hosted connections on canonical and historical catalog paths',()=>{
  const rows=addServicesFor('aws');
  for(const id of ['aws-codeconnections','aws-codestar-connections'])assert.equal(rows.find(s=>s.id===id)?.terraform[0],blueprint);
  assert.notEqual(rows.find(s=>s.id==='aws-codeconnections')?.availability?.status,'retired');
  for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const provider of ['GitHub','GitLab','Bitbucket']){
    const r=blueprint.build({...values,aws_region,provider});assert.deepEqual(r.findings,[]);const main=r.files['main.tf']!;
    assert.match(main,/resource "aws_codeconnections_connection"/);assert.match(main,new RegExp('provider_type\\s+= "'+provider+'"'));assert.match(main,new RegExp('arn:aws:codeconnections:'+aws_region+':123456789012:connection/'));assert.match(main,/self.owner_account_id == "123456789012"/);assert.match(main,/prevent_destroy = true/);
    assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= true/);assert.match(r.files['providers.tf']!,/allowed_account_ids/);
    assert.doesNotMatch(main,/host_arn|aws_iam_|aws_codepipeline|aws_codestarconnections_connection|local-exec/);
    assert.doesNotMatch(r.files['INSPECT.py']!,/use_connection\(|get_connection_token\(|get_installation_url\(|create_connection\(/);
  }
});
test('CodeConnections rejects unqualified provider/placement and absent owner authorization',()=>{
  for(const bad of [{aws_region:'us-gov-east-1'},{aws_region:'us-west-1'},{provider:'GitHubEnterpriseServer'},{provider:'AzureDevOps'},{name:'x'.repeat(33)},{account:'123'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
