/** Validate actual exported config parser before SDK session creation; all synthetic. */
import{mkdtempSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import{AWS_APPFLOW_SERVICE as b}from'../src/cloud/aws-appflow-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{WORK_TMP}from'./work.mjs';
const work=mkdtempSync(join(WORK_TMP,'appflow-config-')),valid=[];
for(const region of ['us-east-1','us-west-2'])for(const object of ['Account','Contact','Opportunity'])for(const fields of ['Id','Name','Id,Name'])for(const format of ['JSON','CSV']){const result=b.build({...defaultValues(b),aws_region:region,name:'reviewed-export',account:'123456789012',profile:'approved-private-salesforce',instance:'https://approved.my.salesforce.com',bucket:'approved-flow-output',kms:'arn:aws:kms:'+region+':123456789012:key/12345678-abcd-4bcd-8bcd-123456789abc',object,fields,format});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'INSPECT.py'),result.files['INSPECT.py']);valid.push(JSON.parse(result.files['FLOW-CONFIG.json']));}
writeFileSync(join(work,'valid.json'),JSON.stringify(valid));writeFileSync(join(work,'test.py'),String.raw`import contextlib, copy, io, json, runpy, sys, types
from pathlib import Path
root=Path(__file__).resolve().parent
calls=0
def session(**kwargs):
 global calls
 calls+=1
 raise AssertionError('Unexpected SDK session')
boto=types.ModuleType('boto3');boto.Session=session
sys.modules['boto3']=boto
sys.modules['botocore']=types.ModuleType('botocore')
config=types.ModuleType('botocore.config');config.Config=object;sys.modules['botocore.config']=config
namespace=runpy.run_path(str(root/'INSPECT.py'))
valid=json.loads((root/'valid.json').read_text());path=root/'FLOW-CONFIG.json'
for c in valid:
 path.write_text(json.dumps(c))
 assert namespace['load_config'](path)==c
base=valid[0];bad=[]
for field,value in [('region','us-east-2'),('region','us-west-1'),('region','us-gov-west-1'),('region','['),('name',True),('name','../other'),('account',123456789012),('account','000000000000'),('profile','secret token'),('instance','https://user:pass@approved.my.salesforce.com'),('instance','https://approved.my.salesforce.com/path'),('object','All'),('fields',True),('fields',[]),('fields',['Id','Id']),('fields',['Email']),('bucket','bucket.with.dots'),('bucket','sthree-reserved-output'),('prefix','../all/'),('prefix','orders//'),('kms','alias/key'),('kms',base['kms'].replace('us-east-1','us-west-2')),('format','PARQUET'),('flowArn','arn:aws:appflow:us-east-1:000000000000:flow/other')]:
 c=copy.deepcopy(base);c[field]=value;bad.append(json.dumps(c))
c=copy.deepcopy(base);c['endpoint_url']='https://example.invalid';bad.append(json.dumps(c))
bad.extend([json.dumps(base)[:-1]+',"account":"123456789012"}',json.dumps(base)[:-1]+',"\u0061ccount":"123456789012"}',json.dumps(base).replace('"123456789012"','NaN',1),json.dumps(base)+' '*65536,'[]','null'])
for raw in bad:
 path.write_text(raw);sys.argv=['INSPECT.py'];failed=False
 with contextlib.redirect_stdout(io.StringIO()):
  try:runpy.run_path(str(root/'INSPECT.py'),run_name='__main__')
  except Exception:failed=True
 assert failed and calls==0,raw[:80]
print(str(len(valid))+' valid config variants/'+str(len(bad))+' rejected before SDK session; no AWS/SaaS calls')
`);const check=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',windowsHide:true});process.stdout.write((check.stdout||'')+(check.stderr||''));if(check.error)throw check.error;if(check.status!==0)throw Error('Inspect '+work);console.log(work);
