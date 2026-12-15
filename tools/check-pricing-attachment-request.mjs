/** Pending or invalid requested pricing must never silently become an absent attachment. */
import {createRequire} from 'node:module';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'pricing-request-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[],external=[],web=path.resolve(ROOT,'web');
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test'){external.push(url.origin);return route.abort();}if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:'text/javascript'});}catch{return route.abort();}});
 await page.goto('https://archtoolkit.test/');
 await page.evaluate(async()=>{const{pricingEvidencePanel}=await import('/lib/ui/migration-utilities/pricing-evidence.js'),{captureReportAttachments}=await import('/lib/ui/migration-utilities/project-pricing.js');const panel=pricingEvidencePanel(()=>null);document.body.append(panel.element);const capture=captureReportAttachments(()=>panel.attached(),()=>false);const originalText=File.prototype.text;File.prototype.text=function(){return new Promise(resolve=>globalThis.releasePricing=resolve);};globalThis.requestFixture={panel,capture,originalText};});
 await page.locator('[data-control="report-pricing-file"]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{invalid')});
 const pending=await page.evaluate(async()=>{const f=globalThis.requestFixture;let selectionRejected=false,evidenceRejected=false;try{f.capture.assertCurrent();}catch{selectionRejected=true;}try{await f.panel.evidence();}catch{evidenceRejected=true;}return{requested:f.panel.attached(),selectionRejected,evidenceRejected};});
 assert.deepEqual(pending,{requested:true,selectionRejected:true,evidenceRejected:true});
 await page.evaluate(()=>{File.prototype.text=globalThis.requestFixture.originalText;globalThis.releasePricing('{invalid');});
 await page.waitForFunction(()=>document.querySelector('[data-control="report-pricing-status"]').textContent.length>0);
 assert.equal(await page.evaluate(()=>globalThis.requestFixture.panel.attached()),true);
 await page.getByRole('button',{name:'Clear pricing attachment',exact:true}).click();
 assert.equal(await page.evaluate(()=>globalThis.requestFixture.panel.attached()),false);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({pendingRequested:true,lateSelectionRejected:true,unreviewedEvidenceRejected:true,invalidStillRequested:true,explicitClearRestoresAbsent:true,network:false,errors},null,2)+'\n');
 console.log('PASS pricing requested-attachment guard '+out);
}finally{await browser.close();}
