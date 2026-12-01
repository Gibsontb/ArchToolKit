/** Render the production generator/stack code with synthetic service fixtures. */
import{createRequire}from'node:module';import{readFile,mkdtemp,writeFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{ROOT,WORK_TMP}from'./work.mjs';
const{chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright'),work=await mkdtemp(path.join(WORK_TMP,'provider-stack-flow-')),web=path.resolve(ROOT,'web');
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep))return route.abort();if(url.pathname==='/harness.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><link rel="stylesheet" href="/styles.css"></head><body></body></html>'});try{await route.fulfill({body:await readFile(file),contentType:{'.js':'application/javascript','.css':'text/css'}[path.extname(file)]||'text/plain'});}catch{await route.fulfill({status:404,body:'Missing local file'});}});
 for(const mode of ['ebs-asg','asg-ebs','ebs-ebs']){
  await page.goto('https://archtoolkit.test/harness.html');
  await page.evaluate(async mode=>{
   const[{mountGeneratorPage},{buildStack},{AWS_EBS_SERVICE:ebs},{AWS_AUTOSCALING_SERVICE:asg},{defaultValues}]=await Promise.all([import('/lib/ui/generator-page.js'),import('/lib/terraform/stack.js'),import('/lib/cloud/aws-ebs-service.js'),import('/lib/cloud/aws-autoscaling-service.js'),import('/lib/kit/blueprint.js')]);
   const disk=name=>({...ebs,id:name,label:name,inputs:[],build:()=>ebs.build({...defaultValues(ebs),aws_region:'us-east-1',name,subnet:'subnet-0123456789abcdef0'})});
   const group={...asg,inputs:[],build:()=>asg.build({...defaultValues(asg),aws_region:'us-east-1',name:'group',template:'lt-0123456789abcdef0',subnets:'subnet-0123456789abcdef0'})};
   const list=mode==='ebs-ebs'?[disk('first-disk'),disk('second-disk')]:mode==='ebs-asg'?[disk('first-disk'),group]:[group,disk('first-disk')];
   const root=document.createElement('main');document.body.replaceChildren(root);
   mountGeneratorPage(root,{groups:[{target:'aws',label:'AWS',blueprints:list}],kindLabel:'Terraform',noun:'service resource',idleHint:'Test fixtures',downloadExtension:'.tf',settingsKind:'archtoolkit.test.provider-stack',sharedPlatform:false,stack:{noun:'service stack',build:(items,lookup,options)=>buildStack(items,lookup,{target:'aws',stackName:options.stackName})},onGenerated:result=>{globalThis.stackResult=result;}});
  },mode);
  const select=page.getByLabel('Service resource',{exact:true}),options=await select.locator('option').evaluateAll(nodes=>nodes.map(n=>n.value).filter(Boolean));assert.equal(options.length,2);
  for(const id of options){await select.selectOption(id);await page.locator('[data-control=add-to-build]').click();}
  await page.locator('[data-control=generate-stack]').click();
  const result=await page.evaluate(()=>({files:Object.keys(globalThis.stackResult.files),findings:globalThis.stackResult.findings}));
  if(mode==='ebs-ebs'){assert.ok(result.files.includes('versions.tf'));assert.ok(!result.findings.some(f=>f.severity==='error'));assert.equal(await page.getByRole('button',{name:'Download as .zip',exact:true}).count(),1);const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Download as .zip',exact:true}).click();await(await pending).saveAs(path.join(work,'compatible-ebs-stack.zip'));}
  else{assert.deepEqual(result.files,[]);assert.ok(result.findings.some(f=>f.code==='tf.stack.provider-version'&&f.severity==='error'));assert.equal(await page.getByRole('button',{name:'Download as .zip',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Download all .tf as one file',exact:true}).count(),0);}
  await page.screenshot({path:path.join(work,mode+'.png'),fullPage:true});
 }
 assert.deepEqual(errors,[]);await writeFile(path.join(work,'result.json'),JSON.stringify({cases:3,network:'local intercepted files only',awsCalls:false},null,2)+'\n');console.log('Three actual generator stack flows pass: incompatible providers block downloads in either order; compatible EBS roots export. '+work);
}finally{await browser.close();}
