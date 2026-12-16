import{test}from'node:test';import assert from'node:assert/strict';
import{resourceBlueprint}from'./schema-blueprints.ts';import{defaultValues}from'../kit/blueprint.ts';
import{stripSecrets}from'../kit/settings-file.ts';
import type{BlueprintValues}from'../kit/blueprint.ts';import type{Json}from'../editor/doc.ts';
test('ACM write-only private keys never enter generated files or saved settings as literals',()=>{
 const b=resourceBlueprint('aws_acm_certificate')!;const input=b.inputs.find(i=>i.id==='r.private_key_wo');assert.match(input?.hint??'',/sensitive:/);
 const base={...defaultValues(b),'r.certificate_body':'var.reviewed_certificate','r.private_key_wo_version':1};
 for(const key of['r.private_key','r.private_key_wo']){
  const values:BlueprintValues={...base,[key]:'SYNTHETIC_NOT_A_PRIVATE_KEY'};const out=b.build(values,'reviewed');
  assert.deepEqual(out.files,{});assert.ok(out.findings?.some(f=>f.severity==='error'));assert.ok(!JSON.stringify(out).includes('SYNTHETIC_NOT_A_PRIVATE_KEY'));
  const saved=b.sanitizeSettings!(values);assert.equal(saved[key],undefined);assert.equal(values[key],'SYNTHETIC_NOT_A_PRIVATE_KEY');
 }
});
test('ACM reviewed private-key reference is sensitive, unvalued and requires write-only version and Terraform 1.11',()=>{
 const b=resourceBlueprint('aws_acm_certificate')!,values={...defaultValues(b),'r.certificate_body':'var.reviewed_certificate','r.private_key_wo':'var.reviewed_private_key','r.private_key_wo_version':1};
 const out=b.build(values,'reviewed');assert.deepEqual(out.findings,[]);const text=out.files['main.tf']!;
 assert.match(text,/required_version = ">= 1.11.0"/);assert.match(text,/private_key_wo\s+= var.reviewed_private_key/);assert.match(text,/variable "reviewed_private_key"\s*\{[^}]*sensitive\s*= true/s);assert.doesNotMatch(text,/default\s*=/);
 assert.equal(b.sanitizeSettings!(values)['r.private_key_wo'],'var.reviewed_private_key');
 const saved=stripSecrets(b.sanitizeSettings!({...values,'r.private_key_wo_version':'1'}) as unknown as Json);assert.ok(JSON.stringify(saved).includes('var.reviewed_private_key'));assert.ok(JSON.stringify(saved).includes('r.private_key_wo_version'));
 assert.deepEqual(b.build({...values,'r.private_key_wo_version':''},'reviewed').files,{});
 assert.deepEqual(b.build({...values,'r.private_key':'var.other_private_key'},'reviewed').files,{});
});
