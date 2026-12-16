/** Two actual factories; synthetic credentials only, no Ansible/AWS execution. */
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {moduleBlueprint} from '../src/ansible/module-blueprints.ts';
import {WORK_TMP} from './work.mjs';
const before=JSON.parse(await readFile(path.join(WORK_TMP,'aws-module-auth-before-HyH2KZ/report.json'),'utf8'));
const out=await mkdtemp(path.join(WORK_TMP,'aws-module-auth-source-')),cases=[];
for(const old of before.cases){
 const blueprint=moduleBlueprint(old.fqcn),plain=blueprint.build(old.values,'audit');
 assert.deepEqual(plain.files,old.credentialFreeFiles,'Credential-free bytes changed: '+old.fqcn);
 const refs={'r.access_key':'{{ reviewed_access }}','r.secret_key':'{{ reviewed_secret }}','r.session_token':'{{ reviewed_session }}'};
 const accepted=blueprint.build({...old.values,...refs},'audit');
 assert.match(accepted.files['audit.yml'],/no_log: true/);
 for(const name of ['reviewed_access','reviewed_secret','reviewed_session'])assert.ok(!accepted.files['group_vars/all/main.yml'].split('\n').some(line=>line.startsWith(name+':')));
 for(const name of Object.keys(refs)){
  const input={...old.values,[name]:'SYNTHETIC_AUTH_LITERAL'},blocked=blueprint.build(input,'audit');
  assert.deepEqual(blocked.files,{});assert.ok(!JSON.stringify(blocked.findings).includes('SYNTHETIC_AUTH_LITERAL'));
  assert.equal(blueprint.sanitizeSettings(input)[name],undefined);assert.equal(input[name],'SYNTHETIC_AUTH_LITERAL');
 }
 cases.push({fqcn:old.fqcn,collectionVersion:old.collectionVersion,credentialFreeFilesExact:true,priorLiteralLeakReproduced:old.literalReproduced,literalsNowBlocked:true,settingsCopyScrubbed:true,editingUnchanged:true,referenceTaskNoLog:true,referenceDefaultsAbsent:true});
}
await writeFile(path.join(out,'report.json'),JSON.stringify({cases,awsCalls:0,ansibleExecution:false,scope:'Exact declared top-level AWS authentication arguments; not all module-specific secret fields.'},null,2)+'\n');
console.log('PASS '+out);
