import{test}from'node:test';import assert from'node:assert/strict';import{mkdtemp,writeFile,readFile,mkdir,access}from'node:fs/promises';import{join}from'node:path';import{spawnSync}from'node:child_process';import{WORK_TMP,ROOT}from'./work.mjs';import{buildPortfolio}from'./build-aws-compute-portfolio.mjs';import{awsComputePortfolioFixture}from'../src/testing/aws-price-fixture.ts';
test('local portfolio command handles quoted paths, original quote files, exact totals and no-overwrite',async()=>{
 const work=await mkdtemp(join(WORK_TMP,'compute portfolio ')),mapping=awsComputePortfolioFixture();await mkdir(join(work,'quotes'));
 const observations=[];for(const row of mapping.observations){const name='quotes/'+row.id+'.json';await writeFile(join(work,name),JSON.stringify(row.report));observations.push({id:row.id,quoteFile:name});}
 const input=join(work,'reviewed mapping.json'),raw=JSON.stringify({...mapping,observations});await writeFile(input,raw);const out=join(work,'fresh result');
 const command=spawnSync(process.execPath,[join(ROOT,'tools/build-aws-compute-portfolio.mjs'),input,out],{encoding:'utf8'});assert.equal(command.status,0,command.stderr);assert.equal(JSON.parse(command.stdout).monthlyComputeUsd,'395.9805000');
 const calculated=JSON.parse(await readFile(join(out,'CALCULATION.json'),'utf8'));assert.equal(calculated.instanceCount,8);assert.equal(calculated.awsRequestsMade,false);assert.equal(calculated.inventorySizingInferred,false);assert.equal(calculated.groups[1].hours,'100.5');
 const portable=JSON.parse(await readFile(join(out,'PORTFOLIO.json'),'utf8'));assert.ok(portable.observations.every(row=>row.report&&!('quoteFile'in row)));await assert.rejects(()=>buildPortfolio(input,out));assert.equal(await readFile(input,'utf8'),raw);
});
test('local portfolio rejects duplicate JSON, paths outside the mapping and unreviewed inputs without output',async()=>{
 const work=await mkdtemp(join(WORK_TMP,'compute-portfolio-reject-')),mappingRoot=join(work,'input');await mkdir(mappingRoot);const input=join(mappingRoot,'mapping.json');
 const cases=['{"mappingReviewed":false,"mappingReviewed":true}',JSON.stringify({...awsComputePortfolioFixture(),mappingReviewed:false}),JSON.stringify({...awsComputePortfolioFixture(),observations:[{id:'x',quoteFile:'../outside.json'}]})];
 await writeFile(join(work,'outside.json'),'{}'); // Test-owned traversal target outside only this mapping root.
 for(let i=0;i<cases.length;i++){await writeFile(input,cases[i]);const out=join(work,'rejected-'+i);await assert.rejects(()=>buildPortfolio(input,out));await assert.rejects(()=>access(out));}
});
