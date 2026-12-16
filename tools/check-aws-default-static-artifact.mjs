/** Independent inspection of the actual downloaded default static-site project. No publishing. */
import{readFile,writeFile}from'node:fs/promises';import path from'node:path';import assert from'node:assert/strict';import{createHash}from'node:crypto';
import{openZip}from'../src/core/zip.ts';import{topLevelBlocks}from'../src/terraform/stack.ts';import{planModel}from'../src/ui/multicloud/plan-model.ts';import{wavePlanFor}from'../src/ui/multicloud/wave-model.ts';import{assembleMigrationProject}from'../src/ui/multicloud/project.ts';import{parseCsv}from'../src/core/csv.ts';
const dir=process.argv[2];assert.ok(dir);const report=JSON.parse(await readFile(path.join(dir,'report.json'),'utf8')),bytes=await readFile(report.project),sha=v=>createHash('sha256').update(v).digest('hex');assert.equal(sha(bytes),report.projectSha256);
const zip=openZip(bytes),pn=zip.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(pn);const prefix=pn.slice(0,-'plan/plan.json'.length),text=p=>zip.text(prefix+p),json=async p=>JSON.parse(await text(p));
const plan=await json('plan/plan.json'),index=await json('reports/generated-code-index.json'),m=planModel(plan),generated=assembleMigrationProject({plan,decision:m.decision,design:m.design,waves:wavePlanFor(plan,m.decision)},{parts:index.parts.map(p=>p.part)}),entries=new Map(Object.entries(generated.files).map(([p,v])=>[p.slice(generated.root.length+1),v]));
assert.deepEqual(index.findings.filter(f=>f.severity==='error'),[]);assert.deepEqual(zip.names.map(p=>p.slice(prefix.length)).sort(),[...entries.keys()].sort());const files=[];for(const[p,v]of entries){assert.equal(await text(p),v,p);files.push({path:p,sha256:sha(v)});}
const scope=await json('migration/execute/manifest/deployment-scope.json');assert.equal(scope.targets.length,4);assert.equal(scope.sourceMigration,false);assert.equal(scope.guestAutomation,false);
const bindings=[];
for(const env of['dev','prod']){
 const targets=scope.targets.filter(t=>t.env===env);assert.deepEqual(targets.map(t=>t.kind).sort(),['static-distribution','static-origin']);
 const tf=(await Promise.all(zip.names.filter(n=>n.startsWith(prefix+'apps/aws/'+env+'/')&&n.endsWith('.tf')).map(n=>zip.text(n)))).join('\n'),blocks=topLevelBlocks(tf),resources=blocks.filter(b=>b.kind==='resource');
 const one=type=>{const selected=resources.filter(b=>b.labels[0]===type);assert.equal(selected.length,1,type+' '+env);return selected[0];};
 const bucket=one('aws_s3_bucket'),distribution=one('aws_cloudfront_distribution'),oac=one('aws_cloudfront_origin_access_control'),key=one('aws_kms_key'),keyPolicy=one('aws_kms_key_policy'),bucketPolicy=one('aws_s3_bucket_policy'),encryption=one('aws_s3_bucket_server_side_encryption_configuration');
 assert.ok(distribution.text.includes(bucket.labels.join('.')+'.bucket_regional_domain_name'));assert.ok(distribution.text.includes(oac.labels.join('.')+'.id'));
 assert.match(distribution.text,/viewer_protocol_policy\s*=\s*"https-only"/);assert.match(distribution.text,/cloudfront_default_certificate\s*=\s*true/);
 assert.doesNotMatch(distribution.text,/\baliases\s*=|acm_certificate_arn|ssl_support_method|minimum_protocol_version/);
 assert.match(oac.text,/signing_behavior\s*=\s*"always"/);assert.match(oac.text,/signing_protocol\s*=\s*"sigv4"/);
 assert.match(bucket.text,/force_destroy\s*=\s*false/);assert.match(bucket.text,/prevent_destroy\s*=\s*true/);
 const publicBlock=one('aws_s3_bucket_public_access_block');for(const p of['block_public_acls','block_public_policy','ignore_public_acls','restrict_public_buckets'])assert.match(publicBlock.text,new RegExp(p+'\\s*=\\s*true'));
 assert.match(encryption.text,/sse_algorithm\s*=\s*"aws:kms"/);assert.ok(encryption.text.includes(key.labels.join('.')+'.arn'));
 assert.ok(keyPolicy.text.includes(distribution.labels.join('.')+'.arn'));assert.match(keyPolicy.text,/cloudfront.amazonaws.com/);assert.match(keyPolicy.text,/kms:Decrypt/);
 assert.ok(bucketPolicy.text.includes(distribution.labels.join('.')+'.arn'));assert.match(bucketPolicy.text,/aws:SecureTransport/);assert.match(bucketPolicy.text,/RequireDedicatedKmsOnPublishedWrites/);
 assert.match(one('aws_s3_bucket_versioning').text,/status\s*=\s*"Enabled"/);
 assert.ok(!resources.some(b=>['aws_s3_object','aws_route53_record','aws_instance'].includes(b.labels[0])));
 for(const t of targets){assert.equal(t.terraformDir,'apps/aws/'+env);assert.equal(t.terraformResource,(t.kind==='static-origin'?bucket:distribution).labels.join('.'));assert.equal(t.actualSpecification.publicViewerAccess,true);assert.equal(t.actualSpecification.contentPublicationAuthorized,false);assert.equal(t.actualSpecification.contentPublished,false);assert.equal(t.actualSpecification.customViewerMinimumTlsEnforced,false);bindings.push({...t,actualResourceSha256:sha((t.kind==='static-origin'?bucket:distribution).text)});}
}
assert.ok(!zip.names.some(n=>/images\/|pending\.sh|collect-|ansible\/site.yml|migration\/execute\/(?:paths|source|waves)\//.test(n)));assert.equal(parseCsv(await text('governance/cmdb/retire.csv')).rows.length,0);
assert.match(await text('reports/migration-project-plan.md'),/static|Static/);assert.ok(!String(await text('reports/migration-project-plan.md')).includes('### Servers\n'));
const result={status:'PASS',actualProject:report.project,projectSha256:report.projectSha256,currentSourceAllFilesExact:true,files,actualServiceTargets:bindings,actualPrivateOriginAndPublicDistributionBindings:true,dedicatedKmsAndOacPoliciesBoundToActualDistribution:true,customDomainInvented:false,ownerContentApproved:false,contentPublished:false,customViewerMinimumTlsEnforced:false,liveAwsCalls:0};await writeFile(path.join(dir,'independent-artifact.json'),JSON.stringify(result,null,2)+'\n');console.log('PASS actual Static Site '+files.length+' source files/four real targets; no content publication.');
