import{test}from'node:test';import assert from'node:assert/strict';
import{moduleBlueprint}from'./module-blueprints.ts';
import{readYaml,type YamlData}from'../core/yaml-read.ts';
import{AWS_MODULE_CREDENTIAL_ARGUMENTS,isAwsModuleCredential,scrubAwsModuleCredentialSettings,withAwsModuleCredentialSettings,restoreAwsModuleCredentialReferences}from'./aws-module-credentials.ts';
import{stripSecrets}from'../kit/settings-file.ts';import type{Json}from'../editor/doc.ts';
import type{Blueprint}from'../kit/blueprint.ts';
const object=(v:YamlData|undefined):v is {[key:string]:YamlData}=>!!v&&typeof v==='object'&&!Array.isArray(v);
const cases=[{fqcn:'amazon.aws.ec2_dedicated_host',values:{'r.client_token':'SYNTHETIC_IDEMPOTENCY_ONLY','r.availability_zone':'us-east-1a','r.instance_type':'m7i.large'}},{fqcn:'community.aws.ssm_parameter',values:{'r.name':'/synthetic/auth-safety','r.value':'Ordinary non-secret String value','r.string_type':'String'}}];
const refs={'r.access_key':'{{ reviewed_access }}','r.secret_key':'{{ reviewed_secret }}','r.session_token':'{{ reviewed_session }}'};
test('two actual AWS factories block literal/complex/coerced authentication without echo or settings mutation',()=>{
 for(const c of cases){const b=moduleBlueprint(c.fqcn);for(const key of Object.keys(refs))for(const value of ['SYNTHETIC_LITERAL_CREDENTIAL',"{{ 'SYNTHETIC_LITERAL_CREDENTIAL' }}",'{{ credential | string }}',false,{value:'SYNTHETIC_LITERAL_CREDENTIAL'}]){
  const values={...c.values,[key]:value}as unknown as Parameters<typeof b.build>[0],r=b.build(values,'audit');assert.deepEqual(r.files,{});assert.ok((r.findings??[]).some(f=>f.severity==='error'));assert.ok(!JSON.stringify(r.findings).includes('SYNTHETIC_LITERAL_CREDENTIAL'));assert.equal(b.sanitizeSettings!(values)[key],undefined);assert.equal(values[key],value);
 }assert.deepEqual(b.build({...c.values,...refs,'r.profile':'reviewed-profile'},'audit').files,{});}
});
test('non-vault-named references are vault-only with no defaults and the actual task no_log is true',()=>{
 for(const c of cases){const b=moduleBlueprint(c.fqcn),r=b.build({...c.values,...refs},'audit');assert.ok(r.files['AWS-CREDENTIALS.md']);const doc=readYaml(r.files['audit.yml']!).documents[0];assert.ok(Array.isArray(doc)&&object(doc[0]));const play=doc[0];assert.ok(Array.isArray(play.tasks)&&object(play.tasks[0]));const task=play.tasks[0];assert.equal(task.no_log,true);const args=task[c.fqcn];assert.ok(object(args));assert.equal(args.access_key,refs['r.access_key']);const vars=readYaml(r.files['group_vars/all/main.yml']!).documents[0];assert.ok(vars===undefined||vars===null||object(vars));for(const name of ['reviewed_access','reviewed_secret','reviewed_session']){assert.equal(object(vars)&&Object.hasOwn(vars,name),false);assert.match(r.files['group_vars/all/main.yml']!,new RegExp('# '+name+': set in vault'));}assert.deepEqual(b.sanitizeSettings!(refs),refs);}
});
test('ordinary tokens, values, profile-only and non-AWS blueprints remain outside the exact credential rule',()=>{
 const ec2=moduleBlueprint(cases[0]!.fqcn),r=ec2.build(cases[0]!.values,'audit');assert.match(r.files['audit.yml']!,/client_token: SYNTHETIC_IDEMPOTENCY_ONLY/);assert.doesNotMatch(r.files['audit.yml']!,/no_log:/);assert.equal(r.files['AWS-CREDENTIALS.md'],undefined);
 const ssm=moduleBlueprint(cases[1]!.fqcn),plain=ssm.build({...cases[1]!.values,'r.profile':'reviewed-profile'},'audit');assert.match(plain.files['audit.yml']!,/Ordinary non-secret String value/);assert.doesNotMatch(plain.files['audit.yml']!,/no_log:/);
 for(const name of ['client_token','http_tokens','metadata_options.http_tokens','value','authentication.secret_key'])assert.equal(isAwsModuleCredential(cases[0]!.fqcn,name),false);
 const base:Blueprint={id:'test',label:'test',description:'Test-only non-AWS control',emits:[],inputs:[],build:()=>({files:{},findings:[]})};assert.equal(withAwsModuleCredentialSettings(base,'azure.azcollection.azure_rm_virtualmachine'),base);
 for(const name of AWS_MODULE_CREDENTIAL_ARGUMENTS){const values={['r.'+name]:'SYNTHETIC_LITERAL_CREDENTIAL','r.client_token':'ordinary'};const saved=scrubAwsModuleCredentialSettings(cases[0]!.fqcn,values);assert.equal(saved['r.'+name],undefined);assert.equal(values['r.'+name],'SYNTHETIC_LITERAL_CREDENTIAL');assert.equal(saved['r.client_token'],'ordinary');}
});

test('portable AWS module settings retain only exact simple reference names after generic secret stripping',()=>{
 const values={...refs,'r.password':'SYNTHETIC_PASSWORD','r.aws_secret_access_key':"{{ 'SYNTHETIC_LITERAL' }}",'r.nested.secret_key':'{{ nested_secret }}'};
 const stripped=stripSecrets(values as Json)as typeof values,restored=restoreAwsModuleCredentialReferences('mod_amazon_aws_ec2_instance',values,stripped);
 for(const[key,value]of Object.entries(refs))assert.equal(restored[key],value);
 for(const key of ['r.password','r.aws_secret_access_key','r.nested.secret_key'])assert.equal(restored[key],undefined);
 assert.equal(restoreAwsModuleCredentialReferences('mod_azure_azcollection_vm',values,stripped),stripped);
 assert.equal(values['r.password'],'SYNTHETIC_PASSWORD');
});
