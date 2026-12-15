/** Validate exact three downloaded CloudHSM GUI artifacts with cached tools; no plan/apply/SDK/cloud/downloads. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{resolve,join}from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{WORK_TMP,WORK_CACHE}from'./work.mjs';import{openZip}from'../src/core/zip.ts';
const source=resolve(process.argv[2]),report=JSON.parse(await readFile(join(source,'report.json'),'utf8')),out=join(source,'offline-validation'),cache=join(WORK_CACHE,'tf-plugin-cache'),tf=join(WORK_TMP,'terraform-cli/terraform.exe');await mkdir(out,{recursive:true});const empty=join(out,'empty-config'),config=join(out,'offline.tfrc');await writeFile(empty,'');await writeFile(config,`disable_checkpoint = true\nprovider_installation { filesystem_mirror { path = ${JSON.stringify(cache.replaceAll('\\','/'))} include = ["registry.terraform.io/hashicorp/aws"] } }\n`);
const env={...process.env};for(const key of Object.keys(env))if(/^TF_CLI_ARGS|^TF_TOKEN_|^AWS_ENDPOINT_URL|^AWS_PROFILE$|^AWS_DEFAULT_PROFILE$|^TF_PLUGIN_CACHE_DIR$/.test(key))delete env[key];Object.assign(env,{CHECKPOINT_DISABLE:'1',TF_IN_AUTOMATION:'1',TF_CLI_CONFIG_FILE:config,AWS_EC2_METADATA_DISABLED:'true',AWS_ACCESS_KEY_ID:'SYNTHETIC_OFFLINE',AWS_SECRET_ACCESS_KEY:'SYNTHETIC_OFFLINE',AWS_SESSION_TOKEN:'SYNTHETIC_OFFLINE',AWS_CONFIG_FILE:empty,AWS_SHARED_CREDENTIALS_FILE:empty,HTTP_PROXY:'http://127.0.0.1:9',HTTPS_PROXY:'http://127.0.0.1:9',ALL_PROXY:'http://127.0.0.1:9',NO_PROXY:''});
const native=[];
const validate=async(dir)=>{const run=args=>spawnSync(tf,['-chdir='+dir,...args],{env,encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024,windowsHide:true}),init=run(['init','-backend=false','-get=false','-upgrade=false','-input=false','-no-color','-plugin-dir='+cache]);await writeFile(join(dir,'init.log'),(init.stdout??'')+(init.stderr??''));assert.equal(init.status,0,init.stderr||init.stdout);const checked=run(['validate','-json']);await writeFile(join(dir,'validate.json'),checked.stdout);return JSON.parse(checked.stdout);};
for(const row of report.results){const raw=await readFile(row.file);assert.equal(createHash('sha256').update(raw).digest('hex'),row.sha256);const zip=openZip(new Uint8Array(raw)),dir=join(out,row.resource.replaceAll(/[^A-Za-z0-9_-]/g,'_'));await mkdir(dir,{recursive:true});if(row.engine==='terraform'){
 for(const file of zip.names.filter(n=>n.endsWith('.tf')))await writeFile(join(dir,file),await zip.text(file));const checked=await validate(dir);assert.equal(checked.valid,true,JSON.stringify(checked));row.providerValidation={provider:'hashicorp/aws',version:'6.74.0',valid:true,diagnostics:checked.diagnostics};

}else{const template=await zip.text('template.json');await writeFile(join(dir,'template.json'),template);native.push({type:row.type,template:join(dir,'template.json'),sha256:createHash('sha256').update(template).digest('hex')});}}
await writeFile(join(out,'native-inputs.json'),JSON.stringify(native));const python=join(out,'lint.py');await writeFile(python,String.raw`import hashlib,json,socket,sys
from pathlib import Path
def blocked(*a,**kw):raise AssertionError('Network forbidden in cached native lint')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
sys.path.insert(0,sys.argv[1])
from cfnlint import lint
from importlib.metadata import version
rows=json.loads(Path(sys.argv[2]).read_text());results=[]
for row in rows:
 text=Path(row['template']).read_text();assert hashlib.sha256(text.encode()).hexdigest()==row['sha256'];findings=lint(text,regions=['us-east-1']);assert not findings,[(f.rule.id,f.message)for f in findings];results.append(dict(**row,findings=0))
Path(sys.argv[3]).write_text(json.dumps(dict(version=version('cfn-lint'),results=results,network=False),indent=2));print('Cached native templates passed')
`);
const lintReport=join(out,'native-lint.json'),lint=spawnSync(process.env.ATK_TEST_PYTHON||'python',[python,join(WORK_TMP,'cfn-lint-check'),join(out,'native-inputs.json'),lintReport],{env,encoding:'utf8',timeout:30000,windowsHide:true});await writeFile(join(out,'native-lint.log'),(lint.stdout??'')+(lint.stderr??''));assert.ifError(lint.error);assert.equal(lint.status,0,lint.stderr||lint.stdout);const checked=JSON.parse(await readFile(lintReport,'utf8'));for(const row of report.results.filter(r=>r.engine==='cloudformation'))row.nativeLint={version:checked.version,...checked.results.find(r=>r.type===row.type)};
report.registryDownloads=false;report.planOrApply=false;report.awsCalls=0;await writeFile(join(source,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('Validated '+source);
