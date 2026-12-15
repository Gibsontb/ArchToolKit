/** Current bytes and one missing state-selection delta only; no old SDK/provider matrices. */
import{readFile,readdir,mkdtemp,writeFile}from'node:fs/promises';import{createHash}from'node:crypto';import{spawnSync}from'node:child_process';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{AWS_CHIME_MEETINGS_SERVICE}from'../src/cloud/aws-chime-meetings-service.ts';import{AWS_CLOUDDIRECTORY_SERVICE}from'../src/cloud/aws-clouddirectory-service.ts';import{AWS_CLOUDDIRECTORY_SCHEMA_SERVICE}from'../src/cloud/aws-clouddirectory-schema-service.ts';import{AWS_SECURITYIR_SERVICE}from'../src/cloud/aws-securityir-service.ts';import{AWS_SUSTAINABILITY_SERVICE}from'../src/cloud/aws-sustainability-service.ts';import{awsServiceDelivery}from'../src/cloud/aws-service-delivery.ts';import{SERVICE_ENTRY_GUIDANCE,setupRoutesForRegion}from'../src/cloud/service-entry-guidance.ts';import{addServicesFor}from'../src/cloud/add-service-catalog.ts';
const out=await mkdtemp(path.join(WORK_TMP,'five-finite-contracts-')),hash=text=>createHash('sha256').update(text).digest('hex');
const groups=[
 {id:'amazon-chime-sdk-meetings',dir:'nvOqZe',source:AWS_CHIME_MEETINGS_SERVICE,config:'MEETING-CONFIG.json',values:c=>({aws_region:c.region,account:c.account,meeting:c.meetingArn,media_region:c.mediaRegion,approved:String(c.approved)})},
 {id:'amazon-cloud-directory',dir:'6KDA15',source:AWS_CLOUDDIRECTORY_SERVICE,config:'DIRECTORY-CONFIG.json',values:c=>({aws_region:c.region,account:c.account,states:c.states.join(','),content:c.content,service_existing_customer:String(c.existingCustomer),approved:String(c.approved),names_approved:String(c.namesApproved)})},
 {id:'amazon-cloud-directory',dir:'g674OE',source:AWS_CLOUDDIRECTORY_SCHEMA_SERVICE,config:'SCHEMA-CONFIG.json',values:c=>({aws_region:c.region,account:c.account,schema:c.schema,service_existing_customer:String(c.existingCustomer),approved:String(c.approved)})},
 {id:'aws-security-incident-response',dir:'hFNRQM',source:AWS_SECURITYIR_SERVICE,config:'SECURITYIR-CONFIG.json',values:c=>({aws_region:c.region,account:c.account,approved:String(c.approved)})},
 {id:'aws-sustainability',dir:'XCUUqU',source:AWS_SUSTAINABILITY_SERVICE,config:'SUSTAINABILITY-CONFIG.json',values:c=>({aws_region:c.region,account:c.account,start:c.start,end:c.end,method:c.method,group:c.group,approved:String(c.approved)})},
];
const packages=[];
for(const group of groups){const dir=path.join(WORK_TMP,'aws-service-forms-'+group.dir);for(const name of(await readdir(dir)).filter(name=>name.endsWith('.zip')).sort()){
 const zipPath=path.join(dir,name),bytes=await readFile(zipPath),zip=openZip(new Uint8Array(bytes)),c=JSON.parse(await zip.text(group.config)),built=group.source.build(group.values(c),'finite-contract');assert.deepEqual(built.findings,[]);const files={};
 for(const[name,text]of Object.entries(built.files)){assert.equal(await zip.text(name),text,zipPath+'/'+name);files[name]=hash(text);}
 const manifest=JSON.parse(await zip.text('service-deployment.json'));assert.equal(manifest.region,c.region);assert.equal(manifest.account,c.account);assert.equal(manifest.resource,group.source.id);
 const implementation=awsServiceDelivery({service:manifest.service,region:c.region,account:c.account,engine:manifest.engine,files:built.files}),oldImplementation=await zip.text('IMPLEMENTATION.md');
 const withoutIndex=text=>text.replace(/## Included setup and procedures\n[\s\S]*?(?=## 1\. Prerequisites)/,'');assert.equal(withoutIndex(implementation),oldImplementation,zipPath+'/IMPLEMENTATION.md unexpected delta');
 const links=[...implementation.matchAll(/^- (?:Setup guide|Procedure|Build or configuration): \[[^\]]+\]\(([^)]+)\)$/gm)].map(match=>decodeURIComponent(match[1]));assert.deepEqual([...links].sort(),Object.keys(built.files).sort(),'Current guide must index exactly its current generated files');
 const currentDoc=path.join(out,group.source.id+'-'+name.replace(/\.zip$/,'.md'));await writeFile(currentDoc,implementation);files['IMPLEMENTATION.md']=hash(implementation);
 packages.push({service:group.id,builder:group.source.id,originalZip:zipPath,zipSha256:hash(bytes),currentGeneratedFiles:files,builderFilesSourceExact:true,manifestPlacementMatches:true,implementation:{oldSha256:hash(oldImplementation),currentSha256:hash(implementation),changed:true,onlyDelta:'Shared Included setup and procedures file index; remaining body identical',allCurrentLinksResolve:true,currentGeneratedDocument:currentDoc,notNewGuiExport:true}});
}}
const pairs=[['ENABLED','DISABLED'],['ENABLED','DELETED'],['DISABLED','DELETED']],pairConfigs=pairs.map(states=>{const b=AWS_CLOUDDIRECTORY_SERVICE.build({aws_region:'us-east-1',account:'123456789012',states:states.join(','),content:'identity',service_existing_customer:true,approved:'true',names_approved:'false'});assert.deepEqual(b.findings,[]);return JSON.parse(b.files['DIRECTORY-CONFIG.json']);});
const program=AWS_CLOUDDIRECTORY_SERVICE.build({aws_region:'us-east-1',account:'123456789012',states:'ENABLED',content:'identity',service_existing_customer:true,approved:'true',names_approved:'false'}).files['DIRECTORIES.py'];
await writeFile(path.join(out,'DIRECTORIES.py'),program);await writeFile(path.join(out,'pairs.json'),JSON.stringify(pairConfigs));
const python=String.raw`import datetime,json,sys,types,socket
from pathlib import Path
def denied(*args,**kwargs):raise RuntimeError('Network disabled')
socket.create_connection=denied;socket.getaddrinfo=denied;socket.socket.connect=denied;socket.socket.connect_ex=denied
boto=types.ModuleType('boto3');boto.Session=denied;sys.modules['boto3']=boto
botocore=types.ModuleType('botocore');config=types.ModuleType('botocore.config')
class Config:
 def __init__(self,**kwargs):self.__dict__.update(kwargs)
config.Config=Config;sys.modules['botocore']=botocore;sys.modules['botocore.config']=config
scope={'__name__':'local_delta_only'};exec(Path(sys.argv[1]).read_text(encoding='utf8'),scope)
results=[]
for c in json.loads(Path(sys.argv[2]).read_text()):
 calls=[]
 class Client:
  def get_caller_identity(self):calls.append('sts');return {'Account':c['account'],'Arn':'arn:aws:iam::'+c['account']+':role/LocalTest'}
  def list_directories(self,**query):
   state=query['state'];calls.append(state);return {'Directories':[{'DirectoryArn':'arn:aws:clouddirectory:'+c['region']+':'+c['account']+':directory/'+state,'State':state,'CreationDateTime':datetime.datetime(2025,1,1,tzinfo=datetime.timezone.utc),'Name':'MUST_NOT_BE_SAVED'}]}
 class Session:
  def client(self,name,config):assert name in ('sts','clouddirectory');return Client()
 result=scope['collect'](c,session=Session());assert calls==['sts']+c['states'];assert result['directoryCount']==2;assert sum(result['stateCounts'].values())==2;assert set(result['stateCounts'])==set(c['states']);assert 'MUST_NOT_BE_SAVED' not in json.dumps(result)
 results.append({'states':c['states'],'calls':calls,'directoryCount':2,'nameOmitted':True})
Path(sys.argv[3]).write_text(json.dumps({'scenarios':len(results),'realAwsCalls':0,'scope':'three missing pair subsets only; external clients stubbed','results':results},indent=2)+'\n')
`;
await writeFile(path.join(out,'pairs.py'),python);assert.ok(process.env.PYTHON,'Set PYTHON to the local bundled Python executable');const run=spawnSync(process.env.PYTHON,[path.join(out,'pairs.py'),path.join(out,'DIRECTORIES.py'),path.join(out,'pairs.json'),path.join(out,'pairs-report.json')],{encoding:'utf8',timeout:30000});assert.equal(run.status,0,run.stderr||run.stdout);
const fargate=SERVICE_ENTRY_GUIDANCE.aws['aws-fargate'],entry=addServicesFor('aws').find(row=>row.id==='aws-fargate');assert.equal(entry.entryGuidance.kind,'feature');assert.equal(entry.terraform.length+entry.native.length+entry.ansible.length,0);assert.equal(entry.setupAliasOf,undefined);assert.deepEqual(fargate.setups.map(route=>[route.service,route.blueprint]),[['amazon-elastic-container-service','aws_service_ecs_application'],['amazon-elastic-container-service','aws_service_ecs'],['amazon-elastic-kubernetes-service','res_aws_eks_fargate_profile']]);
const routes=['us-east-1','us-gov-west-1','cn-north-1'].map(region=>({region,routes:setupRoutesForRegion(fargate.setups,region)}));assert.deepEqual(routes.map(r=>r.routes.length),[3,2,3]);assert.ok(routes[1].routes.every(r=>r.service!=='amazon-elastic-kubernetes-service'));
const limitations=['No new SDK/provider matrix, actual AWS reads, deployment or owner operational acceptance.','Older SecurityIR, Sustainability and CloudDirectory inventory programs have repeated-token detection but no absolute page/row/read budget. This proof does not establish one.','Those older programs do not have the newer explicitly pinned/override-ignoring client configuration. This proof does not establish that stronger endpoint guarantee.','Reader labels define finite offered lanes; broader unsupported product APIs are not newly implemented or qualified.','Fargate is navigation only. Existing 3HKuM3 UI route evidence is reused; no independent package/provider qualification is fabricated.'];
const report={schemaVersion:1,packages:packages.length,services:[...new Set(packages.map(p=>p.service))],results:packages,cloudDirectoryPairs:JSON.parse(await readFile(path.join(out,'pairs-report.json'),'utf8')),fargate:{kind:'feature-navigation-only',message:fargate.message,reference:fargate.reference,routes,currentGuideSha256:hash(JSON.stringify(fargate)),sourceSha256:hash(await readFile(path.join(ROOT,'src/cloud/service-entry-guidance.ts'))),priorGuiRouteEvidence:'.work/tmp/aws-service-forms-3HKuM3',currentRouteAssertions:true},limitations,reviewRecordsChanged:false};await writeFile(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({out,packages:packages.length,pairScenarios:3,fargateRoutes:routes.map(r=>r.routes.length)}));
