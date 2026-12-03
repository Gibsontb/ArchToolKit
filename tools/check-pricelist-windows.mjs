/** Focused Windows LI Price List -> production parser checks. Synthetic rates only; no network. */
import{mkdtempSync,readFileSync,readdirSync,writeFileSync}from'node:fs';import{join}from'node:path';import{spawnSync}from'node:child_process';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{AWS_PRICELIST_SERVICE as build}from'../src/cloud/aws-pricelist-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{parseAwsEc2RateObservation}from'../src/vmware/aws-price-observation.ts';
const work=mkdtempSync(join(WORK_TMP,'windows-pricelist-sdk-')),generated=build.build({...defaultValues(build),aws_region:'us-east-1',account:'123456789012',instance:'m5.large',platform:'WINDOWS_LI',hours:730,approved:'true'});assert.deepEqual(generated.findings,[]);writeFileSync(join(work,'QUOTE.py'),generated.files['QUOTE.py']);writeFileSync(join(work,'PRICE-CONFIG.json'),generated.files['PRICE-CONFIG.json']);
writeFileSync(join(work,'test.py'),String.raw`import copy,datetime,json,os,runpy,socket,sys
from pathlib import Path
if os.environ.get('AWS_SDK_SITE'):sys.path.insert(0,os.environ['AWS_SDK_SITE'])
import boto3,botocore
from botocore.config import Config
from botocore.stub import Stubber
root=Path(__file__).parent;m=runpy.run_path(str(root/'QUOTE.py'));base=json.loads((root/'PRICE-CONFIG.json').read_text());now=datetime.datetime(2026,12,3,tzinfo=datetime.timezone.utc);count=0

def deny(*args,**kwargs):raise AssertionError('Network forbidden')
socket.create_connection=deny;socket.socket.connect=deny;socket.getaddrinfo=deny
session=boto3.Session(aws_access_key_id='TEST_ONLY',aws_secret_access_key='NOT_A_CREDENTIAL',region_name='us-east-1');cfg=Config(region_name='us-east-1');sts=session.client('sts',config=cfg,endpoint_url='https://sts.us-east-1.amazonaws.com');pricing=session.client('pricing',config=cfg,endpoint_url='https://api.pricing.us-east-1.amazonaws.com')
class Session:
 def client(self,name,**kw):
  assert kw['endpoint_url']==('https://sts.us-east-1.amazonaws.com' if name=='sts' else 'https://api.pricing.us-east-1.amazonaws.com')
  assert kw['config'].region_name=='us-east-1' and kw['config'].use_fips_endpoint is False and kw['config'].retries['total_max_attempts']==1
  return sts if name=='sts' else pricing

def product(c,rate):
 sku='WINMODEL00000001';term=sku+'.TESTTERM01';dimension=term+'.TESTDIM001'
 return {'serviceCode':'AmazonEC2','version':'SYNTHETIC_NOT_VENDOR_PRICES','publicationDate':'2026-11-01T00:00:00Z','product':{'sku':sku,'productFamily':'Compute Instance','attributes':{'regionCode':c['region'],'location':'Invented region fixture','instanceType':'m5.large','operatingSystem':'Windows','tenancy':'Shared','preInstalledSw':'NA','capacitystatus':'Used','licenseModel':'No License required','operation':'RunInstances:0002','usagetype':'TEST_ONLY','vcpu':'2','memory':'8 GiB'}},'terms':{'OnDemand':{term:{'sku':sku,'effectiveDate':'2026-11-01T00:00:00Z','termAttributes':{},'priceDimensions':{dimension:{'rateCode':dimension,'unit':'Hrs','beginRange':'0','endRange':'Inf','appliesTo':[],'pricePerUnit':{'USD':rate}}}}}}}
for scenario,region in [('valid-east','us-east-1'),('valid-west','us-west-2'),('byol','us-east-1'),('sql','us-east-1'),('dedicated','us-east-1'),('license-label','us-east-1'),('ambiguous','us-east-1'),('no-match','us-east-1')]:
 count+=1;c=dict(base,region=region);item=product(c,'0.25' if region=='us-east-1' else '0.30');attributes=item['product']['attributes']
 if scenario=='byol':attributes['operation']='RunInstances:0800'
 if scenario=='sql':attributes['preInstalledSw']='SQL Std'
 if scenario=='dedicated':attributes['tenancy']='Dedicated'
 if scenario=='license-label':attributes['licenseModel']='Bring your own license'
 if scenario=='ambiguous':
  term=next(iter(item['terms']['OnDemand'].values()));dimension=next(iter(term['priceDimensions']));second=copy.deepcopy(term['priceDimensions'][dimension]);second['rateCode']=dimension+'ALT';second['pricePerUnit']['USD']='0.26';term['priceDimensions'][dimension+'ALT']=second
 filters=[{'Type':'TERM_MATCH','Field':key,'Value':value}for key,value in [('productFamily','Compute Instance'),('regionCode',region),('instanceType','m5.large'),('operatingSystem','Windows'),('tenancy','Shared'),('preInstalledSw','NA'),('capacitystatus','Used'),('licenseModel','No License required'),('operation','RunInstances:0002')]]
 a=Stubber(sts);b=Stubber(pricing);a.add_response('get_caller_identity',{'Account':c['account'],'Arn':'arn:aws:sts::123456789012:assumed-role/Test/Session','UserId':'TEST'},{});b.add_response('get_products',{'FormatVersion':'aws_v1','PriceList':[] if scenario=='no-match' else [json.dumps(item)]},{'ServiceCode':'AmazonEC2','FormatVersion':'aws_v1','MaxResults':100,'Filters':filters});a.activate();b.activate()
 try:
  try:report=m['collect'](c,True,Session(),now)
  except ValueError:assert scenario in ('byol','sql','dedicated','license-label')
  else:
   assert scenario not in ('byol','sql','dedicated','license-label');assert report['scope']=='EC2_WINDOWS_LICENSE_INCLUDED_BUNDLED_ONDEMAND_COMPUTE_LIST_PRICE_ONLY';assert report['windowsServerLicenseIncluded'] is True and report['sqlServerIncluded'] is False and report['defaultInstanceCpuConfiguration'] is True;m['write_report'](root/scenario,report)
  a.assert_no_pending_responses();b.assert_no_pending_responses()
 finally:a.deactivate();b.deactivate()
class NoClients:
 def client(self,*args,**kwargs):raise AssertionError('Clients constructed before scope/approval guard')
for bad,approved in [(dict(base,platform='WINDOWS_BYOL'),True),(dict(base,platform=['WINDOWS_LI']),True),(base,False)]:
 count+=1
 try:m['collect'](bad,approved,NoClients(),now)
 except ValueError:pass
 else:raise AssertionError('Invalid platform/approval accepted')
print(json.dumps({'cases':count,'sdk':botocore.__version__,'allPricesSynthetic':True,'network':False}))
`);
const result=spawnSync(process.env.PYTHON||'python',[join(work,'test.py')],{encoding:'utf8',env:{...process.env,AWS_EC2_METADATA_DISABLED:'true',AWS_ENDPOINT_URL:'https://must-not-be-used.invalid'}});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');assert.equal(result.status,0,'Windows Price List SDK checks failed: '+work);
let accepted=0,rejected=0;for(const name of readdirSync(work).filter(name=>/^(valid-|ambiguous$|no-match$)/.test(name))){const report=JSON.parse(readFileSync(join(work,name,'QUOTE.json'),'utf8'));if(name.startsWith('valid-')){const quote=parseAwsEc2RateObservation(report);assert.equal(quote.operatingSystem,'Windows');assert.equal(quote.windowsServerLicenseIncluded,true);assert.equal(quote.usdPerInstanceHour,name==='valid-east'?'0.25':'0.30');assert.equal(quote.reportHours,730);accepted++;}else{assert.throws(()=>parseAwsEc2RateObservation(report));rejected++;}}
assert.equal(accepted,2);assert.equal(rejected,2);console.log(JSON.stringify({productionParser:{acceptedWindowsReports:accepted,rejectedUnpricedOrAmbiguous:rejected},allPricesSynthetic:true}));console.log('Saved synthetic Windows quote evidence '+work);
