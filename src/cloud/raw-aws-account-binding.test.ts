import {it} from 'node:test';import assert from 'node:assert/strict';
import {rawAwsAccountBinding as binding,rawAwsAccountSeed as seed,servicePlacementAccount as placement} from './service-placement-account.ts';
import {resourceBlueprint} from '../terraform/schema-blueprints.ts';import {defaultValues} from '../kit/blueprint.ts';
it('seeds only numeric AWS raw header accounts into the actual provider restriction',()=>{
 const b=resourceBlueprint('aws_s3_bucket','res');
 assert.deepEqual(seed(b,'123456789012'),{'p.allowed_account_ids':'123456789012'});
 assert.deepEqual(seed(b,'agency-site'),{});assert.deepEqual(seed({...b,id:'aws_service_s3'},'123456789012'),{});
 assert.deepEqual(seed({id:b.id,inputs:[]},'123456789012'),{});
 assert.deepEqual(seed({id:b.id,inputs:[],load:async()=>{}},'123456789012'),{'p.allowed_account_ids':'123456789012'});
 const output=b.build({...defaultValues(b),...seed(b,'123456789012')},'reviewed');assert.match(output.files['main.tf']!,/allowed_account_ids\s*=\s*\["123456789012"\]/);
});
it('literal account lists detect mismatches without inventing one caller for a set',()=>{
 for(const raw of ['123456789012','["123456789012"]']){
  const values={'p.allowed_account_ids':raw};assert.equal(binding(values,'res_aws_s3_bucket')?.status,'literal-single');assert.equal(placement('aws',values,'agency-site','res_aws_s3_bucket').account,'123456789012');assert.equal(placement('aws',values,'999999999999','res_aws_s3_bucket').conflict,true);
 }
 const values={'p.allowed_account_ids':'123456789012,999999999999'};assert.equal(binding(values,'res_aws_s3_bucket')?.status,'literal-set');assert.equal(placement('aws',values,'','res_aws_s3_bucket').account,'');assert.equal(placement('aws',values,'123456789012','res_aws_s3_bucket').conflict,false);assert.equal(placement('aws',values,'888888888888','res_aws_s3_bucket').conflict,true);
});
it('blank and expression inputs remain explicitly unbound or unresolved; unrelated platforms unchanged',()=>{
 assert.deepEqual(binding({},'res_aws_s3_bucket'),{status:'unbound'});
 for(const raw of ['var.accounts','local.accounts','concat(var.accounts, [])','["not-an-account"]'])assert.deepEqual(binding({'p.allowed_account_ids':raw},'res_aws_s3_bucket'),{status:'unresolved'});
 assert.equal(binding({},'aws_service_s3'),undefined);assert.equal(binding({},'res_azurerm_resource_group'),undefined);
 assert.equal(placement('aws',{'p.allowed_account_ids':'var.accounts'},'123456789012','res_aws_s3_bucket').conflict,false);
 assert.equal(placement('proxmox',{'p.allowed_account_ids':'999999999999'},'cluster-1','res_aws_s3_bucket').account,'cluster-1');
});
