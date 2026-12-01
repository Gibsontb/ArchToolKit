import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues,isVisible} from '../kit/blueprint.ts';
import {AWS_RAM_SERVICE as b} from './aws-ram-service.ts';
import {addServicesFor} from './add-service-catalog.ts';
const values={...defaultValues(b),aws_region:'us-east-1',name:'pilot-subnet',account:'123456789012',organization:'o-abcdefghij',vpc:'vpc-0123456789abcdef0',subnet:'subnet-0123456789abcdef0',version:'1',mode:'staged',approved:'true'};
test('RAM stages a subnet without principals or grants exactly one separately approved internal account',()=>{
 assert.equal(addServicesFor('aws').find(s=>s.id==='aws-resource-access-manager')?.terraform[0],b);
 for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const mode of ['staged','shared']){
  const result=b.build({...values,aws_region,mode,recipient:'210987654321',grant_approved:'true'});assert.deepEqual(result.findings,[]);const main=result.files['main.tf']!;
  assert.equal((main.match(/resource "/g)??[]).length,mode==='staged'?2:3);assert.match(main,/allow_external_principals\s+= false/);assert.match(main,/permission_arns\s+= \[/);assert.equal((main.match(/prevent_destroy\s+= true/g)??[]).length,mode==='staged'?2:3);
  const c=JSON.parse(result.files['RAM-CONFIG.json']!);assert.equal(c.recipient,mode==='staged'?null:'210987654321');assert.equal(c.version,1);
  assert.doesNotMatch(main,/aws_ram_sharing_with_organization|aws_organizations_|aws_instance|aws_iam_/);assert.doesNotMatch(result.files['INSPECT.py']!,/\.enable_sharing_with_aws_organization\(|\.associate_resource_share\(|\.run_instances\(/);
 }
});
test('RAM rejects ambiguous owners, recipients, permission versions, boundaries and missing grant approvals',()=>{
 for(const id of ['recipient','grant_approved']){const input=b.inputs.find(i=>i.id===id)!;assert.equal(isVisible(input,{mode:'staged'}),false);assert.equal(isVisible(input,{mode:'shared'}),true);}
 for(const bad of [{version:''},{version:'0'},{version:'1.5'},{mode:''},{aws_region:'us-gov-west-1'},{account:'123'},{organization:'o-short'},{vpc:'bad'},{subnet:'bad'},{approved:'false'},{mode:'shared',recipient:'123456789012',grant_approved:'true'},{mode:'shared',recipient:'210987654321',grant_approved:'false'}])assert.ok(b.build({...values,...bad}).findings.length,JSON.stringify(bad));
 assert.deepEqual(b.build({...values,recipient:'ignored hidden field',grant_approved:'false'}).findings,[]);
});
