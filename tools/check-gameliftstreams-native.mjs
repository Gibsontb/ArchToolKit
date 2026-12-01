/** Actual browser-to-native-package checks. All input names/accounts are synthetic; network is intercepted locally. */
import { createRequire } from 'node:module';
import { readFile, mkdtemp } from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import { ROOT, WORK_TMP } from './work.mjs';
import { openZip } from '../src/core/zip.ts';
import { defaultValues } from '../src/kit/blueprint.ts';
import { awsCloudFormationBuild } from '../src/cloud/aws-cloudformation-builds.ts';
import { STREAMS_US_PRIMARY_REGIONS, STREAMS_RUNTIMES, STREAMS_CLASSES } from '../src/cloud/aws-gameliftstreams-native.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'gameliftstreams-browser-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try {
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));
  if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep))return route.abort();
  try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}
 });
 const fixtures=[];
 for(const region of STREAMS_US_PRIMARY_REGIONS){
  for(const runtime of STREAMS_RUNTIMES)fixtures.push({region,type:'AWS::GameLiftStreams::Application',values:{Description:'Approved application',ApplicationSourceUri:'s3://approved-builds/release/',ExecutablePath:runtime.startsWith('UBUNTU')?'bin/application':'bin/application.exe',streams_runtime:runtime,streams_approved:'true'}});
  for(const [streamClass,tenancy]of Object.entries(STREAMS_CLASSES))fixtures.push({region,type:'AWS::GameLiftStreams::StreamGroup',values:{Description:'Approved capacity',StreamClass:streamClass,LocationConfigurations:JSON.stringify([{LocationName:region,AlwaysOnCapacity:0,MaximumCapacity:tenancy*2,TargetIdleCapacity:0}]),streams_approved:'true'}});
 }
 const configure=async(region,type,values)=>{
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+region);
  await page.getByLabel('Service',{exact:true}).selectOption('amazon-gamelift-streams');
  assert.equal(await page.getByLabel('Build with',{exact:true}).inputValue(),'cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:'+type);
  await page.locator('[data-input=streams_approved]').waitFor({state:'attached'});
  for(const [id,value]of Object.entries(values)){
   const input=page.locator('[data-input='+id+']');
   await input.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
   if(await input.evaluate(node=>node.tagName==='SELECT'))await input.selectOption(value);else await input.fill(value);
  }
  await page.locator('[data-control=generate]').click();
 };
 let count=0;
 for(const fixture of fixtures){
  await configure(fixture.region,fixture.type,fixture.values);
  const exportButton=page.getByRole('button',{name:'Export deployment package',exact:true});
  assert.equal(await exportButton.isEnabled(),true,fixture.type+' '+JSON.stringify(fixture));
  const pending=page.waitForEvent('download');await exportButton.click();const download=await pending;
  const file=path.join(out,String(++count).padStart(2,'0')+'.zip');await download.saveAs(file);
  const zip=await openZip(new Uint8Array(await readFile(file)));
  const blueprint=awsCloudFormationBuild(fixture.type);await blueprint.load();
  const expected=blueprint.build({...defaultValues(blueprint),aws_region:fixture.region,...fixture.values},'server');
  assert.deepEqual(expected.findings,[]);
  for(const [name,body]of Object.entries(expected.files))assert.equal(await zip.text(name),body,fixture.type+' '+name);
  assert.ok(zip.has('IMPLEMENTATION.md'));
  await page.locator('[data-input=Description]').fill('Changed capacity');
  assert.equal(await exportButton.isDisabled(),true,'Changed source must invalidate export');
 }
 for(const region of ['us-east-1','us-gov-west-1']){
  await configure(region,'AWS::GameLiftStreams::Application',fixtures[0].values);
  assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,region+' cannot be selected as a primary region');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: '+count+' exact native GUI packages, all generated runtime/class combinations in both US primary regions, source invalidation, and unsupported-primary rejection. Regional offering/quota is not established by generation.');
 console.log('Saved synthetic test packages to '+out);
} finally {await browser.close();}
