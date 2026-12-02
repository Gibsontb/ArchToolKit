import {spawnSync} from 'node:child_process';
for(const value of ['false','true']){
 const check=spawnSync(process.execPath,['tools/check-cloudfront-kvs-plan.mjs'],{encoding:'utf8',windowsHide:true,env:{...process.env,KVS_FLAG_VALUE:value}});
 process.stdout.write((check.stdout||'')+(check.stderr||''));
 if(check.error)throw check.error;if(check.status!==0)throw Error('KVS '+value+' mock plan failed');
}
console.log('Both boolean feature-flag modules and all six actual mock plans passed; no live publication.');
