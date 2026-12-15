import { it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultValues } from '../../../kit/blueprint.ts';
import { findTerraformBlueprint } from '../index.ts';

it('bounds AWS Config bucket prefixes for long initiative names', () => {
  const blueprint = findTerraformBlueprint('aws_mig_governance');
  assert.ok(blueprint);
  const output = blueprint.build({ ...defaultValues(blueprint), landing_zone_source: 'stack' }, 'check');
  const text = Object.values(output.files).join('\n');
  assert.match(text, /bucket_prefix\s*=\s*substr\("\$\{local\.landing_zone\.prefix\}-config-", 0, 37\)/);
  assert.equal('synthetic-estate-migration-aws-config-'.slice(0, 37).length, 37);
});
