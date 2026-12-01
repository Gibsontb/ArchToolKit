/** Actual local Chrome exports using synthetic identities; no Chime API calls. */
import{createRequire}from'node:module';import{readFile,mkdtemp}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{CHIME_MESSAGING_REGIONS}from'../src/cloud/aws-chime-messaging-native.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright'),out=await mkdtemp(path.join(WORK_TMP,'chime-messaging-browser-'));
const fixtures=[];
for(const region of CHIME_MESSAGING_REGIONS){
 const app=`arn:aws:chime:${region}:123456789012:app-instance/11111111-2222-3333-4444-555555555555`,user=app+'/user/synthetic-user';
 fixtures.push({region,service:'amazon-chime-sdk-identity',type:'AWS::Chime::AppInstance',values:{Name:'synthetic-app'}});
 fixtures.push({region,service:'amazon-chime-sdk-identity',type:'AWS::Chime::AppInstanceUser',values:{Name:'synthetic-user',AppInstanceArn:app,AppInstanceUserId:'synthetic-user'}});
 fixtures.push({region,service:'amazon-chime-sdk-messaging',type:'AWS::Chime::ChannelFlow',values:{Name:'synthetic-flow',AppInstanceArn:app,Processors:JSON.stringify([{Name:'approved',ExecutionOrder:1,FallbackAction:'ABORT',Configuration:{Lambda:{ResourceArn:`arn:aws:lambda:${region}:123456789012:function:approved`,InvocationType:'ASYNC'}}}])}});
 for(const privacy of ['PRIVATE','PUBLIC'])fixtures.push({region,service:'amazon-chime-sdk-messaging',type:'AWS::Chime::Channel',values:{Name:'synthetic-channel',AppInstanceArn:app,ChimeBearer:user,MemberArns:JSON.stringify([user]),ModeratorArns:JSON.stringify([user]),Privacy:privacy}});
}
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const configure=async fixture=>{
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+fixture.region);
  await page.getByLabel('Service',{exact:true}).selectOption(fixture.service);
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:'+fixture.type);
  await page.locator('[data-input=Name]').waitFor({state:'attached'});
  if(fixture.type==='AWS::Chime::Channel')assert.equal(await page.locator('[data-input=Privacy]').inputValue(),'PRIVATE','New channel form must default to private visibility');
  for(const [id,value]of Object.entries(fixture.values)){
   const input=page.locator('[data-input='+id+']');await input.evaluate(node=>{for(let parent=node.parentElement;parent;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true;});
   if(await input.evaluate(node=>node.tagName==='SELECT'))await input.selectOption(value);else await input.fill(value);
  }
  await page.locator('[data-control=generate]').click();
 };
 let count=0;
 for(const fixture of fixtures){
  await configure(fixture);const button=page.getByRole('button',{name:'Export deployment package',exact:true});assert.equal(await button.isEnabled(),true,JSON.stringify(fixture));
  const waiting=page.waitForEvent('download');await button.click();const download=await waiting,file=path.join(out,String(++count).padStart(2,'0')+'.zip');await download.saveAs(file);
  const zip=await openZip(new Uint8Array(await readFile(file))),source=awsCloudFormationBuild(fixture.type);await source.load();const expected=source.build({...defaultValues(source),aws_region:fixture.region,...fixture.values},'server');assert.deepEqual(expected.findings,[]);
  for(const [name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,fixture.type+' '+name);
  assert.ok(zip.has('IMPLEMENTATION.md'));assert.equal(JSON.parse(await zip.text('template.json')).Resources.Service.Type,fixture.type);
  await page.locator('[data-input=Name]').fill('changed-name');assert.equal(await button.isDisabled(),true,'Input changes invalidate generated package');
 }
 for(const region of ['us-west-2','us-gov-east-1']){await configure({...fixtures[0],region});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Unsupported messaging region '+region);}
 const channel=fixtures.find(fixture=>fixture.type==='AWS::Chime::Channel');
 await configure({...channel,values:{...channel.values,ChimeBearer:channel.values.ChimeBearer.replace('123456789012','222222222222')}});
 assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Cross-AppInstance bearer must block export');
 const flow=fixtures.find(fixture=>fixture.type==='AWS::Chime::ChannelFlow');await configure({...flow,values:{...flow.values,Processors:flow.values.Processors.replace('123456789012','222222222222')}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Cross-account processor must block export');
 assert.deepEqual(errors,[]);console.log('PASS: '+count+' exact native GUI packages for AppInstance/user/channel/flow, both messaging regions and channel visibility choices; invalidation, cross-AppInstance identity, foreign processor and unsupported regions rejected. No Chime APIs, messages or memberships executed.');console.log('Saved synthetic packages to '+out);
}finally{await browser.close();}
