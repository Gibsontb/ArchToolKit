/** Execute only the two new binding/prepare guard branches in generated Bash. All external tools are local stubs. */
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {WORK_TMP} from './work.mjs';
const scriptPath=process.argv[2],shell=process.env.NATIVE_BASH;
if(!scriptPath||!shell)throw Error('Supply the current generated mgn.sh path and NATIVE_BASH executable.');
const text=readFileSync(scriptPath,'utf8'),start=text.indexOf('MGN_DIR='),end=text.lastIndexOf('\natk_main');
assert.ok(start>0&&end>start);const out=mkdtempSync(join(WORK_TMP,'mgn-binding-native-'));
writeFileSync(join(out,'generated-functions.sh'),text.slice(start,end));
const posix=p=>resolve(p).replaceAll('\\','/').replace(/^([A-Za-z]):/,(s,d)=>'/'+d.toLowerCase());
const q=s=>"'"+s.replaceAll("'","'\\''")+"'";
const results=[];
for(const bound of [false,true]){
 const dir=join(out,bound?'bound':'missing'),mgn=join(dir,'paths','aws-mgn'),bin=join(dir,'bin');mkdirSync(mgn,{recursive:true});mkdirSync(bin,{recursive:true});mkdirSync(join(dir,'manifest'));
 writeFileSync(join(dir,'manifest','items.json'),JSON.stringify({kind:'archtoolkit.migration-manifest',v:1,planId:'current-plan',items:[{id:'workload-0',source:{sourceUid:'vc-0|uuid:vm-0'}}]}));
 if(bound)writeFileSync(join(mgn,'source-bindings.json'),'{}');
 // Only the CLI framing after source verification is exercised here; Python/model identity checks have their own focused proof.
 writeFileSync(join(bin,'aws'),'#!/bin/sh\nprintf "aws:%s\\n" "$*" >> "$CALLS"\n');
 const harness=`#!/usr/bin/env bash
set -Eeuo pipefail
export CALLS=${q(posix(join(dir,'calls.txt')))}
export PATH=${q(posix(bin))}
ATK_HOME=${q(posix(dir))}
ATK_ROOT="$ATK_HOME"
ATK_PLAN_ID=current-plan
ATK_PLAN8=current
ATK_VERB=prepare
ATK_DRY_RUN=0
declare -A ATK_TARGET=([workload-0]=aws:us-east-1)
declare -A ATK_TERRAFORM_DIR=()
atk_log(){ printf 'log:%s\\n' "$*" >> "$CALLS"; }
atk_fail(){ printf 'failed:%s\\n' "$*" >> "$CALLS"; exit 77; }
atk_die(){ exit 78; }
atk_done(){ printf 'done:%s\\n' "$*" >> "$CALLS"; }
jq(){
 if [[ "$*" == *'--arg plan current-plan --arg id workload-0'* ]]; then
  [[ "$*" == *'.sourceUid == null'* && "$*" == *'.sourceUid == ""'* ]] || exit 91
  printf 'jq:known-source-uid-denied\\n' >> "$CALLS"; return 1
 fi
 [[ "$*" == '-r .sourceServerID' ]] || exit 92
 printf '%s\\n' s-00000000000000001
}
python3(){
 [[ "$*" == *'--require-complete-wave'* && "$*" == *'--plan current-plan --item workload-0 --region us-east-1'* ]] || exit 93
 printf 'python:complete-current-binding-read\\n' >> "$CALLS"
 printf '%s\\n' '{"sourceServerID":"s-00000000000000001"}'
}
source ${q(posix(join(out,'generated-functions.sh')))}
${bound?`atk_tf_output(){ printf 'output:%s:%s\\n' "$1" "$2" >> "$CALLS"; printf '{}'; }
unset ATK_TF_AWS_DIR
ATK_TERRAFORM_DIR[workload-0]=apps/aws/prod
ATK_TERRAFORM_DIR[workload-1]=apps/aws/test
mgn_load workload-0
mgn_load workload-0
mgn_load workload-1
mgn_load standalone
ATK_TF_AWS_DIR="$ATK_ROOT/explicit-override"
mgn_load workload-0
unset ATK_TF_AWS_DIR
ATK_TERRAFORM_DIR[invalid]=../outside
if (mgn_load invalid); then exit 96; else [[ "$?" == 78 ]] || exit 97; fi
`:''}
mgn_load(){ printf 'load:mock-output\\n' >> "$CALLS"; }
mgn_template(){ printf 'FORBIDDEN:shared-defaults\\n' >> "$CALLS"; return 94; }
mgn_install_agent(){ printf 'FORBIDDEN:install\\n' >> "$CALLS"; return 95; }
mgn_launch(){ printf 'launch:mock\\n' >> "$CALLS"; }
mgn_group(){ printf 'group:mock\\n' >> "$CALLS"; }
mgn_exports(){ printf 'exports:mock\\n' >> "$CALLS"; }
verb_prepare workload-0
${bound?'aws mgn describe-source-servers --region us-east-1':''}
`;
 const path=join(dir,'test.sh');writeFileSync(path,harness);
 const run=spawnSync(shell,[posix(path)],{encoding:'utf8',env:{...process.env,AWS_ENDPOINT_URL:'https://blocked.invalid',AWS_REGION:'us-east-1'},maxBuffer:100000});
 const calls=readFileSync(join(dir,'calls.txt'),'utf8');assert.doesNotMatch(calls,/FORBIDDEN/);
 if(bound){assert.equal(run.status,0,run.stderr);assert.match(calls,/python:complete-current-binding-read/);assert.match(calls,/done:workload-0 prepared/);assert.match(calls,/aws:mgn describe-source-servers --region us-east-1 --endpoint-url https:\/\/mgn.us-east-1.amazonaws.com/);
  assert.deepEqual(calls.split('\n').filter(s=>s.startsWith('output:')),[`output:${posix(dir)}/apps/aws/prod:mgn`,`output:${posix(dir)}/apps/aws/test:mgn`,`output:${posix(dir)}/terraform/aws:mgn`,`output:${posix(dir)}/explicit-override:mgn`]);
 }
 else{assert.equal(run.status,77,run.stderr);assert.match(calls,/jq:known-source-uid-denied/);assert.match(calls,/Inventory-linked MGN mutations require/);assert.doesNotMatch(calls,/aws:|launch:|group:|exports:|done:/);}
 results.push({case:bound?'bound-prepare-skips-shared-defaults':'known-uid-no-binding-denied',exitCode:run.status,calls:calls.trim().split('\n')});
}
const report={script:resolve(scriptPath),scriptSha256:createHash('sha256').update(text).digest('hex'),nativeBashExecuted:true,scenarios:2,loaderAssertions:['mapped prod','same-directory cache reuse','switch test directory','standalone fallback','explicit override','reject traversal before output read'],realAwsCalls:0,externalTools:'stubbed Terraform output, jq, Python and AWS; exact generated functions/prepare branch',results};
writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));console.log(out);
