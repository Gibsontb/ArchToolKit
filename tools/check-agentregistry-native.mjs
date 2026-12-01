/** Local synthetic registry exports, no AWS APIs or external issuer discovery. */
import{createRequire}from'node:module';import{readFile,mkdtemp}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';
import{ROOT,WORK_TMP}from'./work.mjs';import{openZip}from'../src/core/zip.ts';import{defaultValues}from'../src/kit/blueprint.ts';import{awsCloudFormationBuild}from'../src/cloud/aws-cloudformation-builds.ts';import{AGENTREGISTRY_US_REGIONS}from'../src/cloud/aws-agentregistry-native.ts';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright'),out=await mkdtemp(path.join(WORK_TMP,'agentregistry-browser-'));
const fixtures=[],type='AWS::AgentRegistry::Registry';
for(const service of ['aws-agent-registry','agent-registry-control'])for(const region of AGENTREGISTRY_US_REGIONS)for(const registry_approval of ['MANUAL','APPROVE_ALL'])for(const AuthorizerType of ['AWS_IAM','CUSTOM_JWT'])fixtures.push({service,region,values:{Name:'synthetic-registry',registry_approval,AuthorizerType,...(AuthorizerType==='CUSTOM_JWT'?{DiscoveryConfiguration:JSON.stringify({AuthorizerConfiguration:{CustomJWTAuthorizer:{DiscoveryUrl:'https://approved.invalid/.well-known/openid-configuration',AllowedAudience:['synthetic-api']}}})}:{})}});
for(const service of ['aws-agent-registry','agent-registry-control'])for(const region of AGENTREGISTRY_US_REGIONS)for(const RegistryId of ['Abcdef123456',`arn:aws:agent-registry:${region}:123456789012:registry/Abcdef123456`])fixtures.push({service,region,type:'AWS::AgentRegistry::RegistryRecord',values:{Name:'synthetic-record',RegistryId,RecordType:'CUSTOM',Descriptors:'{"Custom":{"Data":"Approved synthetic description"}}',CustomMetadata:'{"owner":"synthetic-team","reviewed":true}',RecordVersion:'1.0'}});
for(const region of AGENTREGISTRY_US_REGIONS)for(const enabled of ['true','false'])fixtures.push({service:'aws-agent-registry',region,advanced:true,values:{Name:'synthetic-advanced',AuthorizerType:'AWS_IAM',registry_approval:'MANUAL',AutoDetectionEnabled:enabled,AutoDetectionScope:'ORGANIZATION',EncryptionConfiguration:JSON.stringify({KmsKeyArn:`arn:aws:kms:${region}:123456789012:key/11111111-2222-3333-4444-555555555555`}),CustomMetadataSchemaConfiguration:JSON.stringify({DefaultSchema:JSON.stringify({type:'object',properties:{owner:{type:'string'},reviewed:{type:'boolean'}}})})}});
for(const service of ['aws-agent-registry','agent-registry-control'])for(const publisher_domain of ['example.com','agents.example.gov','a-b.example.org'])fixtures.push({service,region:'us-east-1',type:'AWS::AgentRegistry::Publisher',values:{publisher_domain,publisher_public_identity_approved:'true'}});
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const url=new URL(route.request().url()),file=path.resolve(web,'.'+decodeURIComponent(url.pathname));if(url.hostname!=='archtoolkit.test'||!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:{'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'}[path.extname(file)]??'application/octet-stream'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 const configure=async fixture=>{
  await page.goto('https://archtoolkit.test/app/add-service.html?provider=aws&region='+fixture.region);
  await page.getByLabel('Category',{exact:true}).selectOption('ai-ml');
  await page.getByLabel('Service',{exact:true}).selectOption(fixture.service);
  await page.getByLabel('Build with',{exact:true}).selectOption('cloudformation');
  await page.getByLabel('Service resource',{exact:true}).selectOption('cfn:'+(fixture.type??type));
  await page.locator('[data-input='+(fixture.type==='AWS::AgentRegistry::Publisher'?'publisher_domain':'Name')+']').waitFor({state:'attached'});
  if(!fixture.type){assert.equal(await page.locator('[data-input=AuthorizerType]').inputValue(),'AWS_IAM');assert.equal(await page.locator('[data-input=registry_approval]').inputValue(),'MANUAL');}
  else for(const id of ['Artifact','SynchronizedSource','Status'])assert.equal(await page.locator('[data-input='+id+']').count(),0,'Read-only record output '+id);
  if(fixture.type==='AWS::AgentRegistry::Publisher')assert.equal(await page.locator('[data-input=publisher_public_identity_approved]').inputValue(),'false','Public identity intent requires explicit choice');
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
  const zip=await openZip(new Uint8Array(await readFile(file))),source=awsCloudFormationBuild(fixture.type??type);await source.load();const expected=source.build({...defaultValues(source),aws_region:fixture.region,...fixture.values},'server');assert.deepEqual(expected.findings,[]);
  for(const [name,text]of Object.entries(expected.files))assert.equal(await zip.text(name),text,name);
  assert.ok(zip.has('IMPLEMENTATION.md'));assert.equal(JSON.parse(await zip.text('template.json')).Resources.Service.Type,fixture.type??type);
  if(fixture.type==='AWS::AgentRegistry::Publisher')await page.locator('[data-input=publisher_public_identity_approved]').selectOption('false');else await page.locator('[data-input=Name]').fill('changed-name');assert.equal(await button.isDisabled(),true,'Input changes invalidate generated package');
 }
 for(const region of ['us-west-1','us-gov-west-1']){await configure({...fixtures[0],region});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Unqualified region '+region);}
 await configure({...fixtures[1],values:{...fixtures[1].values,DiscoveryConfiguration:'{"AuthorizerConfiguration":{"CustomJWTAuthorizer":{"DiscoveryUrl":"https://approved.invalid/.well-known/openid-configuration"}}}'}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Unrestricted JWT configuration must block export');
 const record=fixtures.find(fixture=>fixture.type);for(const overrides of [{RegistryId:''},{RecordType:'MCP'},{CustomMetadata:'{"bad":3}'}]){await configure({...record,values:{...record.values,...overrides}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Invalid record '+JSON.stringify(overrides));}
 const publisher=fixtures.find(fixture=>fixture.type==='AWS::AgentRegistry::Publisher');for(const overrides of [{publisher_public_identity_approved:'false'},{publisher_domain:'https://example.com'}]){await configure({...publisher,values:{...publisher.values,...overrides}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Invalid/unapproved public identity must block export');}
 const advanced=fixtures.find(fixture=>fixture.advanced);for(const overrides of [{AutoDetectionScope:''},{EncryptionConfiguration:advanced.values.EncryptionConfiguration.replace('us-east-1','us-west-2')},{CustomMetadataSchemaConfiguration:'{"DefaultSchema":"bad JSON"}'}]){await configure({...advanced,values:{...advanced.values,...overrides}});assert.equal(await page.getByRole('button',{name:'Export deployment package',exact:true}).isDisabled(),true,'Invalid advanced settings must block export');}
 assert.deepEqual(errors,[]);console.log('PASS: '+count+' exact Registry/Record/Publisher GUI packages; both names/AI-ML category, registry auth/approval, explicit record destination and metadata, separate public-domain intent, defaults, input invalidation and invalid config rejection. No AWS/issuer/DNS/record/publication/invocation operations.');console.log('Saved synthetic packages to '+out);
}finally{await browser.close();}
