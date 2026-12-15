/** Actual pages share one stored estate without overwriting it or independent TCO rates. */
import {createRequire} from 'node:module';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
import {estateWorkbook} from '../src/testing/estate-fixture.ts';
import {importRvToolsWorkbook} from '../src/vmware/rvtools.ts';
const {inventory}=await importRvToolsWorkbook(await estateWorkbook());
const baseIndex=process.argv.indexOf('--base'),live=baseIndex>=0;
const base=live?new URL(process.argv[baseIndex+1]).origin:'https://archtoolkit.test';
if(live&&!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Live smoke checks require a loopback server.');
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'module-isolation-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),web=path.resolve(ROOT,'web'),errors=[],external=[],missing=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==base){external.push(u.origin);return route.abort();}if(live)return route.continue();if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});const file=path.resolve(web,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{const ext=path.extname(file);return route.fulfill({body:await readFile(file),contentType:({'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'})[ext]||'application/octet-stream'});}catch{missing.push(u.pathname);return route.fulfill({status:404,body:'Missing local asset'});}});
 await page.goto(base+'/');
 const baseline=await page.evaluate(async value=>{const{storeInventory,readStoredInventoryFresh}=await import('/lib/kit/estate-store.js');if(!await storeInventory(value,[],'Synthetic module-isolation fixture'))throw Error('IndexedDB unavailable');localStorage.setItem('archtoolkit.estate-cost.tco.v1',JSON.stringify({'aws-vcpu-rate':'0.02','aws-ram-rate':'0.003','azure-vcpu-rate':'0.04'}));const stored=await readStoredInventoryFresh();return{inventory:JSON.stringify(stored.inventory),savedAt:stored.savedAt};},inventory);
 const results=[];
 for(const [name,root,title]of [['inventory','inventory-root','VMware Inventory'],['estate-cost','estate-cost-root','Cost Calculator'],['multicloud','step-1','Multi-Cloud Decision'],['multicloud#reports','multicloud-root','Multi-Cloud Migration'],['migration','migration-root','Application Migration'],['vcf-sizing','vcf-sizing-root','VCF 9.1 Sizing'],['vcf-spec','vcf-spec-root','VCF 9.1 Spec Builder'],['estate-cost','estate-cost-root','Cost Calculator']]){
  if(name.includes('#'))await page.goto(base+'/app/'+name.split('#')[0]+'.html#'+name.split('#')[1],{waitUntil:'networkidle'});
  else{await page.goto(base+'/index.html',{waitUntil:'networkidle'});await page.locator('a.tool-card[href="app/'+name+'.html"]').click();await page.waitForLoadState('networkidle');}
  await page.waitForFunction(id=>(document.getElementById(id)?.textContent.length||0)>50,root).catch(async error=>{await writeFile(path.join(out,'failure.json'),JSON.stringify({page:name,url:page.url(),root,errors,external,missing,body:(await page.locator('body').innerText()).slice(0,8000),completed:results},null,2)+'\n');console.error('Module diagnostic '+out);throw error;});
  assert.ok((await page.title()).includes(title));
  const current=await page.evaluate(async()=>{const{readStoredInventoryFresh}=await import('/lib/kit/estate-store.js');const s=await readStoredInventoryFresh();return{inventory:JSON.stringify(s.inventory),savedAt:s.savedAt,rates:JSON.parse(localStorage.getItem('archtoolkit.estate-cost.tco.v1'))};});
  assert.equal(current.inventory,baseline.inventory,name+' changed shared source inventory');assert.equal(current.savedAt,baseline.savedAt,name+' rewrote source estate');
  assert.equal(current.rates['aws-vcpu-rate'],'0.02');assert.equal(current.rates['aws-ram-rate'],'0.003');assert.equal(current.rates['azure-vcpu-rate'],'0.04');
  results.push({page:name,root,title:await page.title(),actualHomeCardClick:!name.includes('#'),estateUnchanged:true,independentRatesPreserved:true});
 }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(missing,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({actualPages:true,actualLoopbackServer:live,base,syntheticEstate:true,results,errors,external,missing,scope:'Page mounting and shared-source/independent-rate preservation; not complete module feature or live workflow qualification.'},null,2)+'\n');
 console.log('PASS module navigation and source/rate isolation '+out);
}finally{await browser.close();}
