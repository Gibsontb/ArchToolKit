/** Exact actual ZIPs: cached TF4/native3 plus official collection-data/YAML validation; no plan/apply/Ansible CLI. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{join,resolve}from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{WORK_TMP,WORK_CACHE}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{addServicesFor}from'../src/cloud/add-service-catalog.ts';import{resourceBlueprint}from'../src/terraform/schema-blueprints.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{asRootModule}from'../src/terraform/layout.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{ANSIBLE_SCHEMA_INDEX}from'../src/ansible/module-schema-index.ts';
const source=resolve(process.argv[2]),report=JSON.parse(await readFile(join(source,'report.json'),'utf8')),tf=join(WORK_TMP,'terraform-cli/terraform.exe'),cache=join(WORK_CACHE,'tf-plugin-cache'),empty=join(source,'empty-config'),config=join(source,'offline.tfrc');await writeFile(empty,'');await writeFile(config,'disable_checkpoint = true\n');const env={...process.env};for(const k of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(k))delete env[k];Object.assign(env,{CHECKPOINT_DISABLE:'1',TF_IN_AUTOMATION:'1',TF_CLI_CONFIG_FILE:config,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE',AWS_SECRET_ACCESS_KEY:'SYNTHETIC_OFFLINE',AWS_SESSION_TOKEN:'SYNTHETIC_OFFLINE',AWS_CONFIG_FILE:empty,AWS_SHARED_CREDENTIALS_FILE:empty,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});const native=[],ansible=[];
for(const row of report.results){const bytes=await readFile(row.file);assert.equal(createHash('sha256').update(bytes).digest('hex'),row.sha256);const z=openZip(new Uint8Array(bytes)),id=row.resource.replaceAll(/[^A-Za-z0-9_-]/g,'_')+(row.variant?'-compat':''),dir=join(source,id);await mkdir(dir,{recursive:true});const b=row.engine==='terraform'?resourceBlueprint(row.type,'res'):row.engine==='cloudformation'?awsCloudFormationBuild(row.type):addServicesFor('aws').find(r=>r.id==='amazon-simple-queue-service').ansible.find(b=>b.id===row.resource);void b.inputs;if(row.engine==='cloudformation')await b.load();const built=b.build({...defaultValues(b),...row.values,...(row.engine==='terraform'?{'r.region':'us-east-1'}:{})},'this');assert.ok(!(built.findings??[]).some(f=>f.severity==='error'));const files=row.engine==='terraform'?asRootModule(built).files:built.files;for(const[n,t]of Object.entries(files))assert.equal(await z.text(n),t,'Current source '+id+':'+n);row.currentSourceAllFilesExact=true;
if(row.engine==='terraform'){for(const name of z.names.filter(n=>n.endsWith('.tf')))await writeFile(join(dir,name),await z.text(name));const run=args=>spawnSync(tf,['-chdir='+dir,...args],{env,encoding:'utf8',timeout:90000,maxBuffer:8388608,windowsHide:true}),init=run(['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color','-plugin-dir='+cache]);await writeFile(join(dir,'init.log'),(init.stdout??'')+(init.stderr??''));assert.equal(init.status,0,init.stderr||init.stdout);const checked=run(['validate','-json']);await writeFile(join(dir,'validate.json'),checked.stdout);const v=JSON.parse(checked.stdout);assert.equal(v.valid,true,JSON.stringify(v));row.providerValidation={version:'6.74.0',valid:true,diagnostics:v.diagnostics};}
else if(row.engine==='cloudformation'){await writeFile(join(dir,'template.json'),await z.text('template.json'));native.push({id,file:join(dir,'template.json')});}else{const fqcn='community.aws.sqs_queue',entry=ANSIBLE_SCHEMA_INDEX.modules[fqcn],schema=JSON.parse(await readFile(resolve('web/data/ansible/community.aws',entry[0]+'.json'),'utf8'))[fqcn];assert.equal(ANSIBLE_SCHEMA_INDEX.collections['community.aws'],'11.1.0');await writeFile(join(dir,'this.yml'),await z.text('this.yml'));ansible.push({id,file:join(dir,'this.yml'),schema});}}
await writeFile(join(source,'validation-inputs.json'),JSON.stringify({native,ansible}));const script=join(source,'validate-native-module.py');await writeFile(script,String.raw`import json,pathlib,re,socket,sys
def blocked(*a,**k):raise AssertionError('Network forbidden')
socket.socket.connect=blocked;socket.create_connection=blocked;socket.getaddrinfo=blocked
sys.path.insert(0,sys.argv[1]);from cfnlint import lint
from importlib.metadata import version
import yaml
source=pathlib.Path(sys.argv[2]);data=json.loads((source/'validation-inputs.json').read_text());result={'native':[],'ansible':[],'ansibleCliRun':False,'liveAwsCalls':0}
for row in data['native']:
    findings=lint(pathlib.Path(row['file']).read_text(),regions=['us-east-1']);assert not findings,[(f.rule.id,f.message)for f in findings];result['native'].append({'id':row['id'],'version':version('cfn-lint'),'diagnostics':[]})
def resolved(v,variables):
    if isinstance(v,str):
        m=re.fullmatch(r'\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}',v)
        return variables.get(m[1],v) if m else v
    return v
for row in data['ansible']:
    plays=yaml.safe_load(pathlib.Path(row['file']).read_text());found=[]
    for play in plays:
        for task in play.get('tasks',[]):
            if 'community.aws.sqs_queue' in task:found.append({k:resolved(v,play.get('vars',{}))for k,v in task['community.aws.sqs_queue'].items()})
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
    if 'redrive_policy' in args:assert isinstance(args['redrive_policy'],dict)
    result['ansible'].append({'id':row['id'],'collection':'community.aws11.1.0','yamlParser':version('PyYAML'),'moduleArgumentsValidated':True,'yamlParsed':True})
(source/'native-module-validation.json').write_text(json.dumps(result,indent=2))
`);const python=process.env.ATK_TEST_PYTHON??process.env.PYTHON_PATH;assert.ok(python,'Set reviewed Python');const checked=spawnSync(python,[script,resolve(WORK_TMP,'cfn-lint-check'),source],{env,encoding:'utf8',timeout:60000,maxBuffer:8388608,windowsHide:true});await writeFile(join(source,'native-module-validation.log'),(checked.stdout??'')+(checked.stderr??''));assert.equal(checked.status,0,checked.stderr||checked.stdout);report.offlineNativeAndModule=JSON.parse(await readFile(join(source,'native-module-validation.json'),'utf8'));report.registryDownloads=false;report.planOrApply=false;await writeFile(join(source,'report.json'),JSON.stringify(report,null,2));console.log('PASS '+source);
