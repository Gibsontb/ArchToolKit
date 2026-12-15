import {test} from 'node:test';
import assert from 'node:assert/strict';
import {servicePlacementAccount as resolve} from './service-placement-account.ts';

test('Bedrock placement follows the role owner enforced by its integration and runtime client',()=>{
 for(const blueprint of ['aws_service_bedrock_inference','aws_service_bedrock_existing_role_client']){
  const values={role:'arn:aws:iam::123456789012:role/ExistingApplication'};
  assert.equal(resolve('aws',values,'',blueprint).account,'123456789012');
  assert.equal(resolve('aws',values,'234567890123',blueprint).conflict,true);
 }
});
test('service exports retain the code owner even when the optional placement header is empty or a site reference',()=>{
 assert.deepEqual(resolve('aws',{account:'123456789012'},''),{account:'123456789012',reference:'',conflict:false});
 assert.equal(resolve('aws',{account:123456789012},'').account,'123456789012','Imported numeric literals must match the owner used by blueprint String conversion');
 assert.deepEqual(resolve('aws',{account:'123456789012'},'migration-pilot'),{account:'123456789012',reference:'migration-pilot',conflict:false});
 assert.equal(resolve('aws',{account:'123456789012'},'210987654321').conflict,true);
 assert.equal(resolve('aws',{account:'123456789012'},'123456789012').conflict,false);
});
test('Azure subscription and Google provider project use their actual provider inputs without copying AWS identities',()=>{
 const subscription='12345678-abcd-1234-abcd-123456789abc';
 assert.equal(resolve('azure',{'p.subscription_id':subscription},'').account,subscription);
 assert.equal(resolve('azure',{'p.subscription_id':subscription},subscription.toUpperCase()).conflict,false);
 assert.equal(resolve('azure',{'p.subscription_id':subscription},'99999999-abcd-1234-abcd-123456789abc').conflict,true);
 assert.equal(resolve('google',{'p.project':'migration-project'},'').account,'migration-project');
 assert.equal(resolve('google',{'p.project':'migration-project'},'other-project').conflict,true);
});
test('unresolved expressions and unrelated platform values are never treated as verified literal identities',()=>{
 assert.equal(resolve('aws',{account:'123456789012'},'','stack').account,'','A stack must not inherit one child form’s account as the entire stack owner');
 assert.equal(resolve('aws',{account:'var.owner'},'declared-account').account,'declared-account');
 assert.equal(resolve('google',{'p.project':'var.project'},'declared-project').account,'declared-project');
 assert.equal(resolve('azure',{account:'123456789012'},'site').account,'site');
 assert.equal(resolve('proxmox',{account:'123456789012'},'cluster-1').account,'cluster-1');
});
test('EKS export owner follows the caller-bound cluster role, not a cross-account administrator',()=>{
 const values={cluster_role:'arn:aws:iam::123456789012:role/platform/EksCluster',node_role:'arn:aws:iam::123456789012:role/EksNode',admin:'arn:aws:iam::234567890123:role/EksAdmin',account:'999999999999'};
 assert.deepEqual(resolve('aws',values,'','aws_service_eks'),{account:'123456789012',reference:'',conflict:false});
 assert.equal(resolve('aws',values,'migration-reference','aws_service_eks').account,'123456789012');
 assert.equal(resolve('aws',values,'234567890123','aws_service_eks').conflict,true);
 assert.equal(resolve('aws',{...values,cluster_role:'var.cluster_role'},'declared-owner','aws_service_eks').account,'declared-owner');
});

test('ECS owner follows the caller-bound cluster account and rejects a conflicting placement account',()=>{
 const values={cluster:'arn:aws-us-gov:ecs:us-gov-west-1:123456789012:cluster/production',account:'999999999999'};
 assert.equal(resolve('aws',values,'','aws_service_ecs').account,'123456789012');
 assert.equal(resolve('aws',values,'agency-site','aws_service_ecs').reference,'agency-site');
 assert.equal(resolve('aws',values,'210987654321','aws_service_ecs').conflict,true);
 assert.equal(resolve('aws',{cluster:'var.cluster'},'declared-owner','aws_service_ecs').account,'declared-owner');
});

test('new ECS application owner follows the caller-bound execution role',()=>{
 const values={execution_role:'arn:aws:iam::123456789012:role/application/Execution',task_role:'arn:aws:iam::123456789012:role/Application'};
 assert.equal(resolve('aws',values,'','aws_service_ecs_application').account,'123456789012');
 assert.equal(resolve('aws',values,'210987654321','aws_service_ecs_application').conflict,true);
});
test('App Runner owner uses only references bound to its deployment caller',()=>{
 const image='123456789012.dkr.ecr.us-east-1.amazonaws.com/application:release';
 assert.equal(resolve('aws',{repository:'ECR',image,account:'999999999999'},'','aws_service_apprunner').account,'123456789012');
 assert.equal(resolve('aws',{repository:'ECR',image},'234567890123','aws_service_apprunner').conflict,true);
 assert.equal(resolve('aws',{repository:'ECR_PUBLIC',role:'arn:aws:iam::123456789012:role/AppRuntime'},'','aws_service_apprunner').account,'123456789012');
 assert.equal(resolve('aws',{repository:'ECR_PUBLIC',connector:'arn:aws:apprunner:us-east-1:123456789012:vpcconnector/application/1/id'},'','aws_service_apprunner').account,'123456789012');
 assert.equal(resolve('aws',{repository:'ECR_PUBLIC',image:'public.ecr.aws/example/application:release',account:'999999999999'},'declared-owner','aws_service_apprunner').account,'declared-owner','Public images without owned references do not establish a caller account');
});

test('guided Cases placement retains its approved account and ignores hidden raw-mode fields',()=>{
 const values={cases_setup:'NEW_DOMAIN_EXISTING_INSTANCE',cases_account:'123456789012'};
 assert.deepEqual(resolve('aws',values,'','cfn:AWS::Cases::Domain'),{account:'123456789012',reference:'',conflict:false});
 assert.equal(resolve('aws',values,'999999999999','cfn:AWS::Cases::Domain').conflict,true);
 assert.equal(resolve('aws',{...values,cases_setup:'RAW'},'999999999999','cfn:AWS::Cases::Domain').account,'999999999999');
});

test('guided IoT Job placement binds the reviewed owner without using hidden RAW fields',()=>{
 const values={iot_job_setup:'SNAPSHOT_THINGS',iot_job_account:'123456789012'};
 assert.deepEqual(resolve('aws',values,'','cfn:AWS::IoT::Job'),{account:'123456789012',reference:'',conflict:false});
 assert.equal(resolve('aws',values,'agency-reference','cfn:AWS::IoT::Job').account,'123456789012');
 assert.equal(resolve('aws',values,'999999999999','cfn:AWS::IoT::Job').conflict,true);
 assert.equal(resolve('aws',{...values,iot_job_setup:'RAW'},'999999999999','cfn:AWS::IoT::Job').account,'999999999999');
 assert.equal(resolve('aws',{...values,iot_job_account:'var.owner'},'review-reference','cfn:AWS::IoT::Job').account,'review-reference');
});
