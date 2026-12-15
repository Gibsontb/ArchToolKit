/** Current two-reader declaration guards only; fake clients, no credentials or network. */
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {WORK_TMP} from './work.mjs';
import {AWS_DIRECTORY_DATA_SERVICE} from '../src/cloud/aws-directory-data-service.ts';
import {AWS_CONTROL_CATALOG_SERVICE} from '../src/cloud/aws-controlcatalog-service.ts';
import {defaultValues} from '../src/kit/blueprint.ts';
import {metadataAuthorizationFixture} from '../src/testing/metadata-authorization.ts';
const out=mkdtempSync(join(WORK_TMP,'metadata-authorization-'));
const cases=[['directory-data',AWS_DIRECTORY_DATA_SERVICE,'DIRECTORY-DATA-CONFIG.json','READ-DIRECTORY.py'],['control-catalog',AWS_CONTROL_CATALOG_SERVICE,'CATALOG-CONFIG.json','READ-CATALOG.py']];
for(const [service,blueprint,config,program] of cases){
 const built=blueprint.build({...defaultValues(blueprint),aws_region:'us-east-1',account:'123456789012',directory:'d-0123456789',approved:'true',endpoint_profile:'FIPS_ENDPOINTS',authorization_record:JSON.stringify(metadataAuthorizationFixture(service))});
 assert.deepEqual(built.findings,[]);assert.ok(built.files[program],Object.keys(built.files).join(','));
 writeFileSync(join(out,service+'.py'),built.files[program]);writeFileSync(join(out,service+'.json'),built.files[config]);
}
writeFileSync(join(out,'test.py'),String.raw`import copy,hashlib,json,runpy,socket,sys,types
from pathlib import Path
root=Path(__file__).parent
def blocked(*args,**kwargs):raise AssertionError('Network or credentials forbidden')
socket.create_connection=blocked;socket.getaddrinfo=blocked;socket.socket.connect=blocked;socket.socket.connect_ex=blocked
boto=types.ModuleType('boto3');boto.Session=blocked;sys.modules['boto3']=boto
botocore=types.ModuleType('botocore');configmod=types.ModuleType('botocore.config');configmod.Config=lambda **kw:kw;sys.modules['botocore']=botocore;sys.modules['botocore.config']=configmod
results=[];calls=[];count=0
class Fake:
 def __init__(self,name):self.name=name
 def get_caller_identity(self):calls.append('sts.get_caller_identity');return {'Account':'123456789012','Arn':'arn:aws:iam::123456789012:role/Synthetic'}
 def describe_directories(self,**kw):calls.append('ds.describe_directories');return {'DirectoryDescriptions':[{'DirectoryId':'d-0123456789','Type':'MicrosoftAD','Stage':'Active','Name':'example.test','RegionsInfo':{'PrimaryRegion':'us-east-1'}}]}
 def describe_directory_data_access(self,**kw):calls.append('ds.describe_directory_data_access');return {'DataAccessStatus':'Enabled'}
 def list_users(self,**kw):calls.append('ds-data.list_users');return {'DirectoryId':'d-0123456789','Realm':'example.test','Users':[]}
 def list_controls(self,**kw):calls.append('controlcatalog.list_controls');return {'Controls':[]}
class Session:
 def client(self,name,**kw):calls.append('client:'+name);return Fake(name)
for service in ('directory-data','control-catalog'):
 m=runpy.run_path(str(root/(service+'.py')));c=json.loads((root/(service+'.json')).read_text());a=c['authorization']
 mutations=[{},dict(a,service='other'),dict(a,account='999999999999'),dict(a,region='us-west-2'),dict(a,v=True),dict(a,clientCrypto={'applicability':'FIPS_ENDPOINTS'}),dict(a,authorizationGranted=True)]
 mutations += [dict(a,classification=v) for v in ('CLASSIFIED','SECRET','TOP_SECRET','UNKNOWN','unclassified','')]
 mutations.append(dict(a,transfer=dict(a['transfer'],destinationBoundary='different-boundary')))
 for parent,child in [('clientCrypto','module'),('clientCrypto','mode'),('clientCrypto','validationRef'),('clientCrypto','authorityRef'),('approvedProduct','approvalRef'),('architecture','reason'),('dataOwner','reference'),('transfer','sourceBoundary'),('retention','disposal')]:
  bad=copy.deepcopy(a);del bad[parent][child];mutations.append(bad)
 for bad in mutations+[None]:
  modified=dict(c);modified['authorization']=bad;before=len(calls);count+=1
  try:m['collect'](modified,True,blocked)
  except ValueError:pass
  else:raise AssertionError('Invalid declaration accepted: '+repr(bad))
  assert len(calls)==before,'Invalid record made a client/API call'
 for raw in [json.dumps(c).replace('"v": 1','"v": 1, "v": 1'),json.dumps(c).replace('"region": "us-east-1"','"region": "us-east-1", "region": "us-east-1"',1)]:
  count+=1
  try:m['load'](raw)
  except ValueError:pass
  else:raise AssertionError('Duplicate config/record key accepted')
 for classification in ('UNCLASSIFIED','CUI'):
  valid=copy.deepcopy(c);valid['authorization']['classification']=classification;before=len(calls);r=m['collect'](valid,True,Session);e=r['authorizationEvidence'];count+=1
  assert e['record']==valid['authorization'];assert e['recordSha256']==hashlib.sha256(m['encoded'](valid['authorization'])).hexdigest()
  assert e['status']=='DECLARED_BOUNDARY_DECISIONS_ONLY' and e['independentlyVerified'] is False and e['authorizationGranted'] is False and e['endpointIsApproval'] is False
  assert r['operatorCryptoValidationProven'] is False
  results.append({'service':service,'classification':classification,'fakeCalls':calls[before:],'recordSha256':e['recordSha256'],'actualAuthorization':False})
 (root/(service+'-result.json')).write_text(json.dumps(r,indent=2)+'\n')
report={'cases':count,'services':2,'network':False,'realAwsCalls':0,'credentialsLoaded':False,'apiResponses':'minimal fake clients, not endpoint/SDK qualification','results':results}
(root/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
`);
const p=spawnSync(process.env.PYTHON||'python',[join(out,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true'}});
process.stdout.write(p.stdout||'');process.stderr.write(p.stderr||'');assert.ifError(p.error);assert.equal(p.status,0,'Current metadata decision guards failed: '+out);
const report=JSON.parse(readFileSync(join(out,'report.json'),'utf8'));report.programs=Object.fromEntries(cases.map(([service])=>[service,createHash('sha256').update(readFileSync(join(out,service+'.py'))).digest('hex')]));writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log('Saved '+out);
