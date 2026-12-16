// Bounded actual-interface settings persistence audit; no AWS requests.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import {ROOT,WORK_TMP} from './work.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'cognito-policy-save-')),web=path.resolve(ROOT,'web');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
try {
 const page=await browser.newPage({acceptDownloads:true});
 await page.route('**/*',async route=>{const u=new URL(route.request().url()),f=path.resolve(web,'.'+decodeURIComponent(u.pathname));if(u.hostname!=='archtoolkit.test'||!f.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(f),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing'});}});
 await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-east-1');
 await page.getByLabel('Service',{exact:true}).selectOption('amazon-cognito-identity-provider');
 await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
 await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_cognito_user_pool');
 const set=async(id,value)=>{const n=page.locator('[data-input="'+id+'"]');await n.evaluate(n=>{for(let p=n.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});if(await n.evaluate(n=>n.tagName==='SELECT'))await n.selectOption(value);else await n.fill(value);};
 const expected={'b.password_policy':'true','r.password_policy.minimum_length':'14','r.password_policy.password_history_size':'5'};
 for(const [id,v] of Object.entries(expected))await set(id,v);
 await page.locator('[data-control=settings-format]').selectOption('json');
 const pending=page.waitForEvent('download');await page.locator('[data-control=settings-save]').click();const download=await pending;
 const file=path.join(out,'settings.json');await download.saveAs(file);const saved=JSON.parse(await readFile(file,'utf8'));
 const result={expected,actual:Object.fromEntries(Object.keys(expected).map(k=>[k,saved.values[k]??null])),awsCalls:0,file};
 result.pass=Object.entries(expected).every(([k,v])=>saved.values[k]===v);
 if(result.pass){
  await page.reload();
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-cognito-identity-provider');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_cognito_user_pool');
  await page.locator('[data-control=settings-file]').setInputFiles(file);
  await page.waitForFunction(expected=>Object.entries(expected).every(([key,value])=>{const n=document.querySelector('[data-input="'+key+'"]');return n?.value===value;}),expected);
  result.reopened=true;
 }
 await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_cognito_user_pool_client');
 const units={'b.token_validity_units':'true','r.token_validity_units.access_token':'minutes','r.token_validity_units.id_token':'minutes','r.token_validity_units.refresh_token':'days'};
 for(const [id,v] of Object.entries(units))await set(id,v);
 await page.locator('[data-control=settings-format]').selectOption('json');
 const pendingUnits=page.waitForEvent('download');await page.locator('[data-control=settings-save]').click();
 const unitFile=path.join(out,'client-settings.json');await (await pendingUnits).saveAs(unitFile);
 const client=JSON.parse(await readFile(unitFile,'utf8'));
 result.client={expected:units,actual:Object.fromEntries(Object.keys(units).map(k=>[k,client.values[k]??null])),pass:Object.entries(units).every(([k,v])=>client.values[k]===v)};
 if(result.client.pass){
  await set('r.token_validity_units.access_token','hours');await page.locator('[data-control=settings-file]').setInputFiles(unitFile);
  await page.waitForFunction(expected=>Object.entries(expected).every(([key,value])=>document.querySelector('[data-input="'+key+'"]')?.value===value),units);
  result.client.reopened=true;
 }
 await writeFile(path.join(out,'report.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({out,...result}));
 assert.equal(result.pass&&result.reopened&&result.client.pass&&result.client.reopened,true,'Saved public policies and units must survive supported reopen');
}finally{await browser.close();}
