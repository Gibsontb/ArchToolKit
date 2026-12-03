/** Shared local Terraform mock runner. Callers provide exported modules and mock-provider tests.
 * No deployment or cloud credentials; reusable for pinned AWS/Azure provider modules.
 */
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {WORK_CACHE,WORK_TMP} from './work.mjs';
import {terraformEnv} from './terraform-init.mjs';
export function runMockServicePlans(name,cases){
 if(!/^[a-z0-9-]+$/.test(name))throw Error('Invalid test suite name');
 const work=mkdtempSync(join(WORK_TMP,name+'-plan-')),cache=join(WORK_CACHE,'instance-connect-mock-provider-cache');mkdirSync(cache,{recursive:true});
 for(const item of cases){
  if(!/^[a-zA-Z0-9_-]+$/.test(item.id)||!item.tests.includes('mock_provider ')||/command\s*=\s*apply/.test(item.tests))throw Error('Expected named mock-provider plan tests');
  const directory=join(work,item.id);mkdirSync(directory);
  for(const [file,body]of Object.entries(item.files))if(/^[a-zA-Z0-9_.-]+\.tf$/.test(file))writeFileSync(join(directory,file),body);
  writeFileSync(join(directory,'service.tftest.hcl'),item.tests);
  for(const args of [['init','-backend=false','-input=false','-no-color'],['test','-no-color']]){
   const result=spawnSync(process.env.TERRAFORM_PATH||resolve(WORK_TMP,'terraform-cli/terraform.exe'),['-chdir='+directory,...args],{env:terraformEnv({TF_PLUGIN_CACHE_DIR:cache,TF_DATA_DIR:join(directory,'terraform-data')}),encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,windowsHide:true});
   writeFileSync(join(directory,args[0]+'.log'),(result.stdout||'')+(result.stderr||''));if(result.error)throw result.error;if(result.status!==0)throw Error('Inspect '+join(directory,args[0]+'.log'));
  }
 }
 console.log(cases.length+' generated modules passed actual Terraform mock plans: '+work);return work;
}
