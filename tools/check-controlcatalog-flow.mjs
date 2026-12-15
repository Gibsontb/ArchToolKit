/** Focused exact-source Control Catalog GUI packages. Local files only; no AWS requests. */
// --project-only verifies one SDK-only service-project download without repeating the six export cases.
import{createRequire}from'node:module';import{mkdtemp,readFile,writeFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{AWS_CONTROL_CATALOG_SERVICE as build,CONTROL_CATALOG_OPERATIONS}from'../src/cloud/aws-controlcatalog-service.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{openZip}from'../src/core/zip.ts';
import{awsServiceDelivery}from'../src/cloud/aws-service-delivery.ts';
import{metadataAuthorizationFixture}from'../src/testing/metadata-authorization.ts';
const projectOnly=process.argv.includes('--project-only');
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright'),out=await mkdtemp(path.join(WORK_TMP,'controlcatalog-browser-'));
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
const control='arn:aws:controlcatalog:::control/abc123',domain='arn:aws:controlcatalog:::domain/domain1',objective='arn:aws:controlcatalog:::objective/objective1',common='arn:aws:controlcatalog:::common-control/common1';
try{
 const page=await browser.newPage(),errors=[],evidence=[];let projectEvidence=null;page.on('pageerror',error=>errors.push(error.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.hostname!=='archtoolkit.test')return route.abort();const file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const field=key=>page.locator('[data-input='+key+']');
 const set=async(key,value)=>{const node=field(key);if(await node.evaluate(element=>element.tagName==='SELECT'))await node.selectOption(String(value));else await node.fill(String(value));};
 for(const[operation]of projectOnly?[]:CONTROL_CATALOG_OPERATIONS){
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-west-2');await page.getByLabel('Service',{exact:true}).selectOption('aws-control-catalog');await page.getByLabel('Service resource',{exact:true}).selectOption(build.id);
  const values={...defaultValues(build),aws_region:'us-east-1',account:'123456789012',operation,approved:'true',authorization_record:JSON.stringify(metadataAuthorizationFixture('control-catalog'))};
  // Deliberately stale invalid saved values must not leak into another operation.
  if(operation==='GET'){await set('pages',0);await set('token','x'.repeat(1025));values.pages=0;values.token='x'.repeat(1025);}
  if(operation==='CONTROLS'){await set('operation','GET');await set('control','stale-invalid-control');values.control='stale-invalid-control';}
  await set('operation',operation);await set('aws_region',values.aws_region);await set('account',values.account);await set('approved','true');await set('authorization_record',values.authorization_record);
  if(operation!=='GET'){values.pages=2;await set('pages',2);}
  if(['GET','MAPPINGS'].includes(operation)){values.control=control;await set('control',control);}
  if(operation==='OBJECTIVES'){values.domain=domain;await set('domain',domain);}
  if(operation==='COMMON'){values.objective=objective;await set('objective',objective);}
  if(operation==='MAPPINGS'){values.common=common;values.mapping='FRAMEWORK';await set('common',common);await set('mapping','FRAMEWORK');}
  const visibility={pages:operation!=='GET',token:operation!=='GET',control:['GET','MAPPINGS'].includes(operation),domain:operation==='OBJECTIVES',objective:operation==='COMMON',common:operation==='MAPPINGS',mapping:operation==='MAPPINGS'};
  for(const[key,visible]of Object.entries(visibility))assert.equal(await field(key).isVisible(),visible,operation+' '+key+' visibility');
  const generate=page.locator('[data-control=generate]'),button=page.getByRole('button',{name:'Export deployment package',exact:true});await generate.click();assert.equal(await button.isDisabled(),false,operation+' generation failed');
  const pending=page.waitForEvent('download');await button.click();const download=await pending,file=path.join(out,operation+'.zip');await download.saveAs(file);const zip=openZip(new Uint8Array(await readFile(file))),expected=build.build(values);assert.deepEqual(expected.findings,[]);
  for(const[name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,operation+' '+name);
  const manifest=JSON.parse(await zip.text('service-deployment.json'));assert.equal(manifest.resource,build.id);assert.equal(manifest.account,values.account);assert.equal(manifest.region,'us-east-1','API region must override page seed');
  const guide=await zip.text('IMPLEMENTATION.md');assert.match(guide,/SDK or command-line procedures and no Terraform/);assert.doesNotMatch(guide,/terraform (init|plan|apply)/);assert.match(guide,/READ-CATALOG.py/);
  const invalidKey=operation==='GET'?'control':operation==='OBJECTIVES'?'domain':operation==='COMMON'?'objective':operation==='MAPPINGS'?'common':'pages';await set(invalidKey,invalidKey==='pages'?0:'invalid-active-arn');await generate.click();assert.equal(await button.isDisabled(),true,operation+' invalid active field retained export');await set(invalidKey,values[invalidKey]);await generate.click();assert.equal(await button.isDisabled(),false,operation+' did not recover valid generation');
  await set('approved','false');await generate.click();assert.equal(await button.isDisabled(),true,operation+' missing approval retained export');
  evidence.push({operation,zip:path.basename(file),exactFiles:Object.keys(expected.files),invalidKey,conditionalFields:visibility,manifestAccount:manifest.account,apiRegion:manifest.region});
 }
 if(projectOnly){
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region=us-west-2');await page.getByLabel('Service',{exact:true}).selectOption('aws-control-catalog');await page.getByLabel('Service resource',{exact:true}).selectOption(build.id);
  const values={...defaultValues(build),aws_region:'us-east-1',account:'123456789012',operation:'CONTROLS',pages:2,approved:'true',authorization_record:JSON.stringify(metadataAuthorizationFixture('control-catalog'))};
  for(const key of ['aws_region','account','operation','pages','approved','authorization_record'])await set(key,values[key]);
  await page.locator('[data-control=generate]').click();const add=page.getByRole('button',{name:'Add configured service to project',exact:true});assert.equal(await add.isDisabled(),false);await add.click();
  const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download service project',exact:true}).click();const download=await pending,file=path.join(out,'controlcatalog-service-project.zip');await download.saveAs(file);const zip=openZip(new Uint8Array(await readFile(file))),manifest=JSON.parse(await zip.text('service-project.json'));
  assert.equal(manifest.kind,'archtoolkit.service-project');assert.equal(manifest.version,1);assert.equal(manifest.services.length,1);const service=manifest.services[0];assert.equal(service.platform,'aws');assert.equal(service.account,values.account);assert.equal(service.region,'us-east-1');assert.equal(service.environment,'commercial');assert.equal(service.engine,'terraform');
  const prefix=service.id+'-'+service.platform+'/',expected=build.build(values);assert.deepEqual(expected.findings,[]);for(const[name,text]of Object.entries(expected.files))assert.equal(await zip.text(prefix+name),text,'project '+name);
  const implementation=awsServiceDelivery({service:service.service,region:service.region,account:service.account,engine:service.engine,files:expected.files});assert.equal(await zip.text(prefix+'IMPLEMENTATION.md'),implementation);assert.deepEqual([...service.files].sort(),[...Object.keys(expected.files),'IMPLEMENTATION.md'].sort());
  const readme=await zip.text('README.md');assert.match(readme,/each numbered service directory contains its own workflow/i);assert.match(readme,/SDK\/command-line packages have different execution steps/);assert.match(readme,/Exporting this project executes none of its workflows/);assert.doesNotMatch(readme,/terraform (init|plan|apply)/);
  projectEvidence={zip:path.basename(file),sourceFiles:Object.keys(expected.files),implementationExact:true,workflowFolder:prefix,account:service.account,apiRegion:service.region,sdkWorkflowReadme:true,exportsExecuteNone:true};
 }
 assert.deepEqual(errors,[]);await writeFile(path.join(out,'report.json'),JSON.stringify({sourceExactExports:evidence.length,cases:evidence,serviceProject:projectEvidence,noAwsRequests:true,pageErrors:errors},null,2)+'\n');
 console.log(projectOnly?'PASS: one SDK-only Control Catalog service-project download preserves every source artifact and exact IMPLEMENTATION.md, account/API region and workflow folder. Root README identifies SDK workflows and says exporting executes none. The six export cases were not repeated. No AWS requests.':'PASS: six actual Control Catalog operation exports match every source file; exact account/API region, conditional and stale hidden fields, invalid active inputs, approval rejection and SDK-only procedures pass. No AWS requests.');console.log('Saved synthetic packages '+out);
}finally{await browser.close();}
