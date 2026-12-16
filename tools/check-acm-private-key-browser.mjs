/** Focused actual raw ACM form regression; no AWS calls or key material. */
import{createRequire}from'node:module';import{readFile,mkdtemp,writeFile}from'node:fs/promises';
import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'acm-private-key-browser-')),web=path.resolve(ROOT,'web');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH,args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep)){external.push(url.origin);return route.abort();}try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.json':'application/json','.css':'text/css'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing file'});}});
 await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-east-1');
 await page.getByLabel('Service',{exact:true}).selectOption('aws-certificate-manager');
 await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
 await page.getByLabel('Service resource',{exact:true}).selectOption('res_aws_acm_certificate');
 const field=id=>page.locator('[data-input='+JSON.stringify(id)+']').first();
 async function fill(id,value){const n=field(id);await n.waitFor({state:'attached'});await n.evaluate(node=>{for(let p=node.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});await n.fill(String(value));}
 const generate=()=>page.locator('[data-control=generate]').click(),button=page.getByRole('button',{name:'Export deployment package',exact:true});
 await fill('r.certificate_body','var.reviewed_certificate');await fill('r.private_key_wo_version',1);
 const settings=[];
 for(const[value,retained]of[['SYNTHETIC_NOT_A_PRIVATE_KEY',false],['var.reviewed_private_key',true]]){
  await fill('r.private_key_wo',value);await generate();assert.equal(await button.isDisabled(),!retained);
  if(!retained)assert.ok(!(await page.locator('body').innerText()).includes(value));
  await page.locator('[data-control=settings-format]').selectOption('json');
  const pending=page.waitForEvent('download');await page.locator('[data-control=settings-save]').click();const download=await pending;
  const file=path.join(out,retained?'reference-settings.json':'literal-settings.json');await download.saveAs(file);
  assert.equal((await readFile(file,'utf8')).includes(value),retained);assert.equal(await field('r.private_key_wo').inputValue(),value);
  settings.push({file,retained,editingUnchanged:true});
 }
 await fill('r.private_key_wo_version','');await generate();assert.equal(await button.isDisabled(),true);
 await fill('r.private_key_wo_version',1);await generate();assert.equal(await button.isDisabled(),false);
 const pending=page.waitForEvent('download');await button.click();const download=await pending,file=path.join(out,'acm-write-only.zip');await download.saveAs(file);
 const bytes=await readFile(file),zip=openZip(new Uint8Array(bytes)),main=await zip.text('main.tf'),variables=await zip.text('variables.tf');
 assert.match(main,/private_key_wo\s+= var.reviewed_private_key/);assert.match(variables,/variable "reviewed_private_key"\s*\{[^}]*sensitive\s*= true/s);assert.doesNotMatch(variables,/default\s*=/);
 assert.ok(![...await Promise.all(zip.names.map(n=>zip.text(n)))].join('').includes('SYNTHETIC_NOT_A_PRIVATE_KEY'));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({status:'PASS',file,sha256:createHash('sha256').update(bytes).digest('hex'),settings,literalRejectedWithoutEcho:true,missingRotationBlocked:true,sensitiveVariableWithoutDefault:true,pageErrors:errors,externalRequests:external,liveAwsCalls:0},null,2));console.log(out);
}finally{await browser.close();}
