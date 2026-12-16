import{test}from'node:test';import assert from'node:assert/strict';
import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';import{addServicesFor}from'./add-service-catalog.ts';
import{MGN_NATIVE_FIXTURES,MGN_NATIVE_REVIEW}from'../testing/mgn-native-fixture.ts';

test('three existing native MGN types preserve registry fields and scoped retained template',async()=>{
 const row=addServicesFor('aws').find(r=>r.id==='aws-application-migration-service')!;
 for(const f of MGN_NATIVE_FIXTURES){assert.ok(row.native.includes(f.type));const b=awsCloudFormationBuild(f.type)!;await b.load?.();assert.equal(b.inputs.filter(i=>i.id==='account').length,1);const r=b.build({...f.values,...MGN_NATIVE_REVIEW},'mgn-native');assert.deepEqual(r.findings,[]);const t=JSON.parse(r.files['template.json']!),c=JSON.parse(r.files['NATIVE-SETUP.json']!);assert.equal(t.Resources.Service.Type,f.type);assert.equal(t.Resources.Service.Condition,'ApprovedBoundary');assert.equal(t.Resources.Service.DeletionPolicy,'Retain');assert.equal(t.Resources.Service.UpdateReplacePolicy,'Retain');assert.equal(c.authorizationGranted,false);assert.equal(c.dependenciesVerified,false);assert.match(r.files['SERVICE-SETUP.md']!,/does not authenticate the caller/);}
});
test('each native MGN form blocks missing review and unsupported scope without files',async()=>{
 for(const f of MGN_NATIVE_FIXTURES){const b=awsCloudFormationBuild(f.type)!;await b.load?.();for(const patch of [{mgn_native_approved:'false'},{mgn_native_authorization:''},{account:'123'},{aws_region:'us-gov-west-1'},{aws_region:'cn-north-1'}]){const r=b.build({...f.values,...MGN_NATIVE_REVIEW,...patch},'bad');assert.deepEqual(r.files,{});assert.ok(r.findings?.some(x=>x.severity==='error'));}}
});
test('connector literal ID and logging destination guards follow bounded documented input',async()=>{
 const b=awsCloudFormationBuild(MGN_NATIVE_FIXTURES[0].type)!;await b.load?.();for(const id of ['i-0123456789abcdef0','mi-0123456789abcdef0'])assert.ok(b.build({...MGN_NATIVE_FIXTURES[0].values,...MGN_NATIVE_REVIEW,SsmInstanceID:id},'good').files['template.json']);
 for(const patch of [{SsmInstanceID:'i-12345678'},{Name:'with spaces'},{SsmCommandConfig:'{"S3OutputEnabled":true,"CloudWatchOutputEnabled":false}'},{SsmCommandConfig:'{"S3OutputEnabled":false,"S3OutputEnabled":true,"CloudWatchOutputEnabled":false}'}])assert.deepEqual(b.build({...MGN_NATIVE_FIXTURES[0].values,...MGN_NATIVE_REVIEW,...patch},'bad').files,{});
});
test('launch-template and network variants reject unsupported ownership and unsafe input',async()=>{
 for(const [index,patches]of [[1,[{ParametersEncryptionKey:'arn:aws:kms:us-east-1:999999999999:key/11111111-2222-3333-4444-555555555555'},{PostLaunchActions:'{"SsmDocuments":[{"ActionName":"bad","SsmDocumentName":"arn:aws:ssm:us-west-2:123456789012:document/Script"}]}'}]],[2,[{TargetDeployment:'MULTI_ACCOUNT'},{TargetS3Configuration:'{"S3Bucket":"synthetic-target","S3BucketOwner":"999999999999"}'},{TargetNetwork:'{"Topology":"HUB_AND_SPOKE","InboundCidr":"10.1.0.1/24"}'},{TargetNetwork:'{"Topology":"HUB_AND_SPOKE","InboundCidr":"10.1.0.0/16","OutboundCidr":"10.1.1.0/24"}'}]]] as const){const f=MGN_NATIVE_FIXTURES[index],b=awsCloudFormationBuild(f.type)!;await b.load?.();for(const patch of patches)assert.deepEqual(b.build({...f.values,...MGN_NATIVE_REVIEW,...patch},'bad').files,{});}
});

