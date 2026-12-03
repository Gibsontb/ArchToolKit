/** Actual Sources dropdown regression for identically named clusters in distinct vCenters. */
import{createRequire}from'node:module';import{readFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT}from'./work.mjs';import{estateWorkbook}from'../src/testing/estate-fixture.ts';import{importRvToolsWorkbook}from'../src/vmware/rvtools.ts';
const {inventory}=await importRvToolsWorkbook(await estateWorkbook());
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test')return route.abort();if(url.pathname==='/__fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 await page.goto('https://archtoolkit.test/__fixture');
 await page.evaluate(async inventory=>{const{storeInventory}=await import('/lib/kit/estate-store.js');const{savePlan,emptyPlan}=await import('/lib/multicloud/plan/store.js');await storeInventory(inventory,[],'Invented cluster fixture');const plan=emptyPlan('Cluster scope');plan.intake={scope:'Cluster01',includePoweredOff:true,mergeMode:'replace',appAttribute:'',envAttribute:'',ownerAttribute:''};await savePlan(plan);},inventory);
 await page.goto('https://archtoolkit.test/app/multicloud.html#sources');
 const select=page.locator('[data-control=estate-scope]');await select.waitFor();
 const choices=await select.locator('option').evaluateAll(options=>options.map(o=>({value:o.value,label:o.textContent})));
 assert.ok(choices.some(o=>o.value==='Cluster01'&&o.label.includes('all matching vCenters (saved scope)')));
 const scoped=choices.filter(o=>o.value.startsWith('cluster:')&&o.label.startsWith('Cluster Cluster01 — '));assert.equal(scoped.length,2);
 for(const choice of scoped){
  await select.selectOption(choice.value);await page.locator('[data-control=estate-load]').click();
  await page.waitForFunction(async value=>{const{loadPlan}=await import('/lib/multicloud/plan/store.js');const plan=await loadPlan();return plan?.intake?.scope===value&&plan.workloads.length>0&&plan.workloads.every(w=>w.sourceKey?.startsWith(decodeURIComponent(value.split(':')[1])+'|'));},choice.value);
  const plan=await page.evaluate(async()=>{const{loadPlan}=await import('/lib/multicloud/plan/store.js');return loadPlan();});
  assert.equal(new Set(plan.workloads.map(w=>w.sourceKey.split('|')[0])).size,1);
 }
 await page.evaluate(async()=>{const{loadPlan,savePlan}=await import('/lib/multicloud/plan/store.js');const plan=await loadPlan();await savePlan({...plan,intake:{...plan.intake,scope:'cluster:removed-vcenter:Cluster01'}});});
 await page.reload();await select.waitFor();assert.equal(await select.inputValue(),'cluster:removed-vcenter:Cluster01');assert.equal(await page.locator('[data-control=estate-load]').isDisabled(),true);
 await select.selectOption(scoped[0].value);assert.equal(await page.locator('[data-control=estate-load]').isDisabled(),false);
 assert.deepEqual(errors,[]);console.log('PASS: actual Sources dropdown separates same-name clusters by vCenter, labels legacy aggregate scopes, imports only the selected vCenter, and requires reselection for a vanished saved scope. No cloud operation runs.');
}finally{await browser.close();}
