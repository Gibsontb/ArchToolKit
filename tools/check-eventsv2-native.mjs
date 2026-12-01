/** Local real-browser native exports. Synthetic accounts/configurations only; no AWS events/API calls. */
import{createRequire}from'node:module';import{readFile,mkdtemp}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{EVENTS_V2_US_REGIONS}from'../src/cloud/aws-eventsv2-native.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright'),out=await mkdtemp(path.join(WORK_TMP,'eventsv2-browser-'));
const fixtures=[],account='123456789012';
for(const region of EVENTS_V2_US_REGIONS){
 const busArn='arn:aws:events:'+region+':'+account+':event-busv2/approved/'+'a'.repeat(25),common={Name:'approved',events_approved:'true'};
 for(const days of [1,7,30,365])fixtures.push({region,type:'AWS::EventsV2::EventBus',values:{...common,events_retention_days:String(days)}});
 for(const state of ['STOPPED','RUNNING'])for(const start of ['LATEST','HORIZON','TIMESTAMP'])fixtures.push({region,type:'AWS::EventsV2::Subscriber',values:{...common,EventBusArn:busArn,InvokeConfiguration:JSON.stringify({TargetArn:'arn:aws:sqs:'+region+':'+account+':approved',RoleArn:'arn:aws:iam::'+account+':role/approved-delivery'}),State:state,StartingPosition:start==='LATEST'?'LATEST':'POINT_IN_TIME',...(start==='LATEST'?{}:{PointInTimeConfiguration:JSON.stringify({PointType:start,...(start==='TIMESTAMP'?{StartingPoint:1790000000}:{})})})}});
 const sources=[{AwsServiceEventsConfiguration:{AwsService:'aws.s3'}},{PartnerEventsConfiguration:{PartnerEventSourceArn:'arn:aws:events:'+region+'::event-source/aws.partner/approved/source'}},
  ...[{StaticTokenAuthConfiguration:{TokenHttpHeader:'X-Approved-Token'}},{BasicHttpAuthConfiguration:{}},{HmacAuthConfiguration:{Algorithm:'SHA256',Encoding:'HEX',SignatureHttpHeader:'X-Signature',SignedMessageComposition:'BODY'}}].map(auth=>({WebhookEventsConfiguration:{AuthConfiguration:auth,RoleArn:'arn:aws:iam::'+account+':role/approved-source'}}))];
 for(const configuration of sources)fixtures.push({region,type:'AWS::EventsV2::EventSource',values:{...common,EventBusArn:busArn,Configuration:JSON.stringify(configuration)}});
 fixtures.push({region,type:'AWS::EventsV2::ResourcePolicy',values:{events_approved:'true',EventBusArn:busArn,PolicyDocument:JSON.stringify({Version:'2012-10-17',Statement:[{Effect:'Allow',Principal:{AWS:'arn:aws:iam::210987654321:root'},Action:'events:CreateSubscriber',Resource:busArn}]})}});
}
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const configure=async fixture=>{
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+fixture.region);
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-eventbridgev2');
  assert.equal(await page.getByLabel('Build with',{exact:true}).inputValue(),'cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:'+fixture.type);
  await page.locator('[data-input=events_approved]').waitFor({state:'attached'});
  if(fixture.type==='AWS::EventsV2::EventSource')assert.equal(await page.locator('[data-input=Details]').count(),0,'Generated webhook details must not be writable');
  for(const [id,value]of Object.entries(fixture.values)){
   const input=page.locator('[data-input='+id+']');await input.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
   if(await input.evaluate(node=>node.tagName==='SELECT'))await input.selectOption(value);else await input.fill(value);
  }
  await page.locator('[data-control=generate]').click();
 };
 let count=0;
 for(const fixture of fixtures){
  await configure(fixture);const button=page.getByRole('button',{name:'Export deployment package',exact:true});assert.equal(await button.isEnabled(),true,JSON.stringify(fixture));
  const waiting=page.waitForEvent('download');await button.click();const download=await waiting,file=path.join(out,String(++count).padStart(2,'0')+'.zip');await download.saveAs(file);
  const zip=await openZip(new Uint8Array(await readFile(file))),source=awsCloudFormationBuild(fixture.type);await source.load();const expected=source.build({...defaultValues(source),aws_region:fixture.region,...fixture.values},'server');assert.deepEqual(expected.findings,[]);
  for(const [name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,fixture.type+' '+name);
  assert.ok(zip.has('IMPLEMENTATION.md'));const resource=JSON.parse(await zip.text('template.json')).Resources.Service;assert.equal(resource.Type,fixture.type);
  await page.locator('[data-input=events_approved]').selectOption('false');assert.equal(await button.isDisabled(),true,'Changing approval invalidates the exact package');
 }
 for(const region of ['us-west-1','us-gov-west-1']){await configure({...fixtures[0],region});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,region+' not qualified for V2');}
 const webhook=fixtures.find(fixture=>fixture.type==='AWS::EventsV2::EventSource'&&fixture.values.Configuration.includes('WebhookEventsConfiguration'));
 const mixed=JSON.parse(webhook.values.Configuration);mixed.WebhookEventsConfiguration.AuthConfiguration.BasicHttpAuthConfiguration={};await configure({...webhook,values:{...webhook.values,Configuration:JSON.stringify(mixed)}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Mixed authentication types must block export');
 assert.deepEqual(errors,[]);console.log('PASS: '+count+' exact native GUI packages across all four V2 resources and three US regions, retention boundaries, both subscriber states/all starts, five source configurations, generated-details exclusion, mixed-auth rejection, invalidation and unsupported region rejection. No events or API calls sent.');console.log('Saved synthetic packages to '+out);
}finally{await browser.close();}
