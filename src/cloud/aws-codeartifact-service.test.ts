import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_CODEARTIFACT_SERVICE as blueprint} from './aws-codeartifact-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',domain:'migration-packages',repository:'approved-pilot',account:'123456789012',key:'arn:aws:kms:us-east-1:123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',approved:'true'};
test('CodeArtifact stages an owned customer-key domain and empty repository without token/policy/upstream mutation',()=>{
  assert.equal(addServicesFor('aws').find(s=>s.id==='aws-codeartifact')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-2'])for(const format of ['npm','pypi','maven','nuget']){
    const r=blueprint.build({...values,aws_region,key:values.key.replace('us-east-1',aws_region),format});assert.deepEqual(r.findings,[]);
    const main=r.files['main.tf']!;assert.match(main,/encryption_key\s+= "arn:aws:kms:/);assert.match(main,/key_manager == "CUSTOMER"/);assert.match(main,/domain\s+= aws_codeartifact_domain.configured.domain/);assert.match(main,/domain_owner\s+= "123456789012"/);
    assert.equal((main.match(/prevent_destroy = true/g)||[]).length,2);assert.match(r.files['providers.tf']!,/use_fips_endpoint\s+= false/);assert.match(r.files['providers.tf']!,/allowed_account_ids/);
    assert.doesNotMatch(main,/permissions_policy|external_connections|upstream|aws_kms_grant|local-exec/);
    assert.doesNotMatch(r.files['INSPECT.py']!,/get_authorization_token\(|get_package_version_asset\(|publish_package|create_grant\(/);
  }
});
test('Unqualified CodeArtifact region/format/owner/key and unapproved transport block generation',()=>{
  for(const bad of [{aws_region:'us-west-1'},{aws_region:'us-gov-west-1'},{domain:'bad_name'},{repository:'x'},{account:'123'},{key:values.key.replace('123456789012','000000000000')},{format:'docker'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
});
