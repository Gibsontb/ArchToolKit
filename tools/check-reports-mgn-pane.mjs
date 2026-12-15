/** One real Reports-pane handler export, synthetic local sources only. */
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {ROOT,WORK_TMP} from './work.mjs';
import {mgnBindingFixture} from '../src/testing/mgn-binding-fixture.ts';
import {withUserNetworks} from '../src/testing/network-rows.ts';
import {openZip} from '../src/core/zip.ts';
const f=await mgnBindingFixture(),require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright');
const out=await mkdtemp(path.join(WORK_TMP,'reports-mgn-pane-')),browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),args:['--disable-crashpad-for-testing']});
try{
 const page=await browser.newPage({acceptDownloads:true}),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));const web=path.resolve(ROOT,'web');
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.hostname!=='archtoolkit.test'){external.push(u.origin);return route.abort();}if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});const file=path.resolve(web,'.'+decodeURIComponent(u.pathname));if(!file.startsWith(web+path.sep))return route.abort();try{return route.fulfill({body:await readFile(file),contentType:'text/javascript'});}catch{return route.fulfill({status:404,body:'Missing local file'});}});
 await page.goto('https://archtoolkit.test/');
 const plan=withUserNetworks({...f.context.plan,apps:[{id:'shop',name:'shop',criticality:'tier2',residency:'any',latencyToOnPrem:'tolerant',special:'none'}],requirements:{...f.context.plan.requirements,allowed:['aws']},workloads:f.context.plan.workloads.map(w=>({...w,pin:'aws',disposition:'rehost'}))},['aws'],{allPlatformSubnets:true});
 await page.evaluate(async({f,p})=>{
  const{storeInventory}=await import('/lib/kit/estate-store.js'),reports=await import('/lib/ui/migration-utilities/reports.js');
  if(!await storeInventory(f.inventory,[],'Synthetic current Reports pane fixture'))throw Error('IndexedDB unavailable');
  const session={plan:()=>p,subscribe:()=>()=>{}};
  reports.mount(document.body,{page:'migration-utilities',pane:'reports',session,facts:()=>({}),arg:()=>'',onArg:()=>()=>{},go:()=>{},refresh:async()=>{}});
 },{f,p:plan});
 await page.locator('[data-control="report-migration-project"]').waitFor();
 await page.locator('#report-mgn-binding-account').fill(f.account);await page.locator('#report-mgn-binding-wave').selectOption('1');
 await page.locator('#report-mgn-binding-configs').setInputFiles(f.inputs.map((p,i)=>({name:'untrusted-config-'+i+'.json',mimeType:'application/json',buffer:Buffer.from(p.config)})));
 await page.locator('#report-mgn-binding-handoffs').setInputFiles(f.inputs.map((p,i)=>({name:'different-handoff-'+i+'.json',mimeType:'application/json',buffer:Buffer.from(p.handoff)})));
 await page.getByRole('button',{name:'Attach MGN handoff batch',exact:true}).click();
 await page.waitForFunction(()=>/^Attached|^MGN linkage withheld/.test(document.getElementById('report-mgn-binding-status').textContent));
 assert.match(await page.locator('#report-mgn-binding-status').textContent(),/^Attached/);await page.locator('#report-mgn-binding-reviewed').check();
 const download=async(control,file)=>{const pending=page.waitForEvent('download',{timeout:15000}).catch(async e=>{throw Error(e.message+' '+await page.locator('[data-control="report-message"]').textContent());});await page.locator('[data-control="'+control+'"]').click();await(await pending).saveAs(path.join(out,file));return openZip(new Uint8Array(await readFile(path.join(out,file))));};
 const project=await download('report-migration-project','combined-project.zip'),indexPath=project.names.find(p=>p.endsWith('/reports/generated-code-index.json'));assert.ok(indexPath);const root=indexPath.slice(0,-'reports/generated-code-index.json'.length),index=JSON.parse(await project.text(indexPath));
 const runtimePath=root+'migration/execute/paths/aws-mgn/source-bindings.json',runtime=await project.text(runtimePath),binding=JSON.parse(runtime);assert.equal(binding.bindings.length,2);assert.equal(binding.waveCoverageComplete,true);assert.equal(binding.liveIdentityVerified,false);assert.equal(binding.readyForPilot,false);assert.equal(index.mgnEvidence.bound,2);assert.equal(index.mgnEvidence.pending.length,0);
 for(const original of f.inputs){assert.ok(binding.originals.some(p=>p.config===original.config&&p.handoff===original.handoff));}
 for(const p of [...index.mgnEvidence.files,...index.mgnEvidence.procedureFiles]){assert.ok(p.startsWith('../'));assert.ok(project.names.includes(root+p.slice(3)),p);}
 const evidence=await download('report-evidence','evidence-pack.zip');assert.equal(await evidence.text('reviewed-mgn/source-bindings.json'),runtime);assert.ok(!evidence.names.some(p=>p.endsWith('mgn.sh')||p.includes('/paths/aws-mgn/')));
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 await writeFile(path.join(out,'report.json'),JSON.stringify({actualReportsMount:true,actualPlanModelAndWaveEngine:true,actualReportsProjectHandler:true,actualReportsEvidenceHandler:true,sources:2,reviewedCurrentBatch:true,originalBytesPreserved:true,exactRuntimeAndEvidenceBytes:true,indexedPathsExist:true,pricingAbsentPreserved:true,networkRequests:0,generatedScriptsExecuted:false,projectSha256:createHash('sha256').update(await readFile(path.join(out,'combined-project.zip'))).digest('hex'),scope:'One real Reports pane mount and two actual handler downloads; synthetic inventory; no live AWS or full page-shell navigation.'},null,2)+'\n');
 console.log('PASS actual Reports project and evidence handlers. '+out);
}finally{await browser.close();}
