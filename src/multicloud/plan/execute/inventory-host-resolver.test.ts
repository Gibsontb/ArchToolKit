import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {INVENTORY_HOST_RESOLVER} from './inventory-host-resolver.ts';
import {renderLibSh} from './lib-sh.ts';
import {mkdirSync,chmodSync,readFileSync} from 'node:fs';
const process=(globalThis as unknown as {process:{env:Record<string,string|undefined>;cwd():string;getBuiltinModule(name:string):unknown}}).process;
const {spawnSync}=process.getBuiltinModule('node:child_process') as {spawnSync(command:string,args:readonly string[],options:{encoding:string;env?:Record<string,string|undefined>}):{status:number|null;stdout:string;stderr:string;error?:Error}};

test('actual inventory identity resolver rejects zero, duplicate, wrong plan/phase and missing item instead of trusting group names',()=>{
 const dir=mkdtempSync(join(tmpdir(),'atk-resolver-'));
 const python=process.env.ATK_TEST_PYTHON??'python3';
 try{
  writeFileSync(join(dir,'resolve.py'),INVENTORY_HOST_RESOLVER);
  const item={id:'w:one',resource:'atk-token',kind:'workload',wave:1,target:{platform:'aws'}};
  writeFileSync(join(dir,'manifest.json'),JSON.stringify({planId:'Full Plan ID',items:[item]}));
  const vars={atk_item:'w:one',atk_plan:'full-plan-id',atk_source:false,atk_phase:'cutover',ec2_tags:{atk_item:'w:one',atk_plan:'full-plan-id',atk_phase:'cutover',atk_wave:'1'}};
  const invoke=(hosts:Record<string,unknown>,members:string[],selector='aws_target_atk_token')=>{
   writeFileSync(join(dir,'inventory.json'),JSON.stringify({_meta:{hostvars:hosts},[selector]:{hosts:members}}));
   return spawnSync(python,[join(dir,'resolve.py'),'--snapshot',join(dir,'inventory.json'),'--manifest',join(dir,'manifest.json'),'--selector',selector],{encoding:'utf8'});
  };
  const good=invoke({'i-012345678':vars},['i-012345678']);
  assert.equal(good.status,0,good.stderr||String(good.error));assert.equal(good.stdout.trim(),'i-012345678');
  assert.equal(invoke({},[]).status,3);
  assert.equal(invoke({'i-012345678':vars,'i-987654321':vars},['i-012345678','i-987654321']).status,3);
  assert.equal(invoke({'i-012345678':{...vars,atk_plan:'short'}},['i-012345678']).status,3);
  assert.equal(invoke({'i-012345678':{...vars,atk_phase:'test'}},['i-012345678']).status,3);
  assert.equal(invoke({'i-012345678':{...vars,atk_item:'w:other'}},['i-012345678']).status,3);
  assert.equal(invoke({'i-012345678':{...vars,ec2_tags:{...vars.ec2_tags,atk_plan:'other'}}},['i-012345678']).status,3);
  assert.equal(invoke({src_atk_token:{...vars,atk_source:true,atk_phase:'source',atk_source_address_missing:true}},['src_atk_token'],'src_atk_token').status,3);
  // Logical database nodes share a wave but have no Ansible compute host.
  const database={id:'db:orders',resource:'db-token',kind:'database',wave:1,target:{platform:'aws'}};
  writeFileSync(join(dir,'manifest.json'),JSON.stringify({planId:'Full Plan ID',items:[item,database]}));
  const mixed=invoke({'i-012345678':vars},['i-012345678'],'wave_1');
  assert.equal(mixed.status,0,mixed.stderr);
  assert.equal(invoke({'i-012345678':vars,'i-987654321':{...vars,atk_item:database.id,ec2_tags:{...vars.ec2_tags,atk_item:database.id}}},['i-012345678','i-987654321'],'wave_1').status,3,'Logical database cannot masquerade as a wave compute host');
  writeFileSync(join(dir,'manifest.json'),JSON.stringify({planId:'Full Plan ID',items:[item,database,{...item,id:'w:missing',resource:'other-token'}]}));
  assert.equal(invoke({'i-012345678':vars},['i-012345678'],'wave_1').status,3,'Missing real workload still blocks');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('controller snapshots once and replays exact inventory without rediscovery', {skip:!process.env.ATK_TEST_BASH},()=>{
 const dir=mkdtempSync(join(process.cwd(),'.work/tmp/inventory-controller-'));
 const posix=(p:string)=>p.replaceAll('\\','/');
 try{
  for(const sub of ['lib','manifest','bin'])mkdirSync(join(dir,sub));
  writeFileSync(join(dir,'lib/atk.sh'),renderLibSh());writeFileSync(join(dir,'lib/resolve-host.py'),INVENTORY_HOST_RESOLVER);
  const vars={atk_item:'w:a',atk_plan:'plan-full',atk_source:false,atk_phase:'cutover',ec2_tags:{atk_item:'w:a',atk_plan:'plan-full',atk_phase:'cutover',atk_wave:'1'}};
  writeFileSync(join(dir,'fixture.json'),JSON.stringify({_meta:{hostvars:{'i-012345678':vars}},aws_target_token:{hosts:['i-012345678']}}));
  writeFileSync(join(dir,'manifest/items.json'),JSON.stringify({planId:'Plan Full',items:[{id:'w:a',resource:'token',kind:'workload',wave:1,target:{platform:'aws'}}]}));
  writeFileSync(join(dir,'bin/ansible-inventory'),'#!/usr/bin/env bash\necho discovery >> "$CASE_ROOT/count"\ncat "$CASE_ROOT/fixture.json"\n');
  writeFileSync(join(dir,'bin/python3'),`#!/usr/bin/env bash\nexec "${posix(process.env.ATK_TEST_PYTHON!)}" "$@"\n`);
  writeFileSync(join(dir,'bin/bash'),`#!/usr/bin/env sh\nexec "${posix(process.env.ATK_TEST_BASH!)}" "$@"\n`);
  for(const name of ['ansible-inventory','python3','bash'])chmodSync(join(dir,'bin',name),0o700);
  // This Windows bundle omits chmod; mock only that utility. This test makes no POSIX permission claim.
  writeFileSync(join(dir,'run.sh'),'#!/usr/bin/env bash\nset -euo pipefail\nexport PATH="$CASE_BIN:$CORE_BIN:$PATH"\nchmod(){ :; }\nsource "$CASE_ROOT/lib/atk.sh"\ntrap \'rm -f "${ATK_TMPFILES[@]}"\' EXIT\natk_tmpfile snapshot\natk_inventory_snapshot unused "$snapshot"\natk_inventory_limit "$snapshot" aws_target_token\natk_inventory_limit "$snapshot" aws_target_token\nbash "$snapshot" --list > "$CASE_ROOT/replayed.json"\n');
  const msys=(p:string)=>posix(p).replace(/^([A-Za-z]):/,(_,drive:string)=>'/'+drive.toLowerCase());
  const result=spawnSync(process.env.ATK_TEST_BASH!,[posix(join(dir,'run.sh'))],{encoding:'utf8',env:{...process.env,CASE_BIN:msys(join(dir,'bin')),CORE_BIN:msys(dirname(process.env.ATK_TEST_BASH!)),CASE_ROOT:posix(dir),ATK_ROOT:posix(dir)}});
  assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.replaceAll('\r','').trim(),'i-012345678\ni-012345678');
  assert.equal(readFileSync(join(dir,'count'),'utf8').trim(),'discovery');
  assert.deepEqual(JSON.parse(readFileSync(join(dir,'replayed.json'),'utf8')),JSON.parse(readFileSync(join(dir,'fixture.json'),'utf8')));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
