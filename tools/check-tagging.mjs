/** Real Tagging API SDK models and local report files. No AWS calls, tagging or resource changes. */
import {mkdtempSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {defaultValues} from '../src/kit/blueprint.ts';
import {AWS_TAGGING_SERVICE as b} from '../src/cloud/aws-tagging-service.ts';
import {WORK_TMP} from './work.mjs';
const work=mkdtempSync(join(WORK_TMP,'tagging-sdk-')),variants=[];
for(const aws_region of ['us-east-1','us-east-2','us-west-1','us-west-2'])for(const content of ['keys','values'])for(const filtered of [false,true]){
 const result=b.build({...defaultValues(b),aws_region,account:'123456789012',content,...(filtered?{types:'ec2:instance,s3:bucket',keys:'Environment'}:{}),approved:'true',values_approved:'true'});if(result.findings.length)throw Error(JSON.stringify(result.findings));writeFileSync(join(work,'TAGGING-REPORT.py'),result.files['TAGGING-REPORT.py']);variants.push(JSON.parse(result.files['TAGGING-CONFIG.json']));
}
writeFileSync(join(work,'VARIANTS.json'),JSON.stringify(variants));
writeFileSync(join(work,'test.py'),String.raw`import copy,csv,json,os,runpy,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).resolve().parent;variants=json.loads((root/'VARIANTS.json').read_text());module=runpy.run_path(str(root/'TAGGING-REPORT.py'));collect=module['collect'];write_report=module['write_report'];regional={};reports=[];count=0
for region in ('us-east-1','us-east-2','us-west-1','us-west-2'):
 session=boto3.Session(aws_access_key_id='MODEL_TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name=region);cfg=Config(region_name=region,use_fips_endpoint=False)
 regional[region]={n:session.client(n,config=cfg) for n in ('sts','resourcegroupstaggingapi')}
 assert regional[region]['sts'].meta.endpoint_url=='https://sts.'+region+'.amazonaws.com'
 assert regional[region]['resourcegroupstaggingapi'].meta.endpoint_url=='https://tagging.'+region+'.amazonaws.com'
class Session:
 def client(self,name,config):
  assert config.region_name in regional and config.use_fips_endpoint is False
  return regional[config.region_name][name]
def run(original,scenario):
 global count
 c=copy.deepcopy(original);stubs={n:Stubber(client) for n,client in regional[c['region']].items()};early=scenario in ('bad-region','bad-approval','values-not-approved','bad-filter')
 if scenario=='bad-region':c['region']='us-gov-west-1'
 if scenario=='bad-approval':c['approved']=False
 if scenario=='values-not-approved':c['content']='values';c['valuesApproved']=False
 if scenario=='bad-filter':c['types']=['ec2/instance']
 if not early:
  stubs['sts'].add_response('get_caller_identity',{'Account':'000000000000' if scenario=='owner' else c['account'],'Arn':('arn:aws-cn:' if scenario=='partition' else 'arn:aws:')+'sts::'+c['account']+':assumed-role/Inspector/session','UserId':'MODELTEST'},{})
  if scenario not in ('owner','partition'):
   args={'ResourcesPerPage':100,'IncludeComplianceDetails':False,**({'ResourceTypeFilters':c['types']} if c['types'] else {}),**({'TagFilters':[{'Key':key} for key in c['keys']]} if c['keys'] else {})}
   arn='arn:aws:ec2:'+c['region']+':'+c['account']+':instance/i-0123456789abcdef0';tags=[{'Key':'Environment','Value':'prod'},{'Key':'Secret','Value':'DO_NOT_RETAIN'}]
   if scenario=='global':arn='arn:aws:s3:::approved-bucket'
   if scenario=='foreign-account':arn=arn.replace(c['account'],'000000000000')
   if scenario=='foreign-region':arn=arn.replace(c['region'],'eu-west-1')
   if scenario=='foreign-partition':arn=arn.replace('arn:aws:','arn:aws-us-gov:')
   if scenario=='wrong-service':arn=arn.replace(':ec2:',':rds:')
   if scenario in ('empty-tags','missing-key'):tags=[]
   if scenario=='duplicate-tag':tags.append(copy.deepcopy(tags[0]))
   item={'ResourceARN':arn,'Tags':tags}
   if scenario=='denied':stubs['resourcegroupstaggingapi'].add_client_error('get_resources',service_error_code='AccessDeniedException',expected_params=args)
   elif scenario=='repeat-token':
    stubs['resourcegroupstaggingapi'].add_response('get_resources',{'ResourceTagMappingList':[],'PaginationToken':'repeat'},args)
    stubs['resourcegroupstaggingapi'].add_response('get_resources',{'ResourceTagMappingList':[],'PaginationToken':'repeat'},{**args,'PaginationToken':'repeat'})
   elif scenario in ('paged','duplicate','conflicting-duplicate','value-change'):
    stubs['resourcegroupstaggingapi'].add_response('get_resources',{'ResourceTagMappingList':[] if scenario=='paged' else [item],'PaginationToken':'second'},args)
    second=copy.deepcopy(item)
    if scenario=='conflicting-duplicate':second['Tags'].append({'Key':'Changed','Value':'yes'})
    if scenario=='value-change':second['Tags'][0]['Value']='different'
    stubs['resourcegroupstaggingapi'].add_response('get_resources',{'ResourceTagMappingList':[second]},{**args,'PaginationToken':'second'})
   else:stubs['resourcegroupstaggingapi'].add_response('get_resources',{'ResourceTagMappingList':[] if scenario=='empty' else [item]},args)
 for stub in stubs.values():stub.activate()
 passing=scenario in ('normal','global','empty','empty-tags','paged','duplicate') or scenario=='value-change' and c['content']=='keys'
 try:
  answer=collect(c,Session());assert passing,scenario+' unexpectedly passed'
  assert answer['completeEstateOrUntaggedCoverageProven'] is False and answer['hardwareSizingOrPriceProven'] is False
  assert answer['resourceCount']==(0 if scenario=='empty' else 1)
  if c['content']=='keys':assert 'DO_NOT_RETAIN' not in json.dumps(answer) and all('tags' not in row for row in answer['resources'])
  elif answer['resourceCount']:assert 'DO_NOT_RETAIN' in json.dumps(answer)
  if scenario=='global':assert answer['resources'][0]['arnRegion']=='' and answer['resources'][0]['arnAccount']==''
  reports.append(answer)
 except (ValueError,botocore.exceptions.ClientError):assert not passing,scenario+' unexpectedly failed'
 finally:
  for stub in stubs.values():stub.assert_no_pending_responses();stub.deactivate()
 count+=1
for scenario in ('normal','global','empty','empty-tags','paged','duplicate','conflicting-duplicate','repeat-token','denied','owner','partition','foreign-account','foreign-region','foreign-partition','duplicate-tag','bad-region','bad-approval','values-not-approved','bad-filter','value-change'):run(variants[0],scenario)
for scenario in ('normal','missing-key','wrong-service'):run(variants[1],scenario)
run(variants[2],'value-change')
for c in variants:run(c,'normal')
for i,report in enumerate(reports):
 directory=root/('report-'+str(i));write_report(report,directory)
 stored=json.loads((directory/'TAGGING-REPORT.json').read_text());assert stored['resourceCount']==report['resourceCount']
 with (directory/'TAGGED-RESOURCES.csv').open(newline='') as stream:
  rows=list(csv.DictReader(stream));assert len(rows)==report['resourceCount'];assert all(row['account']==report['account'] and row['queryRegion']==report['queryRegion'] for row in rows)
 markdown=(directory/'TAGGING-REPORT.md').read_text();assert markdown.startswith('# Tagged-resource coverage report\n')
 if report['content']=='keys':
  for name in ('TAGGING-REPORT.json','TAGGED-RESOURCES.csv','TAGGING-REPORT.md'):assert 'DO_NOT_RETAIN' not in (directory/name).read_text()
 before=(directory/'TAGGING-REPORT.json').read_bytes()
 try:write_report({**report,'resourceCount':999},directory);raise AssertionError('Output overwritten')
 except FileExistsError:pass
 assert (directory/'TAGGING-REPORT.json').read_bytes()==before
print(str(count)+' real SDK scope/model/redaction checks across '+str(len(variants))+' generated variants, '+str(len(reports))+' report sets/no-overwrite checks passed; no AWS calls')
`);
const checked=spawnSync(process.env.PYTHON_PATH||'python',[join(work,'test.py')],{encoding:'utf8',timeout:60000,windowsHide:true});process.stdout.write((checked.stdout||'')+(checked.stderr||''));if(checked.error)throw checked.error;if(checked.status!==0)throw Error('Tagging SDK '+work);console.log(work);
