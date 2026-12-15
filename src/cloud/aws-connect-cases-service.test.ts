import{test}from'node:test';import assert from'node:assert/strict';import{awsCloudFormationBuild}from'./aws-cloudformation-builds.ts';import{CONNECT_CASES_REGIONS,withConnectCasesSetup}from'./aws-connect-cases-service.ts';import type{Blueprint}from'../kit/blueprint.ts';
export const CONNECT_CASES_SETUP_FIXTURE={Name:'SyntheticCasesDomain',cases_setup:'NEW_DOMAIN_EXISTING_INSTANCE',aws_region:'us-east-1',cases_account:'123456789012',cases_instance:'arn:aws:connect:us-east-1:123456789012:instance/11111111-2222-3333-4444-555555555555',cases_template:'SyntheticInitialTemplate',cases_authorization:'Synthetic owner decision TEST-1',cases_prerequisites:'true'};
test('Cases preserves the lazy-load trigger then exposes Domain fields and one guided region dropdown',async()=>{
 let loaded=false,loads=0;
 const source:Blueprint={id:'cfn:AWS::Cases::Domain',label:'Domain',description:'Synthetic lazy registry',emits:['AWS::Cases::Domain'],load:async()=>{loaded=true;loads++;},get inputs(){return loaded?[{id:'Name',label:'Name',control:'text' as const}]:[];},build(){return{files:{},findings:[]};}};
 const b=withConnectCasesSetup(source);assert.deepEqual(b.inputs,[]);
 // The generator decides whether to fetch the native registry from this condition.
 if(b.load&&b.inputs.length===0)await b.load();
 assert.equal(loads,1);assert.ok(b.inputs.some(input=>input.id==='Name'));
 const regions=b.inputs.filter(input=>input.id==='aws_region');assert.equal(regions.length,1);assert.equal(regions[0]!.control,'select');assert.deepEqual(regions[0]!.showWhen,{input:'cases_setup',equals:['NEW_DOMAIN_EXISTING_INSTANCE']});assert.deepEqual(regions[0]!.options?.map(o=>o.value),[...CONNECT_CASES_REGIONS]);
});
test('guided Cases produces only the retained domain, exact existing-instance association and active minimal template',async()=>{
 const b=awsCloudFormationBuild('AWS::Cases::Domain')!;await b.load?.();assert.equal(b.id,'cfn:AWS::Cases::Domain');
 const result=b.build(CONNECT_CASES_SETUP_FIXTURE,'cases');assert.deepEqual(result.findings,[]);const t=JSON.parse(result.files['template.json']!);
 assert.deepEqual(Object.keys(t.Resources),['Service','CasesAssociation','InitialTemplate']);assert.equal(t.Resources.CasesAssociation.Properties.InstanceId,CONNECT_CASES_SETUP_FIXTURE.cases_instance);assert.equal(t.Resources.CasesAssociation.Properties.IntegrationType,'CASES_DOMAIN');assert.deepEqual(t.Resources.CasesAssociation.Properties.IntegrationArn,{'Fn::GetAtt':['Service','DomainArn']});assert.deepEqual(t.Resources.InitialTemplate.Properties,{DomainId:{'Fn::GetAtt':['Service','DomainId']},Name:'SyntheticInitialTemplate',Status:'Active'});
 for(const r of Object.values(t.Resources) as any[]){assert.equal(r.Condition,'ApprovedBoundary');assert.equal(r.DeletionPolicy,'Retain');assert.equal(r.UpdateReplacePolicy,'Retain');}
 assert.deepEqual(t.Conditions.ApprovedBoundary,{'Fn::And':[{'Fn::Equals':[{Ref:'AWS::AccountId'},'123456789012']},{'Fn::Equals':[{Ref:'AWS::Region'},'us-east-1']},{'Fn::Equals':[{Ref:'AWS::Partition'},'aws']}]});
 assert.match(result.files['SERVICE-SETUP.md']!,/empty successful stack is not setup success/);assert.match(result.files['SERVICE-SETUP.md']!,/Customer Profiles/);assert.match(result.files['PREFLIGHT.py']!,/list_integration_associations/);
 const raw=b.build({Name:'RawDomain'},'raw');assert.deepEqual(raw.findings,[]);assert.deepEqual(Object.keys(raw.files),['template.json','RESOURCE-REVIEW.md']);assert.deepEqual(Object.keys(JSON.parse(raw.files['template.json']!).Resources),['Service']);assert.ok(!raw.files['template.json']!.includes('ApprovedBoundary'));
 assert.equal(CONNECT_CASES_REGIONS.length,10);assert.ok(!CONNECT_CASES_REGIONS.includes('us-east-2' as any));
});
test('guided Cases rejects missing approvals, foreign boundary, invalid metadata and unsupported region without files',async()=>{
 const b=awsCloudFormationBuild('AWS::Cases::Domain')!;await b.load?.();
 for(const patch of [{cases_setup:'invented'},{cases_account:'999999999999'},{aws_region:'us-east-2'},{aws_region:'us-gov-west-1'},{cases_instance:CONNECT_CASES_SETUP_FIXTURE.cases_instance.replace('arn:aws:','arn:aws-us-gov:')},{cases_prerequisites:'false'},{cases_authorization:''},{cases_template:'x\n'},{Name:' x'}]){const result=b.build({...CONNECT_CASES_SETUP_FIXTURE,...patch},'bad');assert.deepEqual(result.files,{},JSON.stringify(patch));assert.ok(result.findings?.some(f=>f.severity==='error'));}
});
