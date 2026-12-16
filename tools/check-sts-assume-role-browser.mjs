/** Compiled actual GUI, two bounded SDK exports and invalid-classification guard. No cloud calls. */
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {ROOT,WORK_TMP} from './work.mjs';
import {AWS_STS_ASSUME_ROLE_SERVICE} from '../src/cloud/aws-sts-assume-role-service.ts';
import {openZip} from '../src/core/zip.ts';
import {awsServiceDelivery} from '../src/cloud/aws-service-delivery.ts';

const fixture={sourcePrincipal:'arn:aws:sts::123456789012:assumed-role/SourceRole/ReviewedSource',targetRole:'arn:aws:iam::210987654321:role/reviewed/TargetRole',sessionName:'ReviewedTarget',duration:'900',mfaSerial:'',externalIdRequired:'false',dataClassification:'UNCLASSIFIED',receivingBoundary:'TEST boundary',retentionReference:'TEST retention',reviewRole:'TEST role owner',reviewDate:'2026-12-15',decisionReference:'TEST role-trust/permissions/MFA/transfer decision',reviewed:'true'};
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'sts-assume-role-browser-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[],external=[],results=[],web=path.resolve(ROOT,'web');
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname!=='archtoolkit.test'){external.push(u.origin);return route.abort();}const file=path.resolve(web,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const field=key=>page.locator('[data-input='+key+']');
 const set=async(key,value)=>{const n=field(key);try{await n.waitFor({state:'attached',timeout:5000});}catch(e){await writeFile(path.join(out,'failure-'+key+'.html'),await page.content());await writeFile(path.join(out,'failure-'+key+'.txt'),await page.locator('body').textContent());console.error(out);throw e;}if(await n.evaluate(e=>e.tagName==='SELECT'))await n.selectOption(String(value));else await n.fill(String(value));};
 const exportButton=()=>page.getByRole('button',{name:'Export deployment package',exact:true});
 for(const region of ['us-east-1','us-west-2']){
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+region);
  await page.getByLabel('Service',{exact:true}).selectOption('aws-security-token-service');
  await page.getByLabel('Account / project / site',{exact:true}).fill('210987654321');await page.getByLabel('Account / project / site',{exact:true}).press('Tab');
  await page.getByLabel('Build with',{exact:true}).selectOption('terraform');
  await page.getByLabel('Service resource',{exact:true}).selectOption(AWS_STS_ASSUME_ROLE_SERVICE.id);
  const values={...fixture,aws_region:region,dataClassification:region==='us-west-2'?'CUI':'UNCLASSIFIED'};
  for(const[key,value]of Object.entries(values))await set(key,value);
  await page.locator('[data-control=generate]').click();
  assert.equal(await exportButton().isDisabled(),false,(await page.locator('body').textContent()).slice(-3500));
  const pending=page.waitForEvent('download');await exportButton().click();const download=await pending;
  const filename='sts-assume-role-'+region+'.zip';await download.saveAs(path.join(out,filename));
  const zip=openZip(new Uint8Array(await readFile(path.join(out,filename)))),expected=AWS_STS_ASSUME_ROLE_SERVICE.build(values);
  assert.deepEqual(expected.findings,[]);
  for(const[name,content]of Object.entries(expected.files))assert.equal(await zip.text(name),content,region+':'+name);
  const manifest=JSON.parse(await zip.text('service-deployment.json'));
  assert.equal(manifest.resource,AWS_STS_ASSUME_ROLE_SERVICE.id);assert.equal(manifest.account,'210987654321');assert.equal(manifest.region,region);
  const implementation=await zip.text('IMPLEMENTATION.md');
  assert.equal(implementation,awsServiceDelivery({service:manifest.service,account:manifest.account,region:manifest.region,engine:'terraform',files:expected.files}));
  assert.match(implementation,/contains SDK or command-line procedures and no Terraform configuration/);
  assert.doesNotMatch(implementation,/terraform (?:init|validate|plan|apply|output|destroy)/i);
  assert.deepEqual([...manifest.files].sort(),[...Object.keys(expected.files),'IMPLEMENTATION.md'].sort());
  assert.equal(manifest.files.some(name=>/\.tf(?:\.json)?$/.test(name)),false);
  const receiptConfig=JSON.parse(await zip.text('ASSUME-ROLE-CONFIG.json'));assert.equal(receiptConfig.declaration.dataClassification,values.dataClassification);assert.equal(receiptConfig.declaration.receivingBoundary,values.receivingBoundary);assert.equal(receiptConfig.declaration.authorizationGranted,false);
  await set('decisionReference','Changed synthetic decision reference');assert.equal(await exportButton().isDisabled(),true);
  results.push({region,dataClassification:values.dataClassification,filename,exactFiles:Object.keys(expected.files),sdkOnlyImplementation:true,editInvalidates:true});
 }
 // A malformed saved/DOM declaration cannot bypass the generator's category validation.
 await field('dataClassification').evaluate(el=>{const option=document.createElement('option');option.value='SECRET';option.textContent='Unsupported synthetic classification';el.append(option);});
 await set('dataClassification','SECRET');await page.locator('[data-control=generate]').click();
 assert.equal(await exportButton().isDisabled(),true,'Unsupported payload classification must block export');
 assert.match(await page.locator('body').textContent(),/UNCLASSIFIED or CUI/);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({compiledAssetsOnly:true,actualGUI:true,cases:results,unsupportedClassificationBlocked:true,guardMechanism:'unsupported synthetic DOM/saved value injected into normal select then actual Generate',realAwsCalls:0,pageErrors:errors,externalRequests:external,posixFilesystemExecution:false},null,2)+'\n');
 console.log('PASS two source-exact STS AssumeRole SDK GUI exports and classification guard '+out);
}finally{await browser.close();}
