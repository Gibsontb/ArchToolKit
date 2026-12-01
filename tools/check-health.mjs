/** Real Health SDK models + Stubber and local report files; no AWS calls or mutations. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_HEALTH_SERVICE as b} from '../src/cloud/aws-health-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'health-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2'])for(const statuses of ['open','upcoming','closed','open,upcoming,closed'])for(const categories of ['issue','scheduledChange','accountNotification','issue,scheduledChange,accountNotification']){
 const result=b.build({...defaultValues(b),aws_region,account:'123456789012',statuses,categories,services:categories==='issue'?'EC2,RDS':'',approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'HEALTH-REPORT.py'),result.files['HEALTH-REPORT.py']);variants.push(JSON.parse(result.files['HEALTH-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,csv,datetime,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());module=runpy.run_path(str(root/'HEALTH-REPORT.py'));collect=module['collect'];write_report=module['write_report'];reports=[];count=0
regional={}
for region in ('us-east-1','us-east-2'):
 session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False)
 regional[region]={n:session.client(n,config=cfg,**({'endpoint_url':'https://health.'+region+'.amazonaws.com'} if n=='health' else {})) for n in ('sts','health')}
 for n,client in regional[region].items():assert client.meta.endpoint_url=='https://'+n+'.'+region+'.amazonaws.com'
class Session:
 def client(self,name,config,**kw):
  assert config.region_name in regional and config.use_fips_endpoint is False
  assert kw==({'endpoint_url':'https://health.'+config.region_name+'.amazonaws.com'} if name=='health' else {})
  return regional[config.region_name][name]
def run(original,scenario):
 global count
 c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};early=scenario in ('bad-region','bad-approval','unsupported-category','empty-status')
 if scenario=='bad-region':c['region']='us-gov-west-1'
 if scenario=='bad-approval':c['approved']=False
 if scenario=='unsupported-category':c['categories']=['investigation']
 if scenario=='empty-status':c['statuses']=[]
 if scenario=='service-case':c['services']=['CodeBuild']
 if not early:
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario not in ('owner','partition'):
   args={'filter':{'eventStatusCodes':c['statuses'],'eventTypeCategories':c['categories'],**({'services':c['services']} if c['services'] else {})},'maxResults':100}
   event={'arn':'arn:aws:health:us-east-1::event/EC2/AWS_EC2_OPERATIONAL_ISSUE/abcd','service':'EC2','eventTypeCode':'AWS_EC2_OPERATIONAL_ISSUE','eventTypeCategory':c['categories'][0],'region':'us-east-1','statusCode':c['statuses'][0],'eventScopeCode':'ACCOUNT_SPECIFIC','startTime':datetime.datetime(2026,11,25,tzinfo=datetime.timezone.utc),'lastUpdatedTime':datetime.datetime(2026,11,25,tzinfo=datetime.timezone.utc)}
   if scenario=='foreign-arn':event['arn']=event['arn'].replace('arn:aws:','arn:aws-us-gov:')
   if scenario=='unknown-scope':event['eventScopeCode']='NONE'
   if scenario=='bad-type':event['eventTypeCode']='BAD|TYPE'
   if scenario=='service-case':event['service']='CodeBuild';event['eventTypeCode']='AWS_CodeBuild-type_01'
   if scenario=='naive-date':event['startTime']=datetime.datetime(2026,11,25)
   if scenario=='wrong-service':event['service']='S3'
   if scenario=='wrong-status':event['statusCode']='closed' if 'closed' not in c['statuses'] else 'open'
   if scenario=='public':event['eventScopeCode']='PUBLIC';event['region']='global'
   if scenario in ('subscription','denied'):stubs['health'].add_client_error('describe_events',service_error_code='SubscriptionRequiredException' if scenario=='subscription' else 'AccessDeniedException',expected_params=args)
   elif scenario=='repeat-token':
    stubs['health'].add_response('describe_events',{'events':[],'nextToken':'repeat'},args)
    stubs['health'].add_response('describe_events',{'events':[],'nextToken':'repeat'},{**args,'nextToken':'repeat'})
   elif scenario in ('paged','duplicate','conflicting-duplicate'):
    stubs['health'].add_response('describe_events',{'events':[] if scenario=='paged' else [event],'nextToken':'second'},args)
    second=copy.deepcopy(event)
    if scenario=='conflicting-duplicate':second['lastUpdatedTime']+=datetime.timedelta(hours=1)
    stubs['health'].add_response('describe_events',{'events':[second]},{**args,'nextToken':'second'})
   else:stubs['health'].add_response('describe_events',{'events':[] if scenario=='empty' else [event]},args)
 for stub in stubs.values():stub.activate()
 passing=scenario in ('normal','empty','public','paged','duplicate','service-case')
 try:
  answer=collect(c,Session());assert passing,scenario+' unexpectedly passed';assert answer['readinessOrCompleteCoverageProven'] is False
  assert answer['eventCount']==(0 if scenario=='empty' else 1);assert answer['exactDuplicateSummariesIgnored']==(1 if scenario=='duplicate' else 0)
  reports.append(answer)
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
 count+=1
for scenario in ('normal','empty','public','paged','duplicate','conflicting-duplicate','repeat-token','subscription','denied','owner','partition','foreign-arn','unknown-scope','bad-type','naive-date','wrong-service','wrong-status','bad-region','bad-approval','unsupported-category','empty-status','service-case'):run(variants[0],scenario)
for c in variants:run(c,'normal')
for i,report in enumerate(reports):
 directory=root/('report-'+str(i));write_report(report,directory)
 assert json.loads((directory/'HEALTH-REPORT.json').read_text())['eventCount']==report['eventCount']
 with (directory/'HEALTH-EVENTS.csv').open(newline='') as stream:
  rows=list(csv.DictReader(stream));assert len(rows)==report['eventCount'];assert all(row['account']==report['account'] and row['controlRegion']==report['controlRegion'] for row in rows)
 markdown=(directory/'HEALTH-REPORT.md').read_text();assert markdown.startswith('# AWS Health event advisory report\n') and '\n| Service |' in markdown
 before=(directory/'HEALTH-REPORT.json').read_bytes()
 try:write_report({**report,'eventCount':999},directory);raise AssertionError('Existing output overwritten')
 except FileExistsError:pass
 assert (directory/'HEALTH-REPORT.json').read_bytes()==before
print(str(count)+' actual SDK scope/model/report checks across '+str(len(variants))+' generated query variants, plus '+str(len(reports))+' JSON/CSV/Markdown outputs/no-overwrite checks passed; no AWS calls')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Health SDK '+work);console.log(work);
