/** Inspect the real downloaded EKS correction; no cloud, apply or node execution. */
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {openZip} from '../src/core/zip.ts';
import {topLevelBlocks} from '../src/terraform/stack.ts';

const [directory,priorDirectory]=process.argv.slice(2);
assert.ok(directory&&priorDirectory,'Pass current and previously accepted actual Reports directories.');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const report=await read(path.join(directory,'report.json'));
const priorReport=await read(path.join(priorDirectory,'report.json'));
const digest=b=>createHash('sha256').update(b).digest('hex');
async function archive(r){const b=await readFile(r.project);assert.equal(digest(b),r.projectSha256);const z=openZip(b),p=z.names.find(n=>n.endsWith('/plan/plan.json'));assert.ok(p);return {z,prefix:p.slice(0,-'plan/plan.json'.length)};}
const current=await archive(report),prior=await archive(priorReport);
const independent=await read(path.join(directory,'independent-artifact.json'));
assert.equal(independent.status,'PASS');
assert.equal(independent.projectSha256,report.projectSha256);
assert.equal(independent.currentSourceAllFilesExact,true);
const reused=[];
for(const root of ['terraform/aws/','backend-bootstrap/aws/']){
 const names=a=>a.z.names.filter(n=>n.startsWith(a.prefix+root)&&n.endsWith('.tf')).map(n=>n.slice(a.prefix.length)).sort();
 assert.deepEqual(names(current),names(prior),root+' exact file set');
 for(const name of names(current)){const a=await current.z.text(current.prefix+name),b=await prior.z.text(prior.prefix+name);assert.equal(a,b,name);reused.push({path:name,sha256:digest(a)});}
}
const environments=[];
for(const env of ['dev','prod']){
 const root='apps/aws/'+env+'/',names=current.z.names.filter(n=>n.startsWith(current.prefix+root)&&n.endsWith('.tf'));
 const tf=(await Promise.all(names.map(n=>current.z.text(n)))).join('\n');
 const resources=topLevelBlocks(tf).filter(b=>b.kind==='resource');
 const one=type=>{const selected=resources.filter(b=>b.labels[0]===type);assert.equal(selected.length,1,type+' '+env);return selected[0];};
 const cluster=one('aws_eks_cluster'),nodes=one('aws_eks_node_group'),endpoint=one('aws_vpc_endpoint');
 const endpointAddress=endpoint.labels.join('.');
 const sg=resources.filter(b=>b.labels[0]==='aws_security_group'&&b.labels[1].endsWith('eks_private_services'));
 assert.equal(sg.length,1);
 const ingress=resources.filter(b=>b.labels[0]==='aws_vpc_security_group_ingress_rule'&&b.labels[1].endsWith('eks_private_services_https'));
 assert.equal(ingress.length,1);
 assert.match(endpoint.text,/toset\(\["ecr.api", "ecr.dkr", "ec2", "eks-auth"\]\)/);
 assert.match(endpoint.text,/private_dns_enabled\s*=\s*true/);
 assert.match(endpoint.text,/vpc_endpoint_type\s*=\s*"Interface"/);
 assert.ok(endpoint.text.includes(sg[0].labels.join('.')+'.id'));
 assert.ok(endpoint.text.includes(ingress[0].labels.join('.')));
 assert.ok(ingress[0].text.includes(cluster.labels.join('.')+'.vpc_config[0].cluster_security_group_id'));
 assert.ok(ingress[0].text.includes(sg[0].labels.join('.')+'.id'));
 assert.match(ingress[0].text,/from_port\s*=\s*443/);
 assert.match(ingress[0].text,/to_port\s*=\s*443/);
 assert.doesNotMatch(ingress[0].text,/cidr_ipv|0\.0\.0\.0|landing_zone.security_group_ids/);
 const nodeDependencies=/\bdepends_on\s*=\s*\[([^\]]+)\]/.exec(nodes.text)?.[1];
 assert.ok(nodeDependencies?.includes(endpointAddress),'Endpoints must precede actual node group.');
 for(const suffix of ['eks_nodes_ec2containerregistryreadonly','eks_nodes_ssmmanagedinstancecore','eks_nodes_eksworkernodepolicy']){
  const attachment=resources.filter(b=>b.labels[0]==='aws_iam_role_policy_attachment'&&b.labels[1].endsWith(suffix));
  assert.equal(attachment.length,1);assert.ok(nodeDependencies.includes(attachment[0].labels.join('.')));
 }
 const target=independent.actualServiceTargets.find(t=>t.env===env&&t.kind==='eks-cluster');assert.ok(target);
 assert.ok(endpoint.text.includes(JSON.stringify(target.actualFoundationNetwork+'/app/')));
 assert.ok(sg[0].text.includes(JSON.stringify(target.actualFoundationNetwork)));
 assert.match(cluster.text,/endpoint_private_access\s*=\s*true/);
 assert.match(cluster.text,/endpoint_public_access\s*=\s*false/);
 assert.ok(!resources.some(b=>['aws_nat_gateway','aws_internet_gateway'].includes(b.labels[0])));
 environments.push({env,cluster:cluster.labels.join('.'),nodes:nodes.labels.join('.'),endpoints:endpointAddress,serviceNames:['ecr.api','ecr.dkr','ec2','eks-auth'],nodeSecurityGroupReference:cluster.labels.join('.')+'.vpc_config[0].cluster_security_group_id',terraformFiles:names.map(n=>n.slice(current.prefix.length))});
}
const result={status:'PASS',actualProject:report.project,projectSha256:report.projectSha256,currentSourceAllFilesExact:true,priorProjectSha256:priorReport.projectSha256,exactFoundationAndBackendReuse:reused,environments,liveAwsCalls:0,nodeBootstrapExecuted:false,podDatabaseOrBrokerConnectivityVerified:false};
await writeFile(path.join(directory,'independent-private-bootstrap.json'),JSON.stringify(result,null,2)+'\n');
console.log('PASS actual EKS private endpoint/cluster-SG/dependency bindings; Foundation/backend exact reuse.');
