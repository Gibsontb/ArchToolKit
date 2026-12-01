/** Full local browser flow: selected SaaS design -> scheduled wave -> downloaded execution kit. */
import { createRequire } from 'node:module';
import { readFile, mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ROOT, WORK_TMP } from './work.mjs';
import { buildE2e } from '../src/testing/multicloud-e2e.ts';
import { openZip } from '../src/core/zip.ts';
const fixture=await buildE2e();
const sourceMail=fixture.kit.manifest.items.filter(item=>item.id.startsWith('w:exch-'));
assert.equal(sourceMail.length,2);assert.ok(sourceMail.every(item=>item.wave>0));
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'saas-plan-browser-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try {
 const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.hostname!=='archtoolkit.test')return route.abort();
  if(url.pathname==='/__fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
  const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(web+path.sep))return route.abort();
  try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}
 });
 await page.goto('https://archtoolkit.test/__fixture');
 assert.equal(await page.evaluate(async plan=>{
  const {savePlan}=await import('/lib/multicloud/plan/store.js');return savePlan(plan);
 },fixture.plan),true);
 await page.goto('https://archtoolkit.test/app/multicloud.html#waves');
 const row=page.locator('[data-control=move-groups] tr').filter({hasText:'Mail'});
 await row.waitFor();
 assert.equal(await page.locator('.tab.active').first().getAttribute('data-tab'),'waves');
 assert.equal((await row.locator('td').allTextContents())[4],String(sourceMail[0].wave));
 await page.goto('https://archtoolkit.test/app/multicloud.html#execute:settings');
 await page.locator('[data-control=kit-generate]').click();
 const pending=page.waitForEvent('download');await page.locator('[data-control=kit-download]').click();
 const download=await pending,file=path.join(out,'execution-kit.zip');await download.saveAs(file);
 const zip=await openZip(new Uint8Array(await readFile(file)));
 const manifest=JSON.parse(await zip.text('migration/execute/manifest/items.json'));
 const mail=manifest.items.filter(item=>item.id.startsWith('w:exch-'));
 assert.equal(mail.length,2);
 for(const item of mail){assert.equal(item.path,'saas-exchange');assert.equal(item.script,'paths/m365/exchange.ps1');assert.ok(item.wave>0);assert.equal(item.wave,sourceMail.find(source=>source.id===item.id).wave);}
 assert.equal(await zip.text('migration/execute/paths/m365/exchange.ps1'),fixture.kit.files['paths/m365/exchange.ps1']);
 assert.equal(zip.names.filter(name=>name.startsWith('migration/execute/paths/m365/batches/')&&name.includes('exch-')).length,2);
 assert.deepEqual(errors,[]);
 console.log('PASS: actual migration waves pane shows the scheduled Mail group; actual execution settings downloads a two-mailbox SaaS kit with positive wave assignments and the exact M365 script. No mailbox/cloud operation runs.');
 console.log('Saved synthetic execution kit to '+out);
} finally {await browser.close();}
