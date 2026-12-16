import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{join,resolve}from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{ANSIBLE_SCHEMA_INDEX}from'../src/ansible/module-schema-index.ts';import{KINESIS_EXPERT_FIXTURES}from'../src/testing/aws-kinesis-expert-fixtures.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{moduleBlueprint}from'../src/ansible/module-blueprints.ts';import{defaultValues}from'../src/kit/blueprint.ts';
const source=resolve(process.argv[2]),report=JSON.parse(await readFile(join(source,'report.json'),'utf8')),native=[],ansible=[];
for(const row of report.results.filter(r=>r.engine!=='terraform')){const bytes=await readFile(row.file);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);const z=openZip(new Uint8Array(bytes)),dir=join(source,row.resource.replaceAll(/[^A-Za-z0-9_-]/g,'_'));await mkdir(dir,{recursive:true});const f=KINESIS_EXPERT_FIXTURES.find(f=>f.resource===row.resource),b=f.engine==='cloudformation'?awsCloudFormationBuild(f.type):moduleBlueprint(f.type);void b.inputs;if(f.engine==='cloudformation')await b.load();const built=b.build({...defaultValues(b),...f.values,...(process.env.KINESIS_LONG_RETENTION&&f.engine==='ansible'?{'r.retention_period':8760}:{})},f.engine==='ansible'?'kinesis_stream':'this');assert.ok(!(built.findings??[]).some(f=>f.severity==='error'));for(const[n,t]of Object.entries(built.files))assert.equal(await z.text(n),t,'source exact '+n);row.currentSourceAllFilesExact=true;
 if(f.engine==='cloudformation'){await writeFile(join(dir,'template.json'),await z.text('template.json'));native.push({id:f.type,file:join(dir,'template.json')});}else{const entry=ANSIBLE_SCHEMA_INDEX.modules[f.type],schema=JSON.parse(await readFile(resolve('web/data/ansible/community.aws',entry[0]+'.json'),'utf8'))[f.type];await writeFile(join(dir,'this.yml'),await z.text('kinesis_stream.yml'));ansible.push({id:f.type,file:join(dir,'this.yml'),schema});}}
await writeFile(join(source,'native-module-inputs.json'),JSON.stringify({native,ansible}));const script=join(source,'validate-native-module.py');await writeFile(script,String.raw`import json,pathlib,re,socket,sys
def blocked(*a,**k):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
sys.path.insert(0,sys.argv[1]);from cfnlint import lint
from importlib.metadata import version
import yaml
source=pathlib.Path(sys.argv[2]);data=json.loads((source/'native-module-inputs.json').read_text());result={'native':[],'ansible':[],'ansibleCliRun':False,'liveAwsCalls':0}
for row in data['native']:
 findings=lint(pathlib.Path(row['file']).read_text(),regions=['us-east-1']);assert not findings,[(f.rule.id,f.message)for f in findings];result['native'].append({'id':row['id'],'version':version('cfn-lint'),'diagnostics':[]})
for row in data['ansible']:
 plays=yaml.safe_load(pathlib.Path(row['file']).read_text());found=[]
 for play in plays:
  for task in play.get('tasks',[]):
   if row['id'] in task:found.append(task[row['id']])
 assert len(found)==1;args=found[0];schema={r[0]:r for r in row['schema']['a']};assert set(args)<=set(schema)
 for key,spec in schema.items():
  if spec[2].startswith('r'):assert key in args,key
  if key not in args:continue
  value=args[key]
  if isinstance(value,str) and value.startswith('{{'):continue
  kind=spec[1]
  if kind=='n':assert type(value)in(int,float),(key,value)
  elif kind=='b':assert type(value)is bool,(key,value)
  elif kind=='m':assert isinstance(value,dict),(key,value)
  elif kind=='s':assert isinstance(value,str),(key,value)
  if len(spec)>4 and spec[4]:assert value in spec[4],(key,value,spec[4])
 result['ansible'].append({'id':row['id'],'yamlParser':version('PyYAML'),'moduleArgumentsValidated':True})
(source/'native-module-validation.json').write_text(json.dumps(result,indent=2))
`);const python=process.env.ATK_TEST_PYTHON;assert.ok(python);const p=spawnSync(python,[script,resolve(WORK_TMP,'cfn-lint-check'),source],{encoding:'utf8',timeout:60000,windowsHide:true});await writeFile(join(source,'native-module-validation.log'),(p.stdout??'')+(p.stderr??''));assert.equal(p.status,0,p.stderr);report.offlineNativeAndModule=JSON.parse(await readFile(join(source,'native-module-validation.json'),'utf8'));await writeFile(join(source,'report.json'),JSON.stringify(report,null,2));console.log(source);


