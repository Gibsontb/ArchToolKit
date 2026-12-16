/** Actual generated Gov Windows shell syntax and bounded existing-TESTING control flow with command doubles only. */
import{readFileSync,writeFileSync,mkdtempSync,mkdirSync}from'node:fs';import{resolve,join,dirname}from'node:path';import{spawnSync}from'node:child_process';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{WORK_TMP}from'./work.mjs';import{planModel}from'../src/ui/multicloud/plan-model.ts';import{wavePlanFor}from'../src/ui/multicloud/wave-model.ts';import{executionKit}from'../src/multicloud/plan/execute/kit.ts';
const shell=process.env.NATIVE_BASH;if(!shell)throw Error('Set NATIVE_BASH to bundled native sh.exe');const input=resolve(process.argv[2]),plan=JSON.parse(readFileSync(input,'utf8')),model=planModel(plan),kit=executionKit(plan,model.decision,model.design,wavePlanFor(plan,model.decision)),out=mkdtempSync(join(WORK_TMP,'gov-windows-code-native-')),posix=p=>resolve(p).replaceAll('\\','/').replace(/^([A-Za-z]):/,(_,d)=>'/'+d.toLowerCase()),syntax=[];
for(const[name,text]of Object.entries(kit.files).filter(([n])=>n.endsWith('.sh'))){const file=join(out,name);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,text);const r=spawnSync(shell,['-n',posix(file)],{encoding:'utf8',windowsHide:true});assert.equal(r.status,0,r.stderr);syntax.push({name,sha256:createHash('sha256').update(text).digest('hex')});}
const mgn=kit.files['paths/aws-mgn/mgn.sh'];assert.ok(mgn);const a=mgn.indexOf('verb_test() {'),b=mgn.indexOf('\n}\n',a);assert.ok(a>0&&b>a);const verb=mgn.slice(a,b+3),cases=[];
for(const [fail,os] of [[false,'win-2022'],[true,'win-2022'],[false,'ubuntu-22.04']]){const linux=os!=='win-2022',dir=join(out,linux?'existing-linux-preserved':fail?'preflight-fail':'existing-pass');mkdirSync(join(dir,'ansible'),{recursive:true});writeFileSync(join(dir,'ansible/validate.yml'),'---\n');const calls=join(dir,'calls.txt');writeFileSync(calls,'');const harness=join(dir,'harness.sh');writeFileSync(harness,String.raw`set -Eeuo pipefail
ATK_DRY_RUN=0
mgn_region(){ printf '%s' us-gov-west-1; }
mgn_server_json(){ printf '%s' '{}'; }
jq(){ case "$*" in *--arg*) printf '%s' "$FAKE_OS" ;; *.sourceServerID*) printf '%s' s-00000000000000001 ;; *.lifeCycle.state*) printf '%s' TESTING ;; *launchedInstance.ec2InstanceID*) printf '%s' i-0123456789abcdef0 ;; *) return 77 ;; esac; }
mgn_instance_data(){ printf '%s\n' targetInstanceId=i-0123456789abcdef0 targetIpv4=10.1.2.3; }
atk_ids_put(){ printf 'state:%s\n' "$*" >> "$CALLS"; }
atk_skip(){ printf 'skip\n' >> "$CALLS"; exit 0; }
atk_fail(){ printf 'failed:%s\n' "$*" >> "$CALLS"; exit 33; }
atk_done(){ printf 'done:%s\n' "$*" >> "$CALLS"; }
atk_tmpfile(){ printf -v "$1" '%s' "$SNAPSHOT"; }
atk_inventory_snapshot(){ printf 'snapshot\n' >> "$CALLS"; }
atk_host_selector(){ printf '%s' aws_test_reviewed; }
atk_inventory_limit(){ printf 'identity-and-tls-preflight\n' >> "$CALLS"; if [[ "$FAIL_PREFLIGHT" == 1 ]]; then return 3; fi; printf '%s' i-0123456789abcdef0; }
atk_run(){ printf 'run:%s\n' "$*" >> "$CALLS"; [[ "$1" == ansible-playbook ]] || exit 79; }
atk_log(){ :; }
`+'\n'+verb+'\nverb_test workload-1\n');const r=spawnSync(shell,[posix(harness)],{encoding:'utf8',cwd:dir,windowsHide:true,timeout:10000,env:{...process.env,PATH:posix(dirname(shell)),ATK_HOME:posix(dir),MGN_INVENTORY:'synthetic-current-inventory',CALLS:posix(calls),SNAPSHOT:posix(join(dir,'snapshot')),FAIL_PREFLIGHT:fail?'1':'0',FAKE_OS:os}});assert.ifError(r.error);const log=readFileSync(calls,'utf8');assert.equal(r.status,fail?33:0,r.stderr+log);assert.doesNotMatch(log,/start-test/);if(linux){assert.match(log,/skip/);assert.doesNotMatch(log,/state:|run:ansible-playbook|preflight/);}else{assert.doesNotMatch(log,/skip/);assert.match(log,/state:aws-mgn test:workload-1 failed/);}if(linux){}else if(fail){assert.doesNotMatch(log,/run:ansible-playbook|validated=passed/);}else{assert.match(log,/run:ansible-playbook/);assert.match(log,/state:aws-mgn test:workload-1 passed/);assert.match(log,/validated=passed/);}cases.push({case:linux?'existing-linux-skip-preserves-prior-validation':fail?'existing-test-preflight-fails-no-credentials':'existing-test-revalidated-no-relaunch',exitCode:r.status,calls:log.trim().split('\n')});}
writeFileSync(join(out,'report.json'),JSON.stringify({input,syntax,cases,nativeShell:shell,scope:'Actual current generated scripts native syntax; actual verb_test with local command doubles. No AWS, TLS, Ansible or Windows task execution.',liveOperations:0},null,2));console.log(out);
