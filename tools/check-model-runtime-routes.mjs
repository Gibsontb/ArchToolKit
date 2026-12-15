/** Two actual prerequisite routes only; no model invocation or deployment generation. */
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
const cases=[
 {entry:'amazon-bedrock-runtime',parent:'amazon-bedrock',button:'Open Amazon Bedrock setup',blueprint:'aws_service_bedrock_inference',inputs:['role','model','mode']},
 {entry:'amazon-sagemaker-runtime',parent:'amazon-sagemaker-ai',button:'Open Amazon SageMaker AI setup',blueprint:'aws_service_sagemaker_endpoint',inputs:['role','image','artifact']},
].filter(item=>!process.argv.includes('--bedrock-only')||item.entry==='amazon-bedrock-runtime');
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'model-runtime-routes-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[],external=[],results=[],web=path.resolve(ROOT,'web');
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test'){external.push(url.origin);return route.abort();}const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 for(const fixture of cases){
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-east-1');
  await page.getByLabel('Service',{exact:true}).selectOption(fixture.entry);
  const compiledRoute=await page.evaluate(async id=>{const{AWS_RUNTIME_APIS}=await import('/lib/cloud/aws-runtime-apis.js');return AWS_RUNTIME_APIS[id];},fixture.entry);
  assert.equal(compiledRoute.setupService,fixture.parent);assert.equal(compiledRoute.setupEngine,'terraform');assert.equal(compiledRoute.setupBlueprint,fixture.blueprint);
  if(fixture.entry==='amazon-bedrock-runtime'){
   assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),'aws_service_bedrock_existing_role_client');
   assert.equal(await page.locator('[data-control=generate]').count(),1,'Bedrock Runtime exposes its own existing-role SDK client');
  }else assert.equal(await page.locator('[data-control=generate]').count(),0,'Runtime entry has no independent infrastructure form');
  await page.getByRole('button',{name:fixture.button,exact:true}).click();
  assert.equal(await page.getByLabel('Service',{exact:true}).inputValue(),fixture.parent);
  assert.equal(await page.getByLabel('Build with',{exact:true}).inputValue(),'terraform');
  assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),fixture.blueprint);
  for(const input of fixture.inputs)await page.locator('[data-input='+input+']').waitFor({state:'attached'});
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
  results.push({entry:fixture.entry,parent:fixture.parent,engine:'terraform',blueprint:fixture.blueprint,expectedInputs:fixture.inputs,independentRuntimeClient:fixture.entry==='amazon-bedrock-runtime',noGenerationOrExport:true});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({routes:results,realAwsCalls:0,modelInvocations:0,pageErrors:errors,externalRequests:external},null,2)+'\n');
 console.log('PASS '+cases.length+' actual bounded model-runtime routes '+out);
}finally{await browser.close();}
