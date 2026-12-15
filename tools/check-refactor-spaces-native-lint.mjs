/** Cached semantic lint of the exact three GUI ZIP templates; no AWS or schema downloads. */
import assert from'node:assert/strict';import{mkdtempSync,writeFileSync}from'node:fs';import{resolve,join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP,ROOT}from'./work.mjs';
assert.ok(process.argv[2],'Supply current GUI package directory');const at=process.argv.indexOf('--region'),region=at<0?'us-east-1':process.argv[at+1],names=process.argv.includes('--service-only')?['Service']:['Application','Service','Route'];const source=resolve(process.argv[2]),out=mkdtempSync(join(WORK_TMP,'refactor-native-lint-'));
writeFileSync(join(out,'test.py'),String.raw`import hashlib,json,socket,sys,zipfile
from pathlib import Path
def blocked(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
cache,source,out=map(Path,sys.argv[1:4]);region=sys.argv[4];names=json.loads(sys.argv[5]);sys.path.insert(0,str(cache))
from cfnlint import lint
import cfnlint
from importlib.metadata import version
results=[]
for name in names:
 p=source/(name+'.zip')
 with zipfile.ZipFile(p)as z:
  raw=z.read('template.json');manifest=json.loads(z.read('service-deployment.json'));resource=json.loads(raw)['Resources']['Service'];assert resource['Type']=='AWS::RefactorSpaces::'+name;assert manifest['region']==region
 matches=lint(raw.decode(),regions=[region]);assert not matches,[(m.rule.id,m.message)for m in matches]
 results.append({'package':str(p),'templateSha256':hashlib.sha256(raw).hexdigest(),'resource':resource['Type'],'findings':0})
v=json.loads((cache/'cfnlint/data/schemas/version.json').read_text())
report={'tool':'cfn-lint','version':version('cfn-lint'),'selectedSchemaVersion':v,'schemaCache':str(cache),'region':region,'network':False,'deploymentPerformed':False,'packages':results}
(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
`);
const p=spawnSync(process.env.PYTHON||'python',[join(out,'test.py'),process.env.CFN_LINT_SITE||join(ROOT,'.work/tmp/cfn-lint-check'),source,out,region,JSON.stringify(names)],{encoding:'utf8'});process.stdout.write(p.stdout||'');process.stderr.write(p.stderr||'');assert.ifError(p.error);assert.equal(p.status,0,'Current native exports semantic lint failed: '+out);console.log('Saved '+out);
