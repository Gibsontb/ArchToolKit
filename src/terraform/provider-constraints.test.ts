import{test}from'node:test';import assert from'node:assert/strict';import{mergeProviderConstraints as merge}from'./provider-constraints.ts';
import{buildStack}from'./stack.ts';import{AWS_EBS_SERVICE}from'../cloud/aws-ebs-service.ts';import{AWS_AUTOSCALING_SERVICE}from'../cloud/aws-autoscaling-service.ts';import{defaultValues}from'../kit/blueprint.ts';
test('Provider constraints retain requirements and distinguish compatible numeric intersections',()=>{
 for(const[a,b]of [['~> 5.0','>= 6.20.0, < 7.0.0'],['>= 6.20.0','< 6.20.0'],['= 6.20.0','!= 6.20.0'],['~> 6.20.0','>= 6.21.0'],['= 5.0','> 5.0']] as const)assert.equal(merge(a,b).compatible,false,a+' '+b);
 for(const[a,b]of [['~> 6.65','>= 6.20.0, < 7.0.0'],['','~> 5.0'],['>= 5','<= 5.0.0'],['~> 6.20.0','>= 6.20.1'],['!= 6.20.0','>= 6.20.0']] as const)assert.equal(merge(a,b).compatible,true,a+' '+b);
 assert.equal(merge('~> 5.0','').constraint,'~> 5.0');assert.equal(merge('>= 6.20.0, < 7.0.0','>= 6.20.0').constraint,'>= 6.20.0, < 7.0.0');
 assert.equal(merge('>= 6.20.0-rc1','< 7.0.0').compatible,null);assert.equal(merge('>= 6.20.0-rc1','< 7.0.0').constraint,'>= 6.20.0-rc1, < 7.0.0');
});

test('A service stack keeps EBS 6.x and ASG 5.x requirements and blocks their incompatible combination',()=>{
 const ebs=AWS_EBS_SERVICE,asg=AWS_AUTOSCALING_SERVICE;
 const items=[{id:'disk',blueprintId:ebs.id,label:'disk',values:{...defaultValues(ebs),aws_region:'us-east-1',name:'data',subnet:'subnet-0123456789abcdef0'}},{id:'group',blueprintId:asg.id,label:'group',values:{...defaultValues(asg),aws_region:'us-east-1',name:'application',template:'lt-0123456789abcdef0',subnets:'subnet-0123456789abcdef0'}}];
 for(const order of [items,[...items].reverse()]){
  const result=buildStack(order,id=>[ebs,asg].find(b=>b.id===id),{target:'aws'});
  assert.ok(result.findings.some(f=>f.code==='tf.stack.provider-version'&&f.severity==='error'));
  const message=result.findings.find(f=>f.code==='tf.stack.provider-version')!.message;assert.ok(message.includes('>= 6.20.0')&&message.includes('< 7.0.0')&&message.includes('~> 5.0'));assert.deepEqual(result.files,{});assert.deepEqual(result.references,[]);
 }
});

test('Compatible provider requirements are all retained and conflicting local provider sources are errors',()=>{
 const fake=(id:string,version:string,source='hashicorp/aws')=>({id,label:id,description:id,inputs:[],emits:[],build:()=>({files:{'main.tf':`terraform {\n required_providers {\n aws = { source = "${source}", version = "${version}" }\n }\n}\n`}})});
 const run=(a:ReturnType<typeof fake>,b:ReturnType<typeof fake>)=>buildStack([a,b].map(v=>({id:v.id,blueprintId:v.id,label:v.id,values:{}})),id=>[a,b].find(v=>v.id===id));
 const compatible=run(fake('a','~> 6.65'),fake('b','>= 6.20.0, < 7.0.0'));assert.ok(!compatible.findings.some(f=>f.severity==='error'));assert.match(compatible.files['versions.tf']!,/~> 6.65, >= 6.20.0, < 7.0.0/);
 assert.ok(run(fake('a','~> 6.65'),fake('b','~> 6.65','other/aws')).findings.some(f=>f.code==='tf.stack.provider-source'&&f.severity==='error'));
 for(const source of ['aws','registry.terraform.io/hashicorp/aws'])assert.ok(!run(fake('a','~> 6.65'),fake('b','~> 6.65',source)).findings.some(f=>f.severity==='error'));
});
