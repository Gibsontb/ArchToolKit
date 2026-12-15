import {it} from 'node:test';import assert from 'node:assert/strict';
import {RDS_NOECHO_TEMPLATE,RDS_DYNAMIC_TEMPLATE} from '../testing/rds-secret-template-fixture.ts';
import {moduleBlueprint} from '../ansible/module-blueprints.ts';import {awsCloudFormationBuild} from './aws-cloudformation-builds.ts';import {defaultValues} from '../kit/blueprint.ts';
it('RDS raw Ansible rejects literal/complex expressions and keeps secret vars out of defaults',()=>{
 const b=moduleBlueprint('amazon.aws.rds_instance');
 for(const value of ['synthetic-secret','{{ lookup("env", "PASSWORD") }}']){const r=b.build({...defaultValues(b),'r.master_user_password':value},'reviewed');assert.deepEqual(r.files,{});assert.ok(!JSON.stringify(r).includes(value));}
 const r=b.build({...defaultValues(b),'r.master_user_password':'{{ reviewed_password }}'},'reviewed');assert.match(r.files['reviewed.yml']!,/\{\{ reviewed_password \}\}/);assert.match(r.files['group_vars/all/main.yml']!,/# reviewed_password: set in vault.yml/);assert.doesNotMatch(r.files['group_vars/all/main.yml']!,/^reviewed_password:/m);
});
it('legacy RDS TDE password rejects plaintext and exports only reviewed secret references',async()=>{
 const b=awsCloudFormationBuild('AWS::RDS::DBInstance')!;await b.load?.();
 assert.match(b.inputs.find(input=>input.id==='TdeCredentialPassword')?.hint??'',/legacy|deprecated/i);
 const bad=b.build({TdeCredentialPassword:'synthetic-tde-secret'},'reviewed');assert.deepEqual(bad.files,{});assert.ok(!JSON.stringify(bad).includes('synthetic-tde-secret'));
 const safe=b.build({TdeCredentialPassword:'{"Ref":"ReviewedTdePassword"}'},'reviewed');assert.deepEqual(safe.findings,[]);const template=JSON.parse(safe.files['template.json']!);assert.deepEqual(template.Parameters.ReviewedTdePassword,{Type:'String',NoEcho:true});assert.deepEqual(template.Resources.Service.Properties.TdeCredentialPassword,{Ref:'ReviewedTdePassword'});assert.match(safe.files['SECRET-PARAMETERS.md']!,/legacy|deprecated/i);
 const dynamic=b.build({TdeCredentialPassword:'{{resolve:secretsmanager:approved-tde:SecretString:password}}'},'reviewed');assert.deepEqual(dynamic.findings,[]);assert.equal(JSON.parse(dynamic.files['template.json']!).Resources.Service.Properties.TdeCredentialPassword,'{{resolve:secretsmanager:approved-tde:SecretString:password}}');
});
it('CFN RDS exports NoEcho without defaults and only supported dynamic secret references',async()=>{
 const b=awsCloudFormationBuild('AWS::RDS::DBInstance')!;await b.load?.();
 for(const value of ['synthetic-secret','{"Ref":"Service"}','{"Ref":"Password","Default":"secret"}','{{resolve:secretsmanager:bad literal:SecretString}}']){const r=b.build({MasterUserPassword:value},'reviewed');assert.deepEqual(r.files,{});assert.ok(!JSON.stringify(r).includes('synthetic-secret'));}
 const r=b.build({MasterUserPassword:'{"Ref":"ReviewedPassword"}'},'reviewed');assert.deepEqual(r.findings,[]);const t=JSON.parse(r.files['template.json']!);assert.deepEqual(t.Parameters,{ReviewedPassword:{Type:'String',NoEcho:true}});assert.deepEqual(t.Resources.Service.Properties.MasterUserPassword,{Ref:'ReviewedPassword'});
 assert.equal(r.files['template.json'],RDS_NOECHO_TEMPLATE);
 assert.match(r.files['SECRET-PARAMETERS.md']!,/NoEcho masks parameter display; it is not encryption/);assert.match(r.files['SECRET-PARAMETERS.md']!,/W1011/);assert.match(r.files['SECRET-PARAMETERS.md']!,/Required deployment parameter: ReviewedPassword/);
 assert.equal(b.build({},'reviewed').files['SECRET-PARAMETERS.md'],undefined);
 for(const value of ['{{resolve:secretsmanager:approved-db:SecretString:password}}','{{resolve:ssm-secure:/approved/password:3}}']){const safe=b.build({MasterUserPassword:value},'reviewed');assert.deepEqual(safe.findings,[]);assert.equal(JSON.parse(safe.files['template.json']!).Resources.Service.Properties.MasterUserPassword,value);}
 const dynamic=b.build({MasterUserPassword:'{{resolve:secretsmanager:approved-db:SecretString:password}}'},'reviewed');assert.equal(dynamic.files['template.json'],RDS_DYNAMIC_TEMPLATE);assert.match(dynamic.files['SECRET-PARAMETERS.md']!,/deployment\/service permissions/);
});
