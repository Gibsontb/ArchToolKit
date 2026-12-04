/** Two representative SAP/Refactor native routing exports; synthetic inputs, no AWS calls. */
import{createRequire}from'node:module';import{mkdtemp,readFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{withAwsServiceEligibility}from'../src/cloud/aws-service-eligibility.ts';
const account='123456789012',region='us-east-1';
const fixtures=[
 {service:'aws-systems-manager-for-sap',type:'AWS::SystemsManagerSAP::Application',values:{ApplicationId:'ApprovedHana',ApplicationType:'HANA',Instances:'["i-0123456789abcdef0"]',Sid:'HDB',SapInstanceNumber:'00'}},
 {service:'aws-migration-hub-refactor-spaces',type:'AWS::RefactorSpaces::Environment',restricted:true,values:{Name:'review-environment',Description:'Synthetic ongoing project',NetworkFabricType:'TRANSIT_GATEWAY'}}
];
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');const out=await mkdtemp(path.join(WORK_TMP,'sap-refactor-browser-'));const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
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
 const rejectRestricted=async()=>{assert.equal(await page.locator('[data-input=service_existing_customer]').count(),1);assert.equal(await page.locator('[data-input=service_existing_customer]').inputValue(),'false');await page.locator('[data-control=generate]').click();assert.equal(await exportButton().isDisabled(),true);assert.ok(await page.getByText('Verify that this AWS account already has access to the selected service.',{exact:true}).count());blocked++;};
 for(const[index,fixture]of fixtures.entries()){
  await selectResource(fixture.service,fixture.type);await fill(fixture.values);
  if(fixture.restricted){await rejectRestricted();await page.locator('[data-input=service_existing_customer]').selectOption('true');}else assert.equal(await page.locator('[data-input=service_existing_customer]').count(),0,fixture.type+' incorrectly inherited SSM closure');
  await page.locator('[data-control=generate]').click();await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(button=>button.textContent?.trim()==='Export deployment package'&&!button.disabled),{},{timeout:5000}).catch(async()=>{throw Error(JSON.stringify({type:fixture.type,errors,invalid:await page.locator('input,textarea,select').evaluateAll(nodes=>nodes.filter(node=>!node.checkValidity()).map(node=>({id:node.id,value:node.value,message:node.validationMessage}))),tail:(await page.locator('body').textContent()).slice(-2200)}));});assert.equal(await exportButton().isDisabled(),false,fixture.type+' failed generation');
  const pending=page.waitForEvent('download');await exportButton().click();const download=await pending,file=path.join(out,String(index)+'-'+fixture.type.split('::').at(-1)+'.zip');await download.saveAs(file);const zip=openZip(new Uint8Array(await readFile(file)));
  const source=awsCloudFormationBuild(fixture.type);assert.ok(source);await source.load();const expected=withAwsServiceEligibility(source).build({...fixture.values,...(fixture.restricted?{service_existing_customer:true}:{})},'native-sap-refactor');assert.ok(!expected.findings?.some(finding=>finding.severity==='error'),JSON.stringify(expected.findings));for(const[name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,fixture.type+'/'+name);
  const manifest=JSON.parse(await zip.text('service-deployment.json'));assert.equal(manifest.resource,'cfn:'+fixture.type);assert.equal(manifest.region,region);assert.equal(manifest.account,account);
  const template=JSON.parse(await zip.text('template.json')),resource=template.Resources.Service;assert.equal(resource.Type,fixture.type);assert.equal(resource.DeletionPolicy,'Retain');assert.equal(resource.UpdateReplacePolicy,'Retain');if(fixture.type==='AWS::SystemsManagerSAP::Application')assert.deepEqual(resource.Properties.Instances,['i-0123456789abcdef0']);
  exports++;
 }
 assert.equal(exports,2);assert.equal(blocked,1);assert.deepEqual(errors,[]);console.log('PASS: two source-exact native exports; SAP existing-instance registration independent of unrelated restrictions; Refactor Environment rejected without existing-customer approval and exported with approval. No AWS calls.');console.log('Saved synthetic packages '+out);
}finally{await browser.close();}
