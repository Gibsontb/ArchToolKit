/** Focused existing-native IoT product routing/eligibility exports; all resources synthetic, no AWS calls. */
import{createRequire}from'node:module';import{mkdtemp,readFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{withAwsServiceEligibility}from'../src/cloud/aws-service-eligibility.ts';
const account='123456789012',region='us-east-1',defender='aws-iot-device-defender',management='aws-iot-device-management';
const fixtures=[
 {service:defender,type:'AWS::IoT::AccountAuditConfiguration',values:{AccountId:account,RoleArn:'arn:aws:iam::123456789012:role/IoTAuditRole',AuditCheckConfigurations:'{"DeviceCertificateExpiringCheck":{"Enabled":true}}'}},
 {service:defender,type:'AWS::IoT::ScheduledAudit',values:{Frequency:'DAILY',TargetCheckNames:'["DEVICE_CERTIFICATE_EXPIRING_CHECK"]'}},
 {service:defender,type:'AWS::IoT::MitigationAction',values:{RoleArn:'arn:aws:iam::123456789012:role/IoTAuditRole',ActionParams:'{"PublishFindingToSnsParams":{"TopicArn":"arn:aws:sns:us-east-1:123456789012:IoTAuditFindings"}}'}},
 {service:defender,type:'AWS::IoT::SecurityProfile',detect:true,values:{SecurityProfileName:'ApprovedDetectProfile'}},
 {service:defender,type:'AWS::IoT::CustomMetric',detect:true,values:{MetricName:'batteryMetric',MetricType:'number'}},
 {service:defender,type:'AWS::IoT::Dimension',detect:true,values:{Name:'ApprovedTopics',Type:'TOPIC_FILTER',StringValues:'["device/+/status"]'}},
 {service:management,type:'AWS::IoT::Job',values:{JobId:'SyntheticReviewJob',Targets:'["arn:aws:iot:us-east-1:123456789012:thinggroup/ApprovedDevices"]',Document:'{"operation":"synthetic-review-only"}'}},
 {service:management,type:'AWS::IoT::JobTemplate',values:{JobTemplateId:'SyntheticReviewTemplate',Description:'Synthetic review only',Document:'{"operation":"synthetic-review-only"}'}},
];
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');const out=await mkdtemp(path.join(WORK_TMP,'iot-product-browser-'));const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
let exports=0,blocked=0;
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test')return route.abort();const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const selectResource=async(service,type)=>{
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+region);const accountInput=page.getByPlaceholder('Account, subscription, project or site reference',{exact:true});await accountInput.fill(account);await accountInput.press('Tab');await page.getByLabel('Service',{exact:true}).selectOption(service);
  const engine=page.getByLabel('Build with',{exact:true});if(await engine.inputValue()!=='cloudformation')await engine.selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:'+type);await page.locator('[data-control=generate]').waitFor();
 };
 const fill=async(values)=>{for(const[id,value]of Object.entries(values)){const field=page.locator('[data-input='+id+']');await field.waitFor({state:'attached'});await field.evaluate(element=>{for(let parent=element.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});if(await field.evaluate(element=>element.tagName==='SELECT'))await field.selectOption(String(value));else await field.fill(String(value));}};
 const exportButton=()=>page.getByRole('button',{name:'Export deployment package',exact:true});
 const rejectDetect=async()=>{assert.equal(await page.locator('[data-input=service_existing_customer]').count(),1);assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false');await page.locator('[data-control=generate]').click();assert.equal(await exportButton().isDisabled(),true);assert.ok(await page.getByText('Verify that this AWS account already has access to the selected service.',{exact:true}).count());blocked++;};
 for(const[index,fixture]of fixtures.entries()){
  await selectResource(fixture.service,fixture.type);await fill(fixture.values);
  if(fixture.detect){await rejectDetect();await page.locator('[data-input=service_existing_customer]').selectOption('true');}else assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,fixture.type+' incorrectly inherited Detect closure');
  await page.locator('[data-control=generate]').click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(button=>button.textContent?.trim()==='Export deployment package'&&!button.disabled),{},{timeout:5000}).catch(async()=>{throw Error(JSON.stringify({type:fixture.type,errors,invalid:await page.locator('input,textarea,select').evaluateAll(nodes=>nodes.filter(node=>!node.checkValidity()).map(node=>({id:node.id,value:node.value,message:node.validationMessage}))),tail:(await page.locator('body').textContent()).slice(-2200)}));});assert.equal(await exportButton().isDisabled(),false,fixture.type+' failed generation');
  const pending=page.waitForEvent('download');await exportButton().click();const download=await pending,file=path.join(out,String(index)+'-'+fixture.type.split('::').at(-1)+'.zip');await download.saveAs(file);const zip=openZip(new Uint8Array(await readFile(file)));
  const source=awsCloudFormationBuild(fixture.type);assert.ok(source);await source.load();const expected=withAwsServiceEligibility(source).build({...fixture.values,...(fixture.detect?{service_existing_customer:true}:{})},'native-iot');assert.ok(!expected.findings?.some(finding=>finding.severity==='error'),JSON.stringify(expected.findings));for(const[name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,fixture.type+'/'+name);
  const manifest=JSON.parse(await zip.text('service-deployment.json'));assert.equal(manifest.resource,'cfn:'+fixture.type);assert.equal(manifest.region,region);assert.equal(manifest.account,account);
  const template=JSON.parse(await zip.text('template.json')),resource=template.Resources.Service;assert.equal(resource.Type,fixture.type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');if(fixture.type==='AWS::IoT::AccountAuditConfiguration'){assert.equal(resource.Properties.AccountId,account);assert.equal(resource.Properties.RoleArn,fixture.values.RoleArn);}
  exports++;
 }
 await selectResource('aws-iot-core','AWS::IoT::CustomMetric');const coreOptions=await page.getByLabel('Service resource',{exact:true}).locator('option').evaluateAll(options=>options.map(option=>option.value));for(const fixture of fixtures)assert.ok(coreOptions.includes('cfn:'+fixture.type),fixture.type+' disappeared from IoT Core');
 for(const fixture of fixtures.filter(fixture=>fixture.detect)){await selectResource('aws-iot-core',fixture.type);await fill(fixture.values);await rejectDetect();}
 assert.equal(exports,8);assert.equal(blocked,6);assert.deepEqual(errors,[]);console.log('PASS:8distinct native IoT source-exact exports; Audit3 remain ungated, Detect3 reject then export after eligibility, Device Management Job/JobTemplate route correctly, IoT Core retains all8 and rejects all3 unapproved Detect builds. No AWS calls or remote device operations.');console.log('Saved synthetic packages '+out);
}finally{await browser.close();}
