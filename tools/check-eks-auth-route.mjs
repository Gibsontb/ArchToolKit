/** One actual runtime-entry navigation check. No generation, export or AWS calls. */
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'eks-auth-route-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[],external=[],web=path.resolve(ROOT,'web');
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test'){external.push(url.origin);return route.abort();}const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-east-1');
 await page.getByLabel('Service',{exact:true}).selectOption('amazon-eks-auth');
 assert.equal(await page.locator('[data-control=generate]').count(),0,'Runtime entry must not fabricate an independent infrastructure form');
 await page.getByRole('button',{name:/^Open Amazon Elastic Kubernetes Service(?: \(EKS\))? setup$/}).click();
 assert.equal(await page.getByLabel('Service',{exact:true}).inputValue(),'amazon-elastic-kubernetes-service');
 assert.equal(await page.getByLabel('Build with',{exact:true}).inputValue(),'terraform');
 assert.equal(await page.getByLabel('Service resource',{exact:true}).inputValue(),'aws_service_eks_pod_identity_s3');
 await page.locator('[data-input=cluster]').waitFor({state:'attached'});
 assert.equal(await page.locator('[data-input=service_account]').count(),1);
 assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({entry:'amazon-eks-auth',destination:'amazon-elastic-kubernetes-service',engine:'terraform',blueprint:'aws_service_eks_pod_identity_s3',existingClusterInputsPresent:true,noIndependentRuntimeForm:true,noGenerationOrExport:true,realAwsCalls:0,pageErrors:errors,externalRequests:external},null,2)+'\n');
 console.log('PASS actual EKS Auth Pod Identity navigation '+out);
}finally{await browser.close();}
