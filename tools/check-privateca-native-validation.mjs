/** Offline lint of exact four downloaded native ZIPs; no deployment or customer-record operations. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{spawnSync}from'node:child_process';import{join,resolve}from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';import{openZip}from'../src/core/zip.ts';import{WORK_TMP}from'./work.mjs';
const dir=resolve(process.argv[2]),report=JSON.parse(await readFile(join(dir,'report.json'),'utf8')),out=join(dir,'offline-validation');assert.equal(report.results.length,4);await mkdir(out,{recursive:true});const rows=[];for(const r of report.results){const raw=await readFile(r.file);assert.equal(createHash('sha256').update(raw).digest('hex'),r.sha256);const zip=openZip(new Uint8Array(raw)),file=join(out,r.id+'.json');await writeFile(file,await zip.text('template.json'));rows.push({type:r.type,file,region:r.region});}await writeFile(join(out,'inputs.json'),JSON.stringify(rows));const script=join(out,'check.py');await writeFile(script,String.raw`import json,socket,sys
from pathlib import Path
def blocked(*a,**kw):raise AssertionError('No network allowed')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
sys.path.insert(0,sys.argv[1])
from cfnlint import lint
from importlib.metadata import version
results=[]
for row in json.loads(Path(sys.argv[2]).read_text()):
 findings=lint(Path(row['file']).read_text(),regions=[row['region']]);assert not findings,[(f.rule.id,f.message) for f in findings]
 results.append({'type':row['type'],'version':version('cfn-lint'),'findings':0})
Path(sys.argv[3]).write_text(json.dumps({'results':results,'network':False,'liveOperations':False},indent=2))
`);const child=spawnSync(process.env.ATK_TEST_PYTHON||'python',[script,join(WORK_TMP,'cfn-lint-check'),join(out,'inputs.json'),join(out,'report.json')],{encoding:'utf8',windowsHide:true,timeout:30000});await writeFile(join(out,'validation.log'),(child.stdout??'')+(child.stderr??''));assert.ifError(child.error);assert.equal(child.status,0,child.stderr||child.stdout);report.offlineValidation=JSON.parse(await readFile(join(out,'report.json'),'utf8'));await writeFile(join(dir,'report.json'),JSON.stringify(report,null,2));console.log(dir);
