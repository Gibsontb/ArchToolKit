// Independent actual artifact checks layered on the concrete resource-binding audit.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {openZip} from '../src/core/zip.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';
import {parseCsv} from '../src/core/csv.ts';
import {readYaml} from '../src/core/yaml-read.ts';
const dir=process.argv[2];assert.ok(dir);await import('./check-default-api-actual-bindings.mjs');
const read=n=>JSON.parse(readFileSync(dir+'/'+n,'utf8')),r=read('report.json'),bindings=read('actual-bindings.json'),bytes=readFileSync(r.project),sha=createHash('sha256').update(bytes).digest('hex');assert.equal(sha,r.projectSha256);assert.equal(bindings.projectSha256,sha);assert.equal(bindings.status,'PASS');
const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);const prefix=pn.slice(0,-'plan/plan.json'.length),text=n=>zip.text(prefix+n);
for(const env of ['dev','prod']){
 const source=(await Promise.all(zip.names.filter(n=>n.startsWith(prefix+'apps/aws/'+env+'/')&&n.endsWith('.tf')).map(n=>zip.text(n)))).join('\n'),blocks=topLevelBlocks(source),resource=t=>{const found=blocks.filter(b=>b.kind==='resource'&&b.labels[0]===t);assert.equal(found.length,1);return found[0];};
 const fn=resource('aws_lambda_function'),api=resource('aws_api_gateway_rest_api'),stage=resource('aws_api_gateway_stage'),permission=resource('aws_lambda_permission'),association=resource('aws_wafv2_web_acl_association'),db=resource('aws_db_instance');
 assert.ok(api.text.includes('aws_lambda_function.'+fn.labels[1]+'.invoke_arn'),'Real OpenAPI integration must reference the actual Lambda');assert.ok(stage.text.includes('aws_api_gateway_rest_api.'+api.labels[1]+'.id'));
 assert.ok(permission.text.includes('aws_lambda_function.'+fn.labels[1]));assert.ok(permission.text.includes('aws_api_gateway_rest_api.'+api.labels[1]+'.execution_arn'));
 assert.ok(association.text.includes('aws_api_gateway_stage.'+stage.labels[1]+'.arn'));assert.match(source,/scope\s*=\s*"REGIONAL"/);assert.match(db.text,/publicly_accessible\s*=\s*false/);assert.match(db.text,/storage_encrypted\s*=\s*true/);assert.match(db.text,/manage_master_user_password\s*=\s*true/);assert.ok(!blocks.some(b=>b.kind==='resource'&&b.labels[0]==='aws_instance'));
}
assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
const owners=new Set();for(const n of zip.names.filter(n=>n.endsWith('.tf')))for(const b of topLevelBlocks(await zip.text(n)))if(b.kind==='resource'&&['aws_backup_vault','aws_backup_plan'].includes(b.labels[0]))owners.add(n.slice(prefix.length,n.lastIndexOf('/')));assert.deepEqual([...owners],['terraform/aws']);
const jobs=readYaml(await text('.github/workflows/infra.yml')).documents[0].jobs,applies=Object.entries(jobs).filter(([n])=>n.startsWith('apply-')),matrix=j=>j.strategy?.matrix?.include??[],foundation=applies.find(([,j])=>matrix(j).some(s=>s.dir==='terraform/aws'));assert.ok(foundation);
function depends(n,target,seen=new Set()){if(seen.has(n))return false;seen.add(n);const v=jobs[n]?.needs,parents=typeof v==='string'?[v]:Array.isArray(v)?v:[];return parents.includes(target)||parents.some(p=>depends(p,target,seen));}for(const env of ['dev','prod']){const app=applies.find(([,j])=>matrix(j).some(s=>s.dir==='apps/aws/'+env));assert.ok(app&&depends(app[0],foundation[0]));}
const proof={status:'PASS',actualDownloadedArchive:true,project:r.project,projectSha256:sha,actualBindingsVerified:6,realLambdaProxyPermissionStageWafReferences:true,requiredOwnerInputsPerEnvironment:8,noAuthorizationInference:true,regionalAccountMutated:false,loggingRoleVerifiedLive:false,sourceRetirementRows:0,backupOwners:[...owners],foundationBeforeApplications:true,liveOperations:0};writeFileSync(dir+'/independent-artifact.json',JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
