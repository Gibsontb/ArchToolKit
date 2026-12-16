import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyPlan} from '../../multicloud/plan/store.ts';
import {newApplication} from '../../multicloud/plan/apps/components.ts';
import {chooseAppPlatform} from '../../multicloud/plan/apps/recommend.ts';
import type {AppPattern, Platform} from '../../multicloud/plan/types.ts';
import {componentsOn} from './app-model.ts';
import {patternEditorBlueprint, savePatternSettings} from './pattern-editor-model.ts';

function fixture(pattern:AppPattern, platform:Platform='aws') {
 const b=emptyPlan(), made=newApplication({...b,mode:'new',requirements:{...b.requirements,allowed:[platform],regions:{[platform]:{primary:platform==='aws'?'us-east-1':'eastus'}}}},{name:'SYNTHETIC profile integration '+pattern,pattern,load:{environments:['dev','prod'],nonprodPct:25}});
 return {plan:chooseAppPlatform(made.plan,made.app.id,platform).plan, appId:made.app.id};
}

test('new AWS component forms use the deployment profiles and preserve an untouched plan',()=>{
 const cases:[AppPattern,Record<string,string>][]=[
  ['api',{'serverless':'aws_new_default_api_pair','api-gateway':'aws_new_default_api_gateway_contract'}],
  ['web-app',{'paas-web':'aws_new_existing_artifact_web','managed-cache':'aws_new_default_web_cache'}],
  ['microservices',{'containers':'aws_new_managed_eks_component','managed-messaging':'aws_new_managed_mq_component'}],
  ['event-driven',{'serverless':'aws_new_event_lambda','managed-messaging':'aws_new_event_mq','object-storage':'aws_new_event_objects'}],
  ['static-site',{'static-site':'aws_new_static_site'}],
 ];
 for(const [pattern, expected] of cases){
  const {plan,appId}=fixture(pattern),before=JSON.stringify(plan),seen=new Set<string>();
  for(const c of componentsOn(plan,appId,'aws').components){
   if(c.kind!=='pattern'||!c.tierPattern||!(c.tierPattern in expected))continue;
   const bp=patternEditorBlueprint(plan,appId,'aws',c);
   assert.ok(bp,pattern+' '+c.tierPattern+' form');
   seen.add(c.tierPattern);
   assert.equal(bp.id,expected[c.tierPattern]);
   assert.ok(bp.inputs.every(i=>!['app','component','criticality','owner','network','landing_zone_source','commercial_web_existing_s3_artifact','commercial_web_managed_cache'].includes(i.id)&&!i.id.startsWith('atk_')),'deployment context must not become editable service intent');
   assert.equal(savePatternSettings(plan,appId,'aws',c.id,bp.id,new Map()),plan);
  }
  assert.deepEqual([...seen].sort(),Object.keys(expected).sort());
  assert.equal(JSON.stringify(plan),before);
 }
});

test('finite API and static forms do not offer unsupported artifact, authentication or hostname settings',()=>{
 for(const pattern of ['api','static-site'] as const){
  const {plan,appId}=fixture(pattern);
  for(const c of componentsOn(plan,appId,'aws').components){
   if(c.kind!=='pattern'||c.tierPattern==='managed-db')continue;
   const bp=patternEditorBlueprint(plan,appId,'aws',c);assert.ok(bp);
   assert.ok(!bp.inputs.some(i=>['package','artifact','runtime','handler','fqdns','dns_zone','certificate','authorization'].includes(i.id)));
   if(c.tierPattern==='api-gateway')assert.equal(bp.inputs.length,0);
  }
 }
});

test('AWS new-service profile selection does not replace Azure component authoring',()=>{
 const {plan,appId}=fixture('web-app','azure');
 for(const c of componentsOn(plan,appId,'azure').components){
  if(c.kind!=='pattern')continue;
  const bp=patternEditorBlueprint(plan,appId,'azure',c);
  if(bp)assert.ok(bp.id.startsWith('azure_app_'));
 }
});
