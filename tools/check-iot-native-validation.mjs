/** Offline cfn-lint of original exported ZIPs; deduplicates only identical template bytes in the same region. */
import{mkdtempSync,writeFileSync,existsSync}from'node:fs';import{join,resolve}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{ROOT,WORK_TMP}from'./work.mjs';
const at=process.argv.indexOf('--input'),input=resolve(at>=0?process.argv[at+1]??'':join(WORK_TMP,'iot-product-browser-QbswKi'));assert.ok(at<0||process.argv[at+1],'--input needs the original ZIP directory');assert.ok(existsSync(input),'ZIP directory missing: '+input);
const deps=resolve(process.env.CFN_LINT_SITE||join(WORK_TMP,'cfn-lint-check'));assert.ok(existsSync(join(deps,'cfnlint')),'Install reviewed cfn-lint dependencies separately in a workspace directory; no automatic fetch is performed.');
const work=mkdtempSync(join(WORK_TMP,'native-export-lint-')),python=process.env.PYTHON||'python';
writeFileSync(join(work,'check.py'),String.raw`import hashlib,importlib.metadata,json,socket,sys,zipfile
from pathlib import Path
site,source,report_path=map(Path,sys.argv[1:4]);sys.path.insert(0,str(site.resolve()))
def blocked(*args,**kwargs):raise RuntimeError('Network is disabled for local CloudFormation lint')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
import cfnlint
from cfnlint.api import lint
from cfnlint.schema import PROVIDER_SCHEMA_MANAGER
manager=PROVIDER_SCHEMA_MANAGER
schema_root=Path(manager._providers_dir).parent
version_file=schema_root/'version.json'
schema_version=json.loads(version_file.read_text()) if version_file.exists() else None
packages=sorted(source.glob('*.zip'))
if not packages:raise ValueError('No original ZIP exports found')
results=[];validated={};resources={}
for package in packages:
 with zipfile.ZipFile(package) as archive:
  entry=archive.getinfo('template.json')
  if entry.file_size>16777216:raise ValueError('Template exceeds16MiB')
  template=archive.read(entry);manifest=json.loads(archive.read('service-deployment.json'))
 region=manifest.get('region');assert isinstance(region,str) and region,'Original manifest must specify region'
 document=json.loads(template);types=sorted({row['Type'] for row in document['Resources'].values()});template_hash=hashlib.sha256(template).hexdigest();key=(region,template_hash)
 result={'package':package.name,'packageSha256':hashlib.sha256(package.read_bytes()).hexdigest(),'templateSha256':template_hash,'region':region,'resourceTypes':types,'manifestResource':manifest.get('resource')}
 provider_file=Path(manager._providers_dir)/(region+'.json')
 provider_map=json.loads(provider_file.read_text()) if provider_file.exists() else {}
 for resource in types:resources[(region,resource)]={'region':region,'type':resource,'providerSchemaRevision':provider_map.get(resource)}
 if key in validated:
  original=validated[key];result.update(validationKind='reused-identical-template-bytes',reusedFrom=original['package'],matches=original['matches'],toolError=original.get('toolError'))
 else:
  result['validationKind']='actual-cfn-lint-run'
  try:
   matches=lint(template.decode('utf-8'),regions=[region])
   result['matches']=[{'rule':match.rule.id,'message':match.message,'line':getattr(match,'linenumber',None),'path':[str(item) for item in getattr(match,'path',[])]} for match in matches]
   result['toolError']=None
  except Exception as error:result.update(matches=[],toolError=type(error).__name__+': '+str(error))
  validated[key]=result
 results.append(result)
report={'tool':'cfn-lint','version':importlib.metadata.version('cfn-lint'),'networkDisabled':True,'deploymentPerformed':False,'originalExports':str(source.resolve()),'selectedSchemaVersion':schema_version,'selectedSchemaVersionFile':str(version_file.resolve()),'selectedProviderSchemas':str(Path(manager._providers_dir).resolve()),'selectedResourceSchemas':str(Path(manager._resources_dir).resolve()),'resourceSpecifications':list(resources.values()),'packages':results,'distinctActualLintRuns':len(validated),'sameByteReuses':len(results)-len(validated),'packagesWithFindings':sum(bool(row['matches']) or bool(row.get('toolError')) for row in results)}
report_path.write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps({key:report[key] for key in ('tool','version','selectedSchemaVersion','distinctActualLintRuns','sameByteReuses','packagesWithFindings')}))
for row in results:print(json.dumps({'package':row['package'],'validationKind':row['validationKind'],'rules':[match['rule'] for match in row['matches']],'toolError':row.get('toolError')}))
raise SystemExit(1 if report['packagesWithFindings'] else 0)
`);
const result=spawnSync(python,[join(work,'check.py'),deps,input,join(work,'report.json')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'},cwd:ROOT});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');console.log('Saved local semantic validation evidence '+join(work,'report.json'));assert.equal(result.status,0,'Offline cfn-lint reported findings or could not complete; see evidence report.');