test('guarded native structures reject intrinsic and malformed literal bypasses',async()=>{
 const patches=[
  [0,'SsmCommandConfig',{ 'Fn::If':['Approved',{},{}]}],
  [0,'SsmCommandConfig',{S3OutputEnabled:{Ref:'Flag'},CloudWatchOutputEnabled:false}],
  [0,'SsmCommandConfig',{S3OutputEnabled:false}],
  [0,'SsmCommandConfig',{S3OutputEnabled:false,CloudWatchOutputEnabled:false,Unexpected:true}],
  [1,'PostLaunchActions',{'Fn::If':['Approved',{},{}]}],
  [1,'PostLaunchActions',{SsmDocuments:{Ref:'Scripts'}}],
  [1,'PostLaunchActions',{SsmDocuments:[{ActionName:'Run',SsmDocumentName:'AWS-RunShellScript',MustSucceedForCutover:{Ref:'Flag'}}]}],
  [1,'PostLaunchActions',{Unexpected:true}],
  [2,'TargetNetwork',{'Fn::If':['Approved',{Topology:'ISOLATED_VPC'},{Topology:'HUB_AND_SPOKE'}]}],
  [2,'TargetNetwork',{Topology:{Ref:'Topology'}}],
  [2,'TargetNetwork',{Topology:'ISOLATED_VPC',InboundCidr:{Ref:'Cidr'}}],
  [2,'TargetNetwork',{Topology:'ISOLATED_VPC',Unexpected:true}],
  [2,'SourceConfigurations',[{SourceEnvironment:{Ref:'Environment'},SourceS3Configuration:{S3Bucket:'synthetic-source',S3BucketOwner:'123456789012',S3Key:'source.json'}}]],
 ] as const;
 for(const[index,key,value]of patches){const f=MGN_NATIVE_FIXTURES[index],b=awsCloudFormationBuild(f.type)!;await b.load?.();assert.deepEqual(b.build({...f.values,...MGN_NATIVE_REVIEW,[key]:JSON.stringify(value)},'bad').files,{},key+' '+JSON.stringify(value));}
 const f=MGN_NATIVE_FIXTURES[1],b=awsCloudFormationBuild(f.type)!;await b.load?.();const r=b.build({...f.values,...MGN_NATIVE_REVIEW,PostLaunchActions:JSON.stringify({Deployment:'TEST_ONLY',S3LogBucket:'synthetic-logs',S3OutputKeyPrefix:'reviewed/',CloudWatchLogGroupName:'/mgn/reviewed',SsmDocuments:[{ActionName:'Run',SsmDocumentName:'AWS-RunShellScript',TimeoutSeconds:60,MustSucceedForCutover:true,Parameters:{commands:[{ParameterName:'/approved/commands',ParameterType:'STRING'}]},ExternalParameters:{config:{DynamicPath:'reviewed/config'}}}]})},'literal');assert.deepEqual(r.findings,[]);assert.ok(r.files['template.json']);
 assert.deepEqual(b.build({...f.values,...MGN_NATIVE_REVIEW,EnableParametersEncryption:'{"Ref":"Flag"}',ParametersEncryptionKey:''},'bad').files,{});
});

test('network definitions preserve MULTI_ACCOUNT, current cardinality and explicit native/API format limits',async()=>{
 const f=MGN_NATIVE_FIXTURES[2],b=awsCloudFormationBuild(f.type)!;await b.load?.();
 const source=(SourceEnvironment:string,S3BucketOwner='123456789012')=>({SourceEnvironment,SourceS3Configuration:{S3Bucket:'synthetic-source',S3BucketOwner,S3Key:'reviewed/source.json'}});
 for(const SourceEnvironment of ['AWS_DISCOVERY_COLLECTOR','PRE_MAPPED_MODEL']){const r=b.build({...f.values,...MGN_NATIVE_REVIEW,SourceConfigurations:JSON.stringify([source(SourceEnvironment)])},'current-format');assert.deepEqual(r.files,{});assert.ok(r.findings?.some(x=>/API documents.*native CloudFormation schema/.test(x.message)));}
 const values={...f.values,...MGN_NATIVE_REVIEW,TargetDeployment:'MULTI_ACCOUNT',mgn_native_multi_account_ids:'123456789012,210987654321',mgn_native_multi_account_reference:'TEST Organizations/trustedaccess/DA/sharingroles/S3KMS/mapping review',SourceConfigurations:JSON.stringify([source('VSPHERE'),source('NSX','210987654321')]),TargetS3Configuration:JSON.stringify({S3Bucket:'synthetic-target',S3BucketOwner:'210987654321'})};
 const r=b.build(values,'multi');assert.deepEqual(r.findings,[]);const t=JSON.parse(r.files['template.json']!),c=JSON.parse(r.files['NATIVE-SETUP.json']!);assert.equal(t.Resources.Service.Properties.TargetDeployment,'MULTI_ACCOUNT');assert.deepEqual(c.multiAccountReview.participatingAccounts,['123456789012','210987654321']);assert.equal(c.multiAccountReview.independentlyVerified,false);assert.match(r.files['SERVICE-SETUP.md']!,/does not enable organization trusted access/);assert.match(r.files['SERVICE-SETUP.md']!,/CloudFormation StackSets/);
 for(const patch of [{mgn_native_multi_account_reference:''},{mgn_native_multi_account_ids:'123456789012,123456789012'},{mgn_native_multi_account_ids:'123456789012'},{mgn_native_multi_account_ids:'210987654321,999999999999'},{SourceConfigurations:JSON.stringify([source('VSPHERE'),source('NSX'),source('LOGICAL_MODEL')])},{SourceConfigurations:JSON.stringify([source('VSPHERE','999999999999')])},{TargetS3Configuration:'{"S3Bucket":"synthetic-target","S3BucketOwner":210987654321}'}]){assert.deepEqual(b.build({...values,...patch},'bad').files,{});}
});
