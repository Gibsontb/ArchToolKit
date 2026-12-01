import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {AWS_LICENSEMANAGER_SERVICE as blueprint} from './aws-licensemanager-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',name:'approved-entitlement',count:'256',approved:'true'};
test('License Manager prepares manual rules for all counting units, limit modes and six US regions without associations',()=>{
  assert.equal(addServicesFor('aws').find(row=>row.id==='aws-license-manager')?.terraform[0],blueprint);
  for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2','us-gov-east-1','us-gov-west-1'])for(const type of ['vCPU','Instance','Core','Socket'])for(const limit of ['soft','hard']){
    const result=blueprint.build({...values,aws_region,type,limit,min_cores:'8',max_cores:'32',min_vcpus:'4',max_vcpus:'64',min_sockets:'1',max_sockets:'4',affinity:'90'});assert.deepEqual(result.findings,[]);
    const config=JSON.parse(result.files['LICENSE-CONFIG.json']!);assert.equal(config.type,type);assert.equal(config.hard,limit==='hard');assert.equal(config.count,256);
    assert.equal(config.rules.some((rule:string)=>rule.includes('licenseAffinityToHost')),['Core','Socket'].includes(type));
    assert.equal(config.rules.some((rule:string)=>rule.includes('honorVcpuOptimization')),type==='vCPU');
    assert.match(result.files['main.tf']!,/prevent_destroy\s+= true/);assert.match(result.files['main.tf']!,/owner_account_id/);assert.match(result.files['main.tf']!,/data "aws_iam_role"/);assert.match(result.files['providers.tf']!,/use_fips_endpoint\s+= true/);
    assert.ok(config.rules.includes('#includedStoppedInstances=True'));assert.ok(config.rules.includes('#allowedTenancy=EC2-DedicatedHost'));
    assert.doesNotMatch(result.files['main.tf']!,/resource "aws_iam|aws_licensemanager_association|aws_licensemanager_grant|product_information|aws_organizations|local-exec/);
  }
});
test('License Manager supports reviewed Instance/vCPU tenancy and optimization but rejects invalid or contradictory inputs',()=>{
  for(const type of ['vCPU','Instance'])for(const tenancy of ['EC2-Default','EC2-DedicatedInstance'])assert.deepEqual(blueprint.build({...values,type,tenancy,optimized:'true',stopped:'false'}).findings,[]);
  for(const bad of [{count:''},{count:'1.5'},{count:'0'},{count:'1000000001'},{type:'CPU'},{type:'Core',tenancy:'EC2-Default'},{type:'Socket',tenancy:'EC2-DedicatedInstance'},{limit:'none'},{type:'Core',affinity:'181'},{type:'Core',affinity:'0'},{min_vcpus:'32',max_vcpus:'8'},{min_vcpus:'1e2'},{stopped:'maybe'},{optimized:'maybe'},{account:'123'},{aws_region:'eu-west-1'},{approved:'false'}])assert.ok(blueprint.build({...values,...bad}).findings.length,JSON.stringify(bad));
  assert.deepEqual(blueprint.build({...values,type:'Socket',optimized:'irrelevant',min_vcpus:'invalid',min_cores:'invalid'}).findings,[],'Hidden unrelated units must not affect Socket configurations');
});
