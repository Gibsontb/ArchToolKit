import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultValues} from '../kit/blueprint.ts';
import {findTerraformBlueprint} from './blueprints/index.ts';
import {landingZoneKeys} from './blueprints/migration/common.ts';
import {buildStack} from './stack.ts';
import {govBoundBlueprint,GOV_BINDING_INPUT} from './aws-gov-binding.ts';

test('AWS Foundation output identifies the actual caller without requiring account metadata in legacy consumer inputs',()=>{
 const blueprint=findTerraformBlueprint('aws_mig_landing_zone');
 assert.ok(blueprint);
 const result=blueprint.build({...defaultValues(blueprint),scope:'999999999999',networks:'app1 | prod | 10.40.0.0/24 | no | spoke | ',subnets:'app1 | web | web | us-east-1a | 10.40.0.0/28 | no'},'this');
 assert.ok(!result.findings?.some(f=>f.severity==='error'),JSON.stringify(result.findings));
 const text=Object.values(result.files).join('\n');
 assert.match(text,/account_id\s*=\s*data\.aws_caller_identity\.current\.account_id/);
 assert.match(text,/data "aws_caller_identity" "current"/);
 assert.equal(landingZoneKeys('aws').includes('account_id'),false);
});

test('commercial and Gov Foundation stacks export the contract name consumed by CI while preserving prefixed outputs',()=>{
 const base=findTerraformBlueprint('aws_mig_landing_zone');assert.ok(base);
 for(const region of ['us-east-1','us-gov-west-1']){
  const gov=region.startsWith('us-gov-'),blueprint=gov?govBoundBlueprint(base):base;
  const binding={v:1,partition:'aws-us-gov',region,account:'123456789012',useFipsEndpoint:true,snapshot:'sha256:'+'a'.repeat(64)};
  const values={...defaultValues(base),region,scope:'123456789012',networks:'app1 | prod | 10.40.0.0/24 | no | spoke | ',subnets:`app1 | web | web | ${region}a | 10.40.0.0/28 | no`,...(gov?{[GOV_BINDING_INPUT]:JSON.stringify(binding)}:{})};
  const result=buildStack([{id:'foundation',blueprintId:blueprint.id,label:'Landing zone',values}],id=>id===blueprint.id?blueprint:undefined,{target:'aws'});
  assert.ok(!result.findings.some(f=>f.severity==='error'),JSON.stringify(result.findings));
  assert.match(result.files['outputs.tf'],/output "landing_zone"\s*\{/);
  assert.match(result.files['outputs.tf'],/output "landing-zone_landing_zone"\s*\{/);
 }
});
