/** Real SDK models and snapshot bytes/hash checks. Stubber plus explicit dummy credentials: no AWS. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_CLOUDDIRECTORY_SCHEMA_SERVICE as b} from '../src/cloud/aws-clouddirectory-schema-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'directory-schema-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-2']){
 const r=b.build({...defaultValues(b),aws_region,account:'123456789012',schema:'arn:aws:clouddirectory:'+aws_region+':123456789012:directory/Directory_1/schema/org/1',service_existing_customer:true,approved:'true'});if(r.findings.length)throw Error(JSON.stringify(r.findings));writeFileSync(join(work,'SCHEMA-SNAPSHOT.py'),r.files['SCHEMA-SNAPSHOT.py']);variants.push(JSON.parse(r.files['SCHEMA-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,hashlib,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());m=runpy.run_path(str(root/'SCHEMA-SNAPSHOT.py'));count=0;reports=[];regional={}
for c in variants:
    region=c['region'];session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False);regional[region]={n:session.client(n,config=cfg) for n in ('sts','clouddirectory')}
    assert regional[region]['clouddirectory'].meta.endpoint_url=='https://clouddirectory.'+region+'.amazonaws.com'
class Session:
    def client(self,name,config):
        assert config.region_name in regional and config.use_fips_endpoint is False
        return regional[config.region_name][name]
def run(original,scenario):
    global count
    c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};early=scenario in ('bad-region','bad-account','bad-approval','not-existing','bad-schema','foreign-schema','minor-input')
    if scenario=='bad-region':c['region']='us-west-1'
    if scenario=='bad-account':c['account']='123'
    if scenario=='bad-approval':c['approved']=False
    if scenario=='not-existing':c['existingCustomer']=False
    if scenario=='bad-schema':c['schema']='not-an-arn'
    if scenario=='foreign-schema':c['schema']=c['schema'].replace(c['account'],'000000000000')
    if scenario=='minor-input':c['schema']+='/minor'
    if not early:
        stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Reader/test','UserId':'MODELTEST'},{})
        if scenario not in ('owner','partition'):
            major=c['schema'];resolved=major if scenario=='major-only' else major+'/rev1';query={'SchemaArn':major}
            invalid_resolved=scenario in ('foreign-revision','other-family','extra-revision-path')
            if scenario=='foreign-revision':resolved=resolved.replace(c['account'],'000000000000')
            if scenario=='other-family':resolved=resolved.replace('/org/','/other/')
            if scenario=='extra-revision-path':resolved+='/extra'
            if scenario=='denied-version':stubs['clouddirectory'].add_client_error('get_applied_schema_version',service_error_code='AccessDeniedException',expected_params=query)
            else:
                stubs['clouddirectory'].add_response('get_applied_schema_version',{'AppliedSchemaArn':resolved},query)
                if not invalid_resolved:
                    document=' {"facets":{},"typedLinkFacets":{},"example":"é", "sourceSchemaArn":"unfollowed-reference"}\n'
                    invalid_document=scenario in ('bad-json','duplicate-key','nan','overflow','scalar','wrong-name','missing-document')
                    if scenario=='bad-json':document='{'
                    if scenario=='duplicate-key':document='{"facets":{},"facets":{}}'
                    if scenario=='nan':document='{"value":NaN}'
                    if scenario=='overflow':document='{"value":1e400}'
                    if scenario=='scalar':document='[]'
                    response={'Name':'other' if scenario=='wrong-name' else 'org',**({} if scenario=='missing-document' else {'Document':document})};read_query={'SchemaArn':resolved}
                    if scenario=='denied-document':stubs['clouddirectory'].add_client_error('get_schema_as_json',service_error_code='AccessDeniedException',expected_params=read_query)
                    else:
                        stubs['clouddirectory'].add_response('get_schema_as_json',response,read_query)
                        if not invalid_document:
                            stubs['clouddirectory'].add_response('get_applied_schema_version',{'AppliedSchemaArn':major+'/rev2' if scenario=='revision-race' else resolved},query)
                            if scenario!='revision-race':
                                second={**response,'Document':document+' ' if scenario=='content-race' else document}
                                stubs['clouddirectory'].add_response('get_schema_as_json',second,read_query)
                                if scenario!='content-race':stubs['clouddirectory'].add_response('get_applied_schema_version',{'AppliedSchemaArn':major+'/rev2' if scenario=='late-revision-race' else resolved},query)
    for stub in stubs.values():stub.activate()
    successful=scenario in ('valid','major-only')
    try:
        try:metadata,document=m['collect'](c,Session())
        except Exception:
            if successful:raise
        else:
            assert successful,scenario+' should fail';assert metadata['requestedMajorArn']==c['schema'] and metadata['resolvedAppliedArn']==resolved
            assert metadata['sha256']==hashlib.sha256(document.encode('utf8')).hexdigest() and metadata['utf8Bytes']==len(document.encode('utf8'))
            assert not metadata['atomicSnapshotOrCompleteHistoryProven'] and not metadata['directoryObjectBackupOrMigrationProven'];reports.append((metadata,document))
        for stub in stubs.values():stub.assert_no_pending_responses()
    finally:
        for stub in stubs.values():stub.deactivate()
    count+=1
for c in variants:
    for scenario in ('valid','major-only'):run(c,scenario)
for scenario in ('bad-region','bad-account','bad-approval','not-existing','bad-schema','foreign-schema','minor-input','owner','partition','foreign-revision','other-family','extra-revision-path','denied-version','bad-json','duplicate-key','nan','overflow','scalar','wrong-name','missing-document','denied-document','revision-race','content-race','late-revision-race'):run(variants[0],scenario)
for index,(metadata,document) in enumerate(reports):
    path=root/('snapshot-'+str(index));m['write_snapshot'](metadata,document,path);assert (path/'SCHEMA.json').read_bytes()==document.encode('utf8');assert json.loads((path/'SNAPSHOT.json').read_text())==metadata;assert '\n| account |' in (path/'SNAPSHOT.md').read_text()
    try:m['write_snapshot'](metadata,document,path)
    except FileExistsError:pass
    else:raise AssertionError('Overwrite allowed')
    bad_path=root/('bad-snapshot-'+str(index))
    try:m['write_snapshot'](metadata,document+'tampered',bad_path)
    except ValueError:pass
    else:raise AssertionError('Hash mismatch allowed')
    assert not bad_path.exists()
print(json.dumps({'sdk':botocore.__version__,'modelCases':count,'generatedConfigurations':len(variants),'snapshotSets':len(reports),'work':str(root)}))
`);
const run=spawnSync(process.env.PYTHON??'python',[join(work,'test.py')],{encoding:'utf8',env:process.env});process.stdout.write(run.stdout??'');process.stderr.write(run.stderr??'');if(run.status!==0)process.exit(run.status??1);
