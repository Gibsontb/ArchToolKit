/** Exact downloaded native lint and official collection-data/YAML validation; no Ansible CLI/API execution. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{resolve,join}from'node:path';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{openZip}from'../src/core/zip.ts';import{WORK_TMP}from'./work.mjs';import{ANSIBLE_SCHEMA_INDEX}from'../src/ansible/module-schema-index.ts';
const source=resolve(process.argv[2]),report=JSON.parse(await readFile(join(source,'report.json'),'utf8')),out=join(source,'offline-validation');await mkdir(out,{recursive:true});const native=[],ansible=[];for(const r of report.results){const raw=await readFile(r.file);assert.equal(createHash('sha256').update(raw).digest('hex'),r.sha256);const z=openZip(new Uint8Array(raw));if(r.engine==='cloudformation'){const file=join(out,r.resource.replaceAll(/[^A-Za-z0-9_-]/g,'_')+'.json');await writeFile(file,await z.text('template.json'));native.push({type:r.type,file});}else{const entry=ANSIBLE_SCHEMA_INDEX.modules[r.type],schema=JSON.parse(await readFile(resolve('web/data/ansible/community.aws',entry[0]+'.json'),'utf8'))[r.type];assert.equal(ANSIBLE_SCHEMA_INDEX.collections['community.aws'],'11.1.0');const play=join(out,'policy-validation.yml');await writeFile(play,await z.text('accessanalyzer_validate_policy_info.yml'));ansible.push({type:r.type,file:play,schema,collection:'11.1.0'});}}
await writeFile(join(out,'inputs.json'),JSON.stringify({native,ansible}));const script=join(out,'check.py');await writeFile(script,String.raw`import json,socket,sys
from pathlib import Path
def blocked(*a,**kw):raise AssertionError('No network allowed')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
sys.path.insert(0,sys.argv[1])
from cfnlint import lint
from importlib.metadata import version
import yaml
rows=json.loads(Path(sys.argv[2]).read_text());result={'native':[],'ansible':[],'ansibleCliRun':False,'network':False}
for row in rows['native']:
 findings=lint(Path(row['file']).read_text(),regions=['us-east-1']);assert not findings,[(f.rule.id,f.message) for f in findings];result['native'].append({'type':row['type'],'version':version('cfn-lint'),'findings':0})
for row in rows['ansible']:
 plays=yaml.safe_load(Path(row['file']).read_text());tasks=[t for p in plays for t in p.get('tasks',[])];matches=[t[row['type']] for t in tasks if row['type'] in t];assert len(matches)==1;args=matches[0];schema={r[0]:r for r in row['schema']['a']};assert set(args)<=set(schema)
 for key,spec in schema.items():
  if spec[2].startswith('r'):assert key in args
  if key in args and len(spec)>4 and spec[4]:
   vals=args[key] if isinstance(args[key],list) else [args[key]];assert all(v in spec[4] for v in vals)
 assert isinstance(args['policy'],dict);assert args['policy']['Version']=='2012-10-17';result['ansible'].append({'type':row['type'],'officialCollection':row['collection'],'yamlParsed':True,'moduleArgumentsValidated':True,'argumentKeys':sorted(args)})
Path(sys.argv[3]).write_text(json.dumps(result,indent=2))
`);const child=spawnSync(process.env.ATK_TEST_PYTHON||'python',[script,join(WORK_TMP,'cfn-lint-check'),join(out,'inputs.json'),join(out,'report.json')],{encoding:'utf8',timeout:30000,windowsHide:true});await writeFile(join(out,'validation.log'),(child.stdout??'')+(child.stderr??''));assert.ifError(child.error);assert.equal(child.status,0,child.stderr||child.stdout);report.offlineValidation=JSON.parse(await readFile(join(out,'report.json'),'utf8'));report.awsCalls=0;await writeFile(join(source,'report.json'),JSON.stringify(report,null,2));console.log(source);
